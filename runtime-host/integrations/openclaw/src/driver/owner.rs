use std::{fmt, sync::Arc};

use tokio::sync::Mutex;

use crate::lifecycle::{
    journal::LifecycleProcess,
    logs::{LifecycleLogBuffer, LogStream},
};

use foundation::process::{
    ShutdownOutcome, TerminationOutcome,
    supervision::{
        CommandReceipt, CompletionError, RestartOutcome, StartOutcome, Supervisor,
        SupervisorHandle, SupervisorLease, SupervisorOutcome, SupervisorRejection,
        SupervisorSnapshot, TerminationCompletion,
    },
};

pub struct SupervisorOwner {
    lifecycle: SupervisorLifecycleHandle,
    supervisor: Supervisor,
    journal_observer: tokio::task::JoinHandle<()>,
    journal_stop: tokio_util::sync::CancellationToken,
}

#[derive(Clone)]
pub struct SupervisorLifecycleHandle {
    handle: SupervisorHandle,
    closed: Arc<Mutex<bool>>,
    shutdown: Arc<Mutex<ShutdownConfirmation>>,
    mcp_oauth: Arc<crate::surfaces::connectors::oauth::McpOAuth>,
    logs: LifecycleLogBuffer,
}

#[derive(Default)]
struct ShutdownConfirmation {
    stop_result: Option<Result<Option<TerminationOutcome>, SupervisorShutdownFailureKind>>,
    outcome: Option<Result<ShutdownOutcome, SupervisorShutdownFailureKind>>,
}

impl SupervisorOwner {
    pub(crate) fn new(
        supervisor: Supervisor,
        mcp_oauth: Arc<crate::surfaces::connectors::oauth::McpOAuth>,
        logs: LifecycleLogBuffer,
    ) -> Self {
        let journal_stop = tokio_util::sync::CancellationToken::new();
        let journal_observer = tokio::spawn(observe_lifecycle(
            supervisor.handle().subscribe(),
            logs.clone(),
            journal_stop.clone(),
        ));
        Self {
            lifecycle: SupervisorLifecycleHandle {
                handle: supervisor.handle(),
                closed: Arc::new(Mutex::new(false)),
                shutdown: Arc::new(Mutex::new(ShutdownConfirmation::default())),
                mcp_oauth,
                logs,
            },
            supervisor,
            journal_observer,
            journal_stop,
        }
    }

    pub fn lifecycle_handle(&self) -> SupervisorLifecycleHandle {
        self.lifecycle.clone()
    }

    pub fn begin_join(self) -> PendingSupervisorJoin {
        let mut supervisor = self.supervisor;
        let mcp_oauth = self.lifecycle.mcp_oauth;
        let journal_observer = self.journal_observer;
        let journal_stop = self.journal_stop;
        PendingSupervisorJoin {
            task: tokio::spawn(async move {
                let oauth_reaped = mcp_oauth.close_and_join().await;
                let joined = supervisor.join().await.map_err(SupervisorJoinError::from);
                journal_stop.cancel();
                journal_observer.await.map_err(SupervisorJoinError::from)?;
                joined?;
                if oauth_reaped {
                    Ok(())
                } else {
                    Err(SupervisorJoinError::CleanupFailed)
                }
            }),
        }
    }
}

impl SupervisorLifecycleHandle {
    pub fn snapshot(&self) -> SupervisorSnapshot {
        self.handle.snapshot()
    }

    pub fn lease(&self) -> Option<SupervisorLease> {
        self.handle.lease()
    }

    pub fn subscribe(&self) -> tokio::sync::watch::Receiver<SupervisorSnapshot> {
        self.handle.subscribe()
    }

    pub(crate) async fn enqueue_start(&self) -> CommandReceipt<StartOutcome> {
        let closed = self.closed.lock().await;
        if *closed {
            return CommandReceipt::ShuttingDown;
        }
        self.logs
            .append(LogStream::Stdout, b"[gateway] start requested");
        let receipt = self.handle.start().await;
        drop(closed);
        self.logs.flush().await;
        receipt
    }

    pub(crate) async fn enqueue_restart(&self) -> CommandReceipt<RestartOutcome> {
        let closed = self.closed.lock().await;
        if *closed {
            return CommandReceipt::ShuttingDown;
        }
        self.logs
            .append(LogStream::Stdout, b"[gateway] restart requested");
        let receipt = self.handle.restart().await;
        drop(closed);
        self.logs.flush().await;
        receipt
    }

    pub(crate) async fn enqueue_stop(&self) -> CommandReceipt<TerminationCompletion> {
        let closed = self.closed.lock().await;
        if *closed {
            return CommandReceipt::ShuttingDown;
        }
        self.handle.stop().await
    }

    pub async fn confirm_shutdown(&self) -> Result<ShutdownOutcome, SupervisorShutdownFailureKind> {
        let (gateway, oauth_reaped) = self.shutdown_receipts().await;
        if oauth_reaped {
            gateway
        } else {
            Err(SupervisorShutdownFailureKind::CompletionFailed)
        }
    }

    /// The Host joins the owner separately; that join reports an unconfirmed OAuth child.
    pub async fn confirm_gateway_shutdown(
        &self,
    ) -> Result<ShutdownOutcome, SupervisorShutdownFailureKind> {
        self.shutdown_receipts().await.0
    }

    async fn shutdown_receipts(
        &self,
    ) -> (Result<ShutdownOutcome, SupervisorShutdownFailureKind>, bool) {
        let process = platform::trace::enabled()
            .then(|| self.handle.snapshot().process())
            .flatten();
        platform::trace::runtime_trace("openclaw.shutdown.confirm", || {
            serde_json::json!({
                "phase": "start",
                "pid": process.map(|process| process.identity().pid()),
                "processIdentityHash": process.map(|process| {
                    platform::trace::identifier_hash(&format!("{:?}", process.identity()))
                }),
            })
        });
        let oauth_reaped = self.mcp_oauth.close_and_join().await;
        let result = self.stop_and_shutdown().await;
        platform::trace::runtime_trace("openclaw.shutdown.confirm", || {
            use foundation::process::TerminationOutcome;

            let (outcome, exit, reason) = match &result {
                Ok(ShutdownOutcome::Detached) => ("detached", None, None),
                Ok(ShutdownOutcome::Terminated(TerminationOutcome::Forced(exit))) => {
                    ("forced", Some(exit), None)
                }
                Ok(ShutdownOutcome::Terminated(TerminationOutcome::Graceful(exit))) => {
                    ("graceful", Some(exit), None)
                }
                Ok(ShutdownOutcome::Terminated(TerminationOutcome::NoProcess)) => {
                    ("no_process", None, None)
                }
                Ok(ShutdownOutcome::Terminated(TerminationOutcome::AuthorityLost)) => {
                    ("authority_lost", None, None)
                }
                Ok(ShutdownOutcome::Terminated(TerminationOutcome::Failed(failure))) => {
                    ("failed", None, Some(format!("{failure:?}")))
                }
                Ok(ShutdownOutcome::Unresolved { failure }) => {
                    ("unresolved", None, Some(format!("{failure:?}")))
                }
                Err(error) => ("confirmation_failed", None, Some(format!("{error:?}"))),
            };
            serde_json::json!({
                "phase": "settle",
                "pid": process.map(|process| process.identity().pid()),
                "processIdentityHash": process.map(|process| {
                    platform::trace::identifier_hash(&format!("{:?}", process.identity()))
                }),
                "outcome": outcome,
                "oauthReaped": oauth_reaped,
                "reason": reason,
                "exitCode": exit.and_then(|exit| exit.exit_code()),
                "signal": exit.and_then(|exit| exit.signal()),
            })
        });
        self.logs.append(
            LogStream::Stdout,
            format!("[gateway] shutdown result={result:?} oauth_reaped={oauth_reaped}").as_bytes(),
        );
        self.logs.flush().await;
        (result, oauth_reaped)
    }

    async fn stop_and_shutdown(&self) -> Result<ShutdownOutcome, SupervisorShutdownFailureKind> {
        let mut confirmation = self.shutdown.lock().await;
        if let Some(outcome) = &confirmation.outcome {
            return outcome.clone();
        }
        if confirmation.stop_result.is_none() {
            let receipt = {
                let mut closed = self.closed.lock().await;
                *closed = true;
                self.handle.stop().await
            };
            confirmation.stop_result = Some(self.confirm_stop(receipt).await);
        }
        let shutdown = match self.handle.shutdown().await {
            CommandReceipt::Accepted(completion) | CommandReceipt::Shared(completion) => {
                completion.wait().await.map_err(|error| {
                    eprintln!("[openclaw-stop] supervisor shutdown completion failed: {error}");
                    SupervisorShutdownFailureKind::from(error)
                })
            }
            CommandReceipt::AlreadySatisfied => self
                .confirmed_shutdown_outcome()
                .ok_or(SupervisorShutdownFailureKind::MissingOutcome),
            CommandReceipt::Busy => Err(SupervisorShutdownFailureKind::Busy),
            CommandReceipt::Rejected(rejection) => {
                Err(SupervisorShutdownFailureKind::Rejected(rejection))
            }
            CommandReceipt::ShuttingDown => Err(SupervisorShutdownFailureKind::ShuttingDown),
        };
        let finalized = matches!(
            &shutdown,
            Ok(ShutdownOutcome::Terminated(_) | ShutdownOutcome::Detached)
        );
        let outcome = match &shutdown {
            Ok(ShutdownOutcome::Terminated(TerminationOutcome::NoProcess)) => {
                match confirmation
                    .stop_result
                    .as_ref()
                    .expect("stop confirmation recorded")
                {
                    Ok(Some(outcome)) => Ok(ShutdownOutcome::Terminated(outcome.clone())),
                    Err(SupervisorShutdownFailureKind::Busy) | Ok(None) => shutdown,
                    Err(error) => Err(*error),
                }
            }
            _ => shutdown,
        };
        if finalized {
            confirmation.outcome = Some(outcome.clone());
        }
        outcome
    }

    async fn confirm_stop(
        &self,
        receipt: CommandReceipt<TerminationCompletion>,
    ) -> Result<Option<TerminationOutcome>, SupervisorShutdownFailureKind> {
        let completion = match receipt {
            CommandReceipt::Accepted(completion) | CommandReceipt::Shared(completion) => {
                match completion.wait().await {
                    Ok(completion) => completion,
                    Err(error) => {
                        eprintln!("[openclaw-stop] stop completion failed: {error}");
                        return Err(SupervisorShutdownFailureKind::from(error));
                    }
                }
            }
            CommandReceipt::AlreadySatisfied => {
                return Ok(match self.handle.snapshot().last_outcome() {
                    Some(SupervisorOutcome::Terminated(
                        TerminationCompletion::Completed(outcome)
                        | TerminationCompletion::Superseded {
                            final_outcome: outcome,
                            ..
                        },
                    )) => Some(outcome.clone()),
                    _ => None,
                });
            }
            CommandReceipt::Rejected(SupervisorRejection::NoTerminationAuthority) => {
                return Ok(None);
            }
            CommandReceipt::Busy => return Err(SupervisorShutdownFailureKind::Busy),
            CommandReceipt::Rejected(rejection) => {
                return Err(SupervisorShutdownFailureKind::Rejected(rejection));
            }
            CommandReceipt::ShuttingDown => {
                return Err(SupervisorShutdownFailureKind::ShuttingDown);
            }
        };
        let outcome = match completion {
            TerminationCompletion::Completed(outcome)
            | TerminationCompletion::Superseded {
                final_outcome: outcome,
                ..
            } => outcome,
        };
        Ok(Some(outcome))
    }

    fn confirmed_shutdown_outcome(&self) -> Option<ShutdownOutcome> {
        match self.handle.snapshot().last_outcome() {
            Some(SupervisorOutcome::ShutDown(outcome)) => Some(outcome.clone()),
            _ => None,
        }
    }
}

async fn observe_lifecycle(
    mut snapshots: tokio::sync::watch::Receiver<SupervisorSnapshot>,
    logs: LifecycleLogBuffer,
    cancellation: tokio_util::sync::CancellationToken,
) {
    let mut previous = None;
    loop {
        let snapshot = snapshots.borrow_and_update().clone();
        if previous.as_ref() != Some(&snapshot) {
            let logs = snapshot
                .process()
                .or_else(|| previous.as_ref().and_then(SupervisorSnapshot::process))
                .map(|process| {
                    logs.for_process(LifecycleProcess::Gateway(process.identity().pid()))
                })
                .unwrap_or_else(|| logs.clone());
            logs.append(LogStream::Stdout, format!(
                "[gateway] supervisor phase={:?} operation={:?} restart_failures={} failure={:?} outcome={:?}",
                snapshot.phase(), snapshot.active_operation(), snapshot.restart_episode().settled_failures(), snapshot.failure(), snapshot.last_outcome(),
            ).as_bytes());
            logs.flush().await;
            previous = Some(snapshot);
        }
        tokio::select! {
            _ = cancellation.cancelled() => break,
            changed = snapshots.changed() => if changed.is_err() { break },
        }
    }
    logs.flush().await;
}

pub struct PendingSupervisorJoin {
    task: tokio::task::JoinHandle<Result<(), SupervisorJoinError>>,
}

impl PendingSupervisorJoin {
    pub async fn wait(&mut self) -> Result<(), SupervisorJoinError> {
        (&mut self.task).await.map_err(SupervisorJoinError::from)?
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SupervisorShutdownFailureKind {
    CompletionFailed,
    SupervisorStopped,
    Busy,
    Rejected(SupervisorRejection),
    ShuttingDown,
    MissingOutcome,
}

impl From<CompletionError> for SupervisorShutdownFailureKind {
    fn from(error: CompletionError) -> Self {
        match error {
            CompletionError::Failed(_) => Self::CompletionFailed,
            CompletionError::SupervisorStopped => Self::SupervisorStopped,
        }
    }
}

impl fmt::Display for SupervisorShutdownFailureKind {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::CompletionFailed => formatter.write_str("supervisor shutdown failed"),
            Self::SupervisorStopped => {
                formatter.write_str("supervisor stopped before shutdown completed")
            }
            Self::Busy => formatter.write_str("supervisor shutdown was busy"),
            Self::Rejected(_) => formatter.write_str("supervisor shutdown was rejected"),
            Self::ShuttingDown => formatter.write_str("supervisor stopped accepting shutdown"),
            Self::MissingOutcome => {
                formatter.write_str("supervisor shutdown outcome was unavailable")
            }
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SupervisorJoinError {
    Cancelled,
    Panicked,
    CleanupFailed,
}

impl From<tokio::task::JoinError> for SupervisorJoinError {
    fn from(error: tokio::task::JoinError) -> Self {
        if error.is_cancelled() {
            Self::Cancelled
        } else {
            Self::Panicked
        }
    }
}

impl fmt::Display for SupervisorJoinError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Cancelled => formatter.write_str("supervisor task was cancelled"),
            Self::Panicked => formatter.write_str("supervisor task panicked"),
            Self::CleanupFailed => formatter.write_str("OpenClaw OAuth process cleanup failed"),
        }
    }
}

impl std::error::Error for SupervisorJoinError {}

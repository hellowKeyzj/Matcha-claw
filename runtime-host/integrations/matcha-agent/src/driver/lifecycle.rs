use foundation::process::supervision::{
    RestartOutcome, StartOutcome, SupervisorPhase, SupervisorSnapshot, TerminationCompletion,
};
use runtime_directory::{
    LifecycleOps, OwnedRuntimeFuture, RuntimeControlFailure, RuntimeControlOps,
    RuntimeControlReadiness, RuntimeGatewayHealth, RuntimeGatewayStatus, RuntimeLifecycleFailure,
    RuntimeLogEntry, RuntimeLogSnapshot, RuntimeStartFailure,
};
use tokio_util::sync::CancellationToken;

use super::{MatchaAgentInstance, MatchaRuntimeDriver};
use crate::{lifecycle::output::OutputStream, peer::LifecycleError};

// Each `diagnostics.query` record is capped at ~2 KiB of context plus envelope fields; keeping
// pages at 200 records stays comfortably under the shared control WebSocket's 1 MiB frame limit,
// and querying in descending order fetches only the newest 4,000 records regardless of DB size.
const ARCHIVE_DIAGNOSTICS_PAGE_LIMIT: usize = 200;
const ARCHIVE_DIAGNOSTICS_TAIL_RECORDS: usize = 4000;
const ARCHIVE_DIAGNOSTICS_MAX_PAGES: usize =
    ARCHIVE_DIAGNOSTICS_TAIL_RECORDS / ARCHIVE_DIAGNOSTICS_PAGE_LIMIT;

impl MatchaRuntimeDriver {
    /// Collects sanitized Matcha Agent lifecycle stdio logs plus the newest structured records
    /// from `diagnostics.query` (`order: "desc"`) for inclusion in the diagnostics archive.
    pub async fn diagnostic_logs(&self, cancellation: &CancellationToken) -> RuntimeLogSnapshot {
        let lifecycle = self.lifecycle_logs().snapshot_with_coverage();
        let mut entries = Vec::with_capacity(lifecycle.entries.len());
        for entry in lifecycle.entries {
            let source = match entry.stream() {
                OutputStream::Stdout => "stdout",
                OutputStream::Stderr => "stderr",
            };
            entries.push(RuntimeLogEntry {
                source,
                line: entry.line().to_owned(),
            });
        }

        let running = self.lifecycle_handle().snapshot().phase() == SupervisorPhase::Running;
        let mut latest_id = 0_u64;
        let mut before_id: Option<u64> = None;
        let mut truncated = false;
        let mut store_unavailable = !running;
        let mut write_failures = 0_u64;
        let mut retained = Vec::new();

        if running {
            let native = self.native_client();
            for page_index in 0..ARCHIVE_DIAGNOSTICS_MAX_PAGES {
                if cancellation.is_cancelled() {
                    truncated = true;
                    break;
                }
                let remaining = ARCHIVE_DIAGNOSTICS_TAIL_RECORDS.saturating_sub(retained.len());
                if remaining == 0 {
                    truncated = true;
                    break;
                }
                let page_limit = remaining.min(ARCHIVE_DIAGNOSTICS_PAGE_LIMIT);
                let params = match before_id {
                    Some(cursor) => serde_json::json!({
                        "order": "desc",
                        "beforeId": cursor,
                        "limit": page_limit,
                    }),
                    None => serde_json::json!({
                        "order": "desc",
                        "limit": page_limit,
                    }),
                };
                let response = match native
                    .call_cancellable("diagnostics.query", params, cancellation)
                    .await
                {
                    Ok(response) => response,
                    Err(_) => {
                        if !cancellation.is_cancelled() {
                            store_unavailable = true;
                        }
                        truncated = true;
                        break;
                    }
                };
                let Ok(page) =
                    crate::diagnostics::parse_archive_tail_page(response, before_id, page_limit)
                else {
                    store_unavailable = true;
                    truncated = true;
                    break;
                };
                write_failures = write_failures.max(page.write_failures);
                latest_id = latest_id.max(page.highest_id);
                let advanced = match (before_id, page.next_before_id) {
                    (Some(previous), Some(next)) => next < previous,
                    (None, Some(_)) => true,
                    (_, None) => false,
                };
                before_id = page.next_before_id;
                retained.extend(page.records);
                if page.item_count < page_limit || !advanced || before_id.is_none_or(|id| id <= 1) {
                    break;
                }
                if page_index + 1 == ARCHIVE_DIAGNOSTICS_MAX_PAGES {
                    truncated = true;
                }
            }
        }

        // Reverse descending pages back to chronological ascending order for readable archive logs.
        entries.extend(
            retained
                .into_iter()
                .rev()
                .map(crate::diagnostics::format_archive_record),
        );
        if write_failures > 0 {
            entries.push(RuntimeLogEntry {
                source: "diagnostics",
                line: format!("writeFailuresSinceOpen={write_failures}"),
            });
        }
        if store_unavailable {
            truncated = true;
            entries.push(RuntimeLogEntry {
                source: "diagnostics",
                line: "Matcha Agent diagnostics store unavailable; only retained lifecycle logs are shown.".to_owned(),
            });
        }

        RuntimeLogSnapshot {
            entries,
            cursor: latest_id,
            reset: false,
            truncated,
            lifecycle_tail_evicted: lifecycle.tail_evicted,
        }
    }
}

impl LifecycleOps for MatchaRuntimeDriver {
    fn snapshot(&self) -> SupervisorSnapshot {
        self.lifecycle_handle().snapshot()
    }

    fn subscribe(&self) -> tokio::sync::watch::Receiver<SupervisorSnapshot> {
        self.lifecycle_handle().subscribe()
    }

    fn start(&self) -> OwnedRuntimeFuture<Result<StartOutcome, RuntimeStartFailure>> {
        let lifecycle = self.lifecycle_handle();
        Box::pin(async move { lifecycle.start().await.map_err(map_matcha_start_failure) })
    }

    fn stop(&self) -> OwnedRuntimeFuture<Result<TerminationCompletion, RuntimeLifecycleFailure>> {
        let lifecycle = self.lifecycle_handle();
        Box::pin(async move {
            lifecycle.advance_source_epoch();
            lifecycle.stop().await.map_err(map_matcha_lifecycle_failure)
        })
    }

    fn restart(&self) -> OwnedRuntimeFuture<Result<RestartOutcome, RuntimeLifecycleFailure>> {
        let lifecycle = self.lifecycle_handle();
        Box::pin(async move {
            lifecycle.advance_source_epoch();
            lifecycle
                .restart()
                .await
                .map_err(map_matcha_lifecycle_failure)
        })
    }
}

impl LifecycleOps for MatchaAgentInstance {
    fn snapshot(&self) -> SupervisorSnapshot {
        self.runtime_driver().snapshot()
    }

    fn subscribe(&self) -> tokio::sync::watch::Receiver<SupervisorSnapshot> {
        self.runtime_driver().subscribe()
    }

    fn start(&self) -> OwnedRuntimeFuture<Result<StartOutcome, RuntimeStartFailure>> {
        self.runtime_driver().start()
    }

    fn stop(&self) -> OwnedRuntimeFuture<Result<TerminationCompletion, RuntimeLifecycleFailure>> {
        self.runtime_driver().stop()
    }

    fn restart(&self) -> OwnedRuntimeFuture<Result<RestartOutcome, RuntimeLifecycleFailure>> {
        self.runtime_driver().restart()
    }
}

impl RuntimeControlOps for MatchaRuntimeDriver {
    fn logs(
        &self,
        cursor: Option<u64>,
    ) -> OwnedRuntimeFuture<Result<RuntimeLogSnapshot, RuntimeControlFailure>> {
        let native = self.native_client();
        Box::pin(async move {
            let response = native
                .call(
                    "diagnostics.query",
                    serde_json::json!({ "afterId": cursor.unwrap_or(0), "limit": 101 }),
                )
                .await
                .map_err(|_| RuntimeControlFailure::Unavailable)?;
            crate::diagnostics::project_logs(response, cursor.unwrap_or(0))
        })
    }

    fn control_readiness(
        &self,
    ) -> OwnedRuntimeFuture<Result<RuntimeControlReadiness, RuntimeControlFailure>> {
        let lifecycle = self.lifecycle_handle();
        let snapshot = lifecycle.snapshot();
        let native = self.native_client();
        Box::pin(async move {
            match snapshot.phase() {
                SupervisorPhase::Starting | SupervisorPhase::WaitingToRestart => {
                    Ok(RuntimeControlReadiness::Starting)
                }
                SupervisorPhase::Running => match native
                    .probe_ready(&tokio_util::sync::CancellationToken::new())
                    .await
                {
                    Ok(()) => {
                        let current = lifecycle.snapshot();
                        Ok(
                            if current.phase() == SupervisorPhase::Running
                                && current.process() == snapshot.process()
                            {
                                RuntimeControlReadiness::Ready
                            } else {
                                RuntimeControlReadiness::Unavailable
                            },
                        )
                    }
                    Err(_) => Ok(RuntimeControlReadiness::Unavailable),
                },
                _ => Ok(RuntimeControlReadiness::Unavailable),
            }
        })
    }

    fn gateway_health(
        &self,
        _probe: bool,
    ) -> OwnedRuntimeFuture<Result<RuntimeGatewayHealth, RuntimeControlFailure>> {
        // Native HTTP health describes only its listener, not CLI or model availability.
        Box::pin(async { Err(RuntimeControlFailure::Unsupported) })
    }

    fn gateway_status(
        &self,
        _include_channel_summary: bool,
    ) -> OwnedRuntimeFuture<Result<RuntimeGatewayStatus, RuntimeControlFailure>> {
        Box::pin(async { Err(RuntimeControlFailure::Unsupported) })
    }

    fn control_ui_url(&self) -> OwnedRuntimeFuture<Result<String, RuntimeControlFailure>> {
        Box::pin(async { Err(RuntimeControlFailure::Unsupported) })
    }
}

fn map_matcha_start_failure(error: LifecycleError) -> RuntimeStartFailure {
    match error {
        LifecycleError::CompletionFailed => RuntimeStartFailure::CompletionFailed,
        LifecycleError::SupervisorStopped => RuntimeStartFailure::SupervisorStopped,
        LifecycleError::AlreadySatisfied => {
            unreachable!("Matcha peer start reports already satisfied as Started")
        }
        LifecycleError::Busy => RuntimeStartFailure::Busy,
        LifecycleError::Rejected(rejection) => RuntimeStartFailure::Rejected(rejection),
        LifecycleError::ShuttingDown => RuntimeStartFailure::ShuttingDown,
    }
}

fn map_matcha_lifecycle_failure(error: LifecycleError) -> RuntimeLifecycleFailure {
    match error {
        LifecycleError::CompletionFailed => RuntimeLifecycleFailure::CompletionFailed,
        LifecycleError::SupervisorStopped => RuntimeLifecycleFailure::SupervisorStopped,
        LifecycleError::AlreadySatisfied => RuntimeLifecycleFailure::AlreadySatisfied,
        LifecycleError::Busy => RuntimeLifecycleFailure::Busy,
        LifecycleError::Rejected(rejection) => RuntimeLifecycleFailure::Rejected(rejection),
        LifecycleError::ShuttingDown => RuntimeLifecycleFailure::ShuttingDown,
    }
}

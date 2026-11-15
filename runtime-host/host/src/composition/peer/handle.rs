use std::sync::Arc;

use foundation::{execution::OwnerRuntimeHandle, process::supervision::SupervisorPhase};
use openclaw::gateway::request::{
    OpenClawBrowserGatewayRequest, OpenClawCanvasGatewayRequest, OpenClawMcpAppGatewayRequest,
    OpenClawProgressCardGatewayRequest, OpenClawQuestionListGatewayRequest,
    OpenClawQuestionResolveGatewayRequest, OpenClawVideoTaskRefreshGatewayRequest,
};
use platform::call::CallReceipt;
use runtime_directory::{RuntimeControlLifecycleError, RuntimeDriverIdentity, call::RuntimeControlCallContext};
use serde_json::Value;
use tokio::sync::oneshot;

use crate::{
    HostState, RuntimeState,
    composition::OpenClawLogSnapshot,
    composition::runtime_ports::{
        RuntimeControlFailure, RuntimeControlReadiness, RuntimeGatewayHealth, RuntimeGatewayStatus,
        RuntimeLogSnapshot,
    },
};

use super::{
    PeerCommand, PeerQuery, PeerStartupState, RuntimeStopCommandError,
    command::RuntimeLifecycleCall,
};

#[derive(Clone)]
pub(crate) struct PeerHandle {
    owner: OwnerRuntimeHandle<PeerCommand, PeerQuery>,
    admission: Arc<crate::composition::admission::HostAdmission>,
    open_claw: Arc<openclaw::driver::OpenClawDriver>,
    matcha_agent: Arc<matcha_agent::driver::MatchaRuntimeDriver>,
    runtime_directory: Arc<crate::composition::runtime_ports::RuntimeDriverDirectory>,
    startup: PeerStartupState,
}

impl runtime_directory::RuntimeEndpointDirectorySource for PeerHandle {
    fn runtime_endpoint_directory<'a>(
        &'a self,
    ) -> runtime_directory::RuntimeEndpointDirectoryFuture<'a> {
        Box::pin(async move { PeerHandle::runtime_endpoint_directory(self).await })
    }
}

impl openclaw::plugins::OpenClawPluginsLifecyclePort for PeerHandle {
    fn start_openclaw_runtime<'a>(&'a self) -> plugins_module::ports::PluginsFuture<'a, bool> {
        Box::pin(async move {
            let Some(reservation) = self.open_claw.try_reserve_lifecycle() else {
                return false;
            };
            match self.open_claw.supervisor_handle().snapshot().phase() {
                SupervisorPhase::Running => return true,
                SupervisorPhase::Idle => {}
                _ => return false,
            }
            matches!(
                self.request_command(|reply| PeerCommand::AutostartOpenClaw {
                    reservation: Arc::new(reservation),
                    reply,
                })
                .await,
                Ok(Ok(state)) if state.lifecycle() == crate::RuntimeLifecycle::Running
            )
        })
    }

    fn restart_openclaw_runtime<'a>(&'a self) -> plugins_module::ports::PluginsFuture<'a, bool> {
        Box::pin(async move {
            matches!(
                self.request_command(|reply| PeerCommand::RestartOpenClawAfterPluginChange {
                    reservation: None,
                    reply,
                })
                .await,
                Ok(Ok(_))
            )
        })
    }
}

impl PeerHandle {
    pub(crate) fn new(
        owner: OwnerRuntimeHandle<PeerCommand, PeerQuery>,
        admission: Arc<crate::composition::admission::HostAdmission>,
        runtime_directory: Arc<crate::composition::runtime_ports::RuntimeDriverDirectory>,
        open_claw: Arc<openclaw::driver::OpenClawDriver>,
        matcha_agent: Arc<matcha_agent::driver::MatchaRuntimeDriver>,
        startup: PeerStartupState,
    ) -> Self {
        Self {
            owner,
            admission,
            runtime_directory,
            open_claw,
            matcha_agent,
            startup,
        }
    }

    pub(crate) fn matcha_client(&self) -> matcha_agent::client::Client {
        self.matcha_agent.native_client()
    }

    pub(crate) async fn state(&self) -> Result<HostState, ()> {
        self.request_query(|reply| PeerQuery::State { reply }).await
    }

    pub(crate) async fn runtime_endpoint_directory(
        &self,
    ) -> Result<runtime_directory::Directory, ()> {
        let state = self.state().await?;
        let mut directory = runtime_directory::Directory::from_lifecycles(
            runtime_lifecycle(state.matcha().lifecycle()),
            runtime_lifecycle(state.open_claw().lifecycle()),
        ).with_goal_support(|identity| self.runtime_directory.supports_goal(&identity.endpoint()));
        let read_agents = |identity: RuntimeDriverIdentity, endpoint, ready: bool| async move {
            if !ready {
                return Ok(None);
            }
            let driver = self.runtime_directory.lookup(&identity.endpoint()).ok_or(())?;
            let ops = driver.subagent_ops().ok_or(())?;
            let subagents::Outcome::Agents { default_id, agents, .. } = ops
                .subagents(subagents::Command::List { endpoint })
                .await
            else {
                return Err(());
            };
            Ok(Some((default_id, agents.into_iter().map(|agent| agent.id).collect())))
        };
        let (open_claw, matcha) = tokio::try_join!(
            read_agents(
                RuntimeDriverIdentity::open_claw(),
                subagents::NativeEndpoint::OpenClawLocal,
                directory.endpoints()[0].lifecycle().is_ready(),
            ),
            read_agents(
                RuntimeDriverIdentity::matcha_agent(),
                subagents::NativeEndpoint::MatchaAgentLocal,
                directory.endpoints()[1].lifecycle().is_ready(),
            ),
        )?;
        for (identity, catalog) in [
            (RuntimeDriverIdentity::open_claw(), open_claw),
            (RuntimeDriverIdentity::matcha_agent(), matcha),
        ] {
            if let Some((default_id, agent_ids)) = catalog {
                directory = directory.with_agent_catalog(identity, default_id, agent_ids);
            }
        }
        Ok(directory)
    }

    pub(crate) fn prepare_peer_autostart(&self, open_claw_auto_start: bool) -> PeerAutostart {
        self.startup.begin_matcha();
        let open_claw_reservation = open_claw_auto_start
            .then(|| self.open_claw.try_reserve_lifecycle())
            .flatten()
            .map(Arc::new);
        if open_claw_reservation.is_some() {
            self.startup.begin_open_claw();
        }
        PeerAutostart {
            peer: self.clone(),
            matcha_pending: true,
            open_claw_pending: open_claw_auto_start,
            open_claw_reservation,
        }
    }

    #[cfg(test)]
    pub(crate) async fn request_peer_autostart(
        &self,
        open_claw_auto_start: bool,
    ) -> Result<(), super::AutostartOpenClawError> {
        self.prepare_peer_autostart(open_claw_auto_start)
            .run()
            .await
    }

    pub(crate) fn matcha_state(&self) -> RuntimeState {
        self.startup.matcha_state(self.admission.state().phase(), || {
            let snapshot = super::status::matcha_lifecycle_snapshot(&self.runtime_directory);
            (RuntimeState::from_snapshot(&snapshot), snapshot.process())
        })
    }

    pub(crate) fn subscribe_matcha_startup(&self) -> tokio::sync::watch::Receiver<()> {
        self.startup.subscribe_matcha()
    }

    pub(crate) async fn matcha_ready(
        &self,
        process: foundation::process::ProcessObservation,
    ) -> Result<(), ()> {
        self.owner
            .send_command(PeerCommand::MatchaReady { process })
            .await
            .map_err(|_| ())
    }

    pub(crate) async fn open_claw_status(&self) -> Result<RuntimeState, ()> {
        self.request_query(|reply| PeerQuery::OpenClawStatus { reply })
            .await
    }

    pub(crate) async fn admit_runtime_start(
        &self,
        endpoint: platform::endpoint::runtime_address::RuntimeEndpoint,
        call: RuntimeControlCallContext,
    ) -> Result<CallReceipt, RuntimeControlLifecycleError> {
        let call = RuntimeLifecycleCall::new(call);
        self.admit_runtime_command(
            PeerCommand::StartRuntime {
                reservation: None,
                endpoint,
                call: call.clone(),
            },
            call,
        )
        .await
    }

    pub(crate) async fn admit_runtime_stop(
        &self,
        endpoint: platform::endpoint::runtime_address::RuntimeEndpoint,
        call: RuntimeControlCallContext,
    ) -> Result<CallReceipt, RuntimeControlLifecycleError> {
        let call = RuntimeLifecycleCall::new(call);
        self.admit_runtime_command(
            PeerCommand::StopRuntime {
                reservation: None,
                endpoint,
                call: Some(call.clone()),
                reply: None,
            },
            call,
        )
        .await
    }

    pub(crate) async fn admit_runtime_restart(
        &self,
        endpoint: platform::endpoint::runtime_address::RuntimeEndpoint,
        call: RuntimeControlCallContext,
    ) -> Result<CallReceipt, RuntimeControlLifecycleError> {
        let call = RuntimeLifecycleCall::new(call);
        self.admit_runtime_command(
            PeerCommand::RestartRuntime {
                reservation: None,
                endpoint,
                call: call.clone(),
            },
            call,
        )
        .await
    }

    pub(crate) async fn admit_runtime_repair(
        &self,
        endpoint: platform::endpoint::runtime_address::RuntimeEndpoint,
        call: RuntimeControlCallContext,
    ) -> Result<CallReceipt, RuntimeControlLifecycleError> {
        let call = RuntimeLifecycleCall::new(call);
        self.admit_runtime_command(
            PeerCommand::RepairRuntime { endpoint, call: call.clone(), reservation: None },
            call,
        ).await
    }

    pub(crate) async fn runtime_repair_status(
        &self,
    ) -> Result<runtime_directory::RuntimeRepairSnapshot, ()> {
        self.request_query(|reply| PeerQuery::OpenClawRepairStatus { reply }).await
    }

    async fn admit_runtime_command(
        &self,
        mut command: PeerCommand,
        call: RuntimeLifecycleCall,
    ) -> Result<CallReceipt, RuntimeControlLifecycleError> {
        let endpoint = match &command {
            PeerCommand::StartRuntime { endpoint, .. }
            | PeerCommand::StopRuntime { endpoint, .. }
            | PeerCommand::RestartRuntime { endpoint, .. }
            | PeerCommand::RepairRuntime { endpoint, .. } => endpoint,
            _ => unreachable!("manual admission only accepts lifecycle commands"),
        };
        let mut detail = runtime_directory::call::RuntimeControlCallDetail::new(endpoint);
        let admission = if matches!(&command, PeerCommand::RepairRuntime { endpoint, .. }
            if *endpoint != runtime_directory::RuntimeDriverIdentity::open_claw().endpoint()) {
            Err(RuntimeControlLifecycleError::Unsupported)
        } else {
            self.admission.admit_request()
            .map_err(|_| RuntimeControlLifecycleError::Unavailable)
            .and_then(|()| {
                if !command.reserve_lifecycle(&self.open_claw) {
                    return Err(RuntimeControlLifecycleError::Busy);
                }
                self.owner.try_send_command(command).map_err(|_| RuntimeControlLifecycleError::Unavailable)
            })
        };
        if let Err(error) = admission {
            eprintln!(
                "[runtime-control] call_id={} enqueue rejected: {error:?}",
                call.context.id().as_str()
            );
            detail.result = Some(if error == RuntimeControlLifecycleError::Unsupported {
                runtime_directory::call::RuntimeControlCallResult::Unsupported
            } else {
                runtime_directory::call::RuntimeControlCallResult::Unavailable
            });
            detail.error = Some(error);
            runtime_directory::call::finish_runtime_control_call(
                Some(call.context),
                platform::call::CallStatus::Rejected,
                &detail,
            )
            .await;
            return Err(error);
        }
        call.accepted().await.map_err(|error| {
            eprintln!(
                "[runtime-control] call_id={} enqueued; admission audit failed: {error}",
                call.context.id().as_str(),
            );
            RuntimeControlLifecycleError::CommandFailed
        })
    }

    pub(crate) async fn stop_runtime(
        &self,
        endpoint: platform::endpoint::runtime_address::RuntimeEndpoint,
        call: Option<runtime_directory::call::RuntimeControlCallContext>,
    ) -> Result<Result<RuntimeState, RuntimeStopCommandError>, ()> {
        self.request_command(|reply| PeerCommand::StopRuntime {
            reservation: None,
            endpoint,
            call: call.map(RuntimeLifecycleCall::new),
            reply: Some(reply),
        })
        .await
    }

    pub(crate) async fn open_claw_logs(
        &self,
        cursor: Option<u64>,
    ) -> Result<Result<OpenClawLogSnapshot, ()>, ()> {
        self.request_query(|reply| PeerQuery::OpenClawLogs { cursor, reply })
            .await
    }

    pub(crate) async fn matcha_diagnostic_logs(
        &self,
    ) -> Result<Result<RuntimeLogSnapshot, ()>, ()> {
        let cancellation = tokio_util::sync::CancellationToken::new();
        let _cancel_on_drop = cancellation.clone().drop_guard();
        self.request_query(|reply| PeerQuery::MatchaDiagnosticLogs {
            cancellation,
            reply,
        })
        .await
    }

    pub(crate) async fn open_claw_gateway_health(
        &self,
        probe: bool,
    ) -> Result<Result<openclaw::gateway::wire::GatewayHealthSnapshot, ()>, ()> {
        match self.open_claw_gateway_health_observation(probe).await {
            Ok(Ok(observation)) => Ok(observation.observe().await.map_err(|_| ())),
            Ok(Err(_)) | Err(_) => Ok(Err(())),
        }
    }

    pub(crate) async fn open_claw_gateway_health_observation(
        &self,
        probe: bool,
    ) -> Result<
        Result<crate::composition::OpenClawGatewayHealthObservation, crate::RequestAdmissionClosed>,
        (),
    > {
        self.request_query(|reply| PeerQuery::OpenClawGatewayHealth { probe, reply })
            .await
    }

    pub(crate) async fn open_claw_gateway_status(
        &self,
        include_channel_summary: bool,
    ) -> Result<Result<openclaw::gateway::wire::GatewayStatusSnapshot, ()>, ()> {
        match self
            .open_claw_gateway_status_observation(include_channel_summary)
            .await
        {
            Ok(Ok(observation)) => Ok(observation.observe().await.map_err(|_| ())),
            Ok(Err(_)) | Err(_) => Ok(Err(())),
        }
    }

    pub(crate) async fn open_claw_gateway_status_observation(
        &self,
        include_channel_summary: bool,
    ) -> Result<
        Result<crate::composition::OpenClawGatewayStatusObservation, crate::RequestAdmissionClosed>,
        (),
    > {
        self.request_query(|reply| PeerQuery::OpenClawGatewayStatus {
            include_channel_summary,
            reply,
        })
        .await
    }

    pub(crate) async fn open_claw_control_ui_url(&self) -> Result<String, ()> {
        self.request_query(|reply| PeerQuery::OpenClawControlUiUrl { reply })
            .await
    }

    pub(crate) async fn open_claw_gateway_snapshot(&self) -> Value {
        match self
            .request_query(|reply| PeerQuery::OpenClawGatewaySnapshot { reply })
            .await
        {
            Ok(Ok(observation)) => observation.observe().await,
            Ok(Err(_)) | Err(_) => {
                crate::composition::OpenClawGatewaySnapshotObservation::unavailable()
            }
        }
    }

    pub(crate) async fn open_claw_control_snapshot(&self) -> Value {
        match self
            .request_query(|reply| PeerQuery::OpenClawControlSnapshot { reply })
            .await
        {
            Ok(Ok(observation)) => observation.observe().await,
            Ok(Err(_)) | Err(_) => {
                crate::composition::OpenClawControlSnapshotObservation::unavailable()
            }
        }
    }

    pub(crate) async fn runtime_logs(
        &self,
        endpoint: platform::endpoint::runtime_address::RuntimeEndpoint,
        cursor: Option<u64>,
    ) -> Result<Result<RuntimeLogSnapshot, RuntimeControlFailure>, ()> {
        self.request_query(|reply| PeerQuery::RuntimeLogs {
            endpoint,
            cursor,
            reply,
        })
        .await
    }

    pub(crate) async fn runtime_control_readiness(
        &self,
        endpoint: platform::endpoint::runtime_address::RuntimeEndpoint,
    ) -> Result<Result<RuntimeControlReadiness, RuntimeControlFailure>, ()> {
        self.request_query(|reply| PeerQuery::RuntimeControlReadiness { endpoint, reply })
            .await
    }

    pub(crate) async fn runtime_gateway_health(
        &self,
        endpoint: platform::endpoint::runtime_address::RuntimeEndpoint,
        probe: bool,
    ) -> Result<Result<RuntimeGatewayHealth, RuntimeControlFailure>, ()> {
        self.request_query(|reply| PeerQuery::RuntimeGatewayHealth {
            endpoint,
            probe,
            reply,
        })
        .await
    }

    pub(crate) async fn runtime_gateway_status(
        &self,
        endpoint: platform::endpoint::runtime_address::RuntimeEndpoint,
        include_channel_summary: bool,
    ) -> Result<Result<RuntimeGatewayStatus, RuntimeControlFailure>, ()> {
        self.request_query(|reply| PeerQuery::RuntimeGatewayStatus {
            endpoint,
            include_channel_summary,
            reply,
        })
        .await
    }

    pub(crate) async fn runtime_control_ui_url(
        &self,
        endpoint: platform::endpoint::runtime_address::RuntimeEndpoint,
    ) -> Result<Result<String, RuntimeControlFailure>, ()> {
        self.request_query(|reply| PeerQuery::RuntimeControlUiUrl { endpoint, reply })
            .await
    }

    pub(crate) async fn open_claw_browser_request(
        &self,
        request: OpenClawBrowserGatewayRequest,
        call: Option<openclaw::gateway::loopback::GatewayCallContext>,
    ) -> Result<openclaw::port::OpenClawGatewayRequestOutcome, crate::RequestAdmissionClosed> {
        self.request_query(|reply| PeerQuery::OpenClawBrowserRequest {
            request,
            call,
            reply,
        })
        .await
        .map_err(|_| crate::RequestAdmissionClosed::new(crate::HostPhase::ShutDown))?
    }

    pub(crate) async fn open_claw_mcp_app_request(
        &self,
        request: OpenClawMcpAppGatewayRequest,
        call: Option<openclaw::gateway::loopback::GatewayCallContext>,
    ) -> Result<openclaw::port::OpenClawGatewayRequestOutcome, crate::RequestAdmissionClosed> {
        self.request_query(|reply| PeerQuery::OpenClawMcpAppRequest {
            request,
            call,
            reply,
        })
        .await
        .map_err(|_| crate::RequestAdmissionClosed::new(crate::HostPhase::ShutDown))?
    }

    pub(crate) async fn open_claw_canvas_request(
        &self,
        request: OpenClawCanvasGatewayRequest,
        call: Option<openclaw::gateway::loopback::GatewayCallContext>,
    ) -> Result<openclaw::port::OpenClawGatewayRequestOutcome, crate::RequestAdmissionClosed> {
        self.request_query(|reply| PeerQuery::OpenClawCanvasRequest {
            request,
            call,
            reply,
        })
        .await
        .map_err(|_| crate::RequestAdmissionClosed::new(crate::HostPhase::ShutDown))?
    }

    pub(crate) async fn open_claw_progress_card_request(
        &self,
        request: OpenClawProgressCardGatewayRequest,
    ) -> Result<openclaw::port::OpenClawGatewayRequestOutcome, crate::RequestAdmissionClosed> {
        self.request_query(|reply| PeerQuery::OpenClawProgressCardRequest { request, reply })
            .await
            .map_err(|_| crate::RequestAdmissionClosed::new(crate::HostPhase::ShutDown))?
    }

    pub(crate) async fn open_claw_question_list(
        &self,
        request: OpenClawQuestionListGatewayRequest,
    ) -> Result<openclaw::port::OpenClawGatewayRequestOutcome, crate::RequestAdmissionClosed> {
        self.request_query(|reply| PeerQuery::OpenClawQuestionList { request, reply })
            .await
            .map_err(|_| crate::RequestAdmissionClosed::new(crate::HostPhase::ShutDown))?
    }

    pub(crate) async fn open_claw_question_resolve(
        &self,
        request: OpenClawQuestionResolveGatewayRequest,
        call: Option<openclaw::gateway::loopback::GatewayCallContext>,
    ) -> Result<openclaw::port::OpenClawGatewayRequestOutcome, crate::RequestAdmissionClosed> {
        self.request_query(|reply| PeerQuery::OpenClawQuestionResolve {
            request,
            call,
            reply,
        })
        .await
        .map_err(|_| crate::RequestAdmissionClosed::new(crate::HostPhase::ShutDown))?
    }

    pub(crate) async fn open_claw_video_task_refresh(
        &self,
        request: OpenClawVideoTaskRefreshGatewayRequest,
        call: Option<openclaw::gateway::loopback::GatewayCallContext>,
    ) -> Result<openclaw::port::OpenClawGatewayRequestOutcome, crate::RequestAdmissionClosed> {
        self.request_query(|reply| PeerQuery::OpenClawVideoTaskRefresh { request, call, reply })
            .await
            .map_err(|_| crate::RequestAdmissionClosed::new(crate::HostPhase::ShutDown))?
    }

    async fn request_command<T>(
        &self,
        command: impl FnOnce(oneshot::Sender<T>) -> PeerCommand,
    ) -> Result<T, ()> {
        let (reply, response) = oneshot::channel();
        let mut command = command(reply);
        let call = match &command {
            PeerCommand::StopRuntime { endpoint, call, .. } => {
                call.clone().map(|call| (call, endpoint.clone()))
            }
            _ => None,
        };
        if !command.reserve_lifecycle(&self.open_claw)
            || self.owner.send_command(command).await.is_err() {
            if let Some((call, endpoint)) = call {
                let mut detail = runtime_directory::call::RuntimeControlCallDetail::new(&endpoint);
                detail.result =
                    Some(runtime_directory::call::RuntimeControlCallResult::Unavailable);
                runtime_directory::call::finish_runtime_control_call(
                    Some(call.context),
                    platform::call::CallStatus::Rejected,
                    &detail,
                )
                .await;
            }
            return Err(());
        }
        response.await.map_err(|_| ())
    }

    async fn request_query<T>(
        &self,
        query: impl FnOnce(oneshot::Sender<T>) -> PeerQuery,
    ) -> Result<T, ()> {
        let (reply, response) = oneshot::channel();
        let query = query(reply);
        let call = match &query {
            PeerQuery::OpenClawBrowserRequest { call, .. } => call.clone().map(|call| {
                (
                    call,
                    openclaw::gateway::loopback::GatewayOperation::BrowserRequest,
                )
            }),
            PeerQuery::OpenClawMcpAppRequest { call, .. } => call.clone().map(|call| {
                (
                    call,
                    openclaw::gateway::loopback::GatewayOperation::McpAppRequest,
                )
            }),
            PeerQuery::OpenClawCanvasRequest { call, .. } => call.clone().map(|call| {
                (
                    call,
                    openclaw::gateway::loopback::GatewayOperation::CanvasRequest,
                )
            }),
            PeerQuery::OpenClawQuestionResolve { call, .. } => call.clone().map(|call| {
                (
                    call,
                    openclaw::gateway::loopback::GatewayOperation::QuestionResolve,
                )
            }),
            PeerQuery::OpenClawVideoTaskRefresh { call, .. } => call.clone().map(|call| {
                (
                    call,
                    openclaw::gateway::loopback::GatewayOperation::VideoTaskRefresh,
                )
            }),
            _ => None,
        };
        if self.owner.send_query(query).await.is_err() {
            if let Some((call, operation)) = call {
                if let Err(error) = openclaw::gateway::loopback::finish_gateway_call_status(
                    &call,
                    operation,
                    platform::call::CallStatus::Rejected,
                )
                .await
                {
                    eprintln!("[peer] call rejection could not be recorded: {error}");
                }
            }
            return Err(());
        }
        response.await.map_err(|_| ())
    }
}

pub(crate) struct PeerAutostart {
    peer: PeerHandle,
    matcha_pending: bool,
    open_claw_pending: bool,
    open_claw_reservation: Option<Arc<tokio::sync::OwnedMutexGuard<()>>>,
}

impl PeerAutostart {
    pub(crate) async fn run(mut self) -> Result<(), super::AutostartOpenClawError> {
        self.peer
            .owner
            .send_command(PeerCommand::AutostartMatcha)
            .await
            .map_err(|_| super::AutostartOpenClawError::PeerUnavailable)?;
        self.matcha_pending = false;
        if !self.open_claw_pending {
            return Ok(());
        }
        let (reply, response) = oneshot::channel();
        let Some(reservation) = self.open_claw_reservation.as_ref() else {
            self.open_claw_pending = false;
            return Err(super::AutostartOpenClawError::PeerUnavailable);
        };
        // Retain the permit until dispatch failure or the reply is settled.
        let command = PeerCommand::AutostartOpenClaw {
            reply,
            reservation: Arc::clone(reservation),
        };
        self.peer
            .owner
            .send_command(command)
            .await
            .map_err(|_| super::AutostartOpenClawError::PeerUnavailable)?;
        self.open_claw_pending = false;
        match response.await {
            Ok(result) => result.map(|_| ()),
            Err(_) => {
                self.peer.startup.fail_open_claw_pending();
                Err(super::AutostartOpenClawError::PeerUnavailable)
            }
        }
    }
}

impl Drop for PeerAutostart {
    fn drop(&mut self) {
        if self.matcha_pending {
            self.peer.startup.record_matcha(
                Err(runtime_directory::RuntimeStartFailure::SupervisorStopped),
                None,
            );
        }
        if self.open_claw_pending && self.open_claw_reservation.is_some() {
            self.peer.startup.record_open_claw(
                Err(runtime_directory::RuntimeStartFailure::SupervisorStopped),
                None,
            );
        }
    }
}

const fn runtime_lifecycle(
    lifecycle: crate::RuntimeLifecycle,
) -> runtime_directory::RuntimeLifecycle {
    match lifecycle {
        crate::RuntimeLifecycle::Unavailable => runtime_directory::RuntimeLifecycle::Unavailable,
        crate::RuntimeLifecycle::Idle => runtime_directory::RuntimeLifecycle::Idle,
        crate::RuntimeLifecycle::Starting => runtime_directory::RuntimeLifecycle::Starting,
        crate::RuntimeLifecycle::Running => runtime_directory::RuntimeLifecycle::Running,
        crate::RuntimeLifecycle::Stopping => runtime_directory::RuntimeLifecycle::Stopping,
        crate::RuntimeLifecycle::WaitingToRestart => {
            runtime_directory::RuntimeLifecycle::WaitingToRestart
        }
        crate::RuntimeLifecycle::Failed => runtime_directory::RuntimeLifecycle::Failed,
        crate::RuntimeLifecycle::ShutDown => runtime_directory::RuntimeLifecycle::ShutDown,
    }
}

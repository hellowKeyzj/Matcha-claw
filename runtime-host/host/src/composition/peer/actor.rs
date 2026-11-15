use std::sync::Arc;

use foundation::{
    execution::{CommandRoute, LaneRetention, OwnerSpec, QueryRoute},
    process::supervision::StartOutcome,
};

use crate::{
    composition::admission::HostAdmission, composition::runtime_ports::RuntimeDriverDirectory,
    composition::runtime_ports::RuntimeStartFailure as DriverStartFailure,
};
use organization::{OrganizationHandle, TeamRunCoordinatorHandle};
use provider_module::ProviderHandle;

use super::{
    AutostartOpenClawError, PeerCommand, PeerGlobalState, PeerKey, PeerLaneKey, PeerLaneState,
    PeerQuery, PeerStartupState, RuntimeRestartCommandError, RuntimeStartCommandError,
    RuntimeStopCommandError, command::RuntimeLifecycleCall,
};

#[derive(Clone)]
pub(crate) struct PeerShared {
    admission: Arc<HostAdmission>,
    matcha_startup_diagnostics: ::diagnostics::RuntimeStartupDiagnostics,
    matcha_agent: Arc<matcha_agent::driver::MatchaRuntimeDriver>,
    matcha_ready_projection: Arc<tokio::sync::Mutex<super::MatchaReadyProjection>>,
    open_claw: Arc<openclaw::driver::OpenClawDriver>,
    openclaw_startup_diagnostics: ::diagnostics::RuntimeStartupDiagnostics,
    provider: ProviderHandle,
    connector: connectors::ConnectorModule,
    settings: settings::SettingsModule,
    security: security::SecurityModule,
    team_run: TeamRunCoordinatorHandle,
    organization: OrganizationHandle,
    runtime_directory: Arc<RuntimeDriverDirectory>,
    startup: PeerStartupState,
}

impl PeerShared {
    pub(super) fn admission(&self) -> &HostAdmission {
        &self.admission
    }

    pub(super) fn matcha_startup_diagnostics(&self) -> &::diagnostics::RuntimeStartupDiagnostics {
        &self.matcha_startup_diagnostics
    }

    pub(super) fn matcha_agent(&self) -> &matcha_agent::driver::MatchaRuntimeDriver {
        &self.matcha_agent
    }

    pub(super) fn matcha_ready_projection(&self) -> &tokio::sync::Mutex<super::MatchaReadyProjection> {
        &self.matcha_ready_projection
    }

    pub(super) fn open_claw(&self) -> &Arc<openclaw::driver::OpenClawDriver> {
        &self.open_claw
    }

    pub(super) fn openclaw_startup_diagnostics(&self) -> &::diagnostics::RuntimeStartupDiagnostics {
        &self.openclaw_startup_diagnostics
    }

    pub(super) fn provider(&self) -> &ProviderHandle {
        &self.provider
    }

    pub(super) fn connector(&self) -> &connectors::ConnectorModule {
        &self.connector
    }

    pub(super) fn settings(&self) -> &settings::SettingsModule {
        &self.settings
    }

    pub(super) fn security(&self) -> &security::SecurityModule {
        &self.security
    }

    pub(super) fn team_run(&self) -> &TeamRunCoordinatorHandle {
        &self.team_run
    }

    pub(super) fn organization(&self) -> &OrganizationHandle {
        &self.organization
    }

    pub(super) fn runtime_directory(&self) -> &RuntimeDriverDirectory {
        &self.runtime_directory
    }

    fn runtime_state(&self, key: &PeerKey) -> crate::RuntimeState {
        if *key == crate::composition::runtime_ports::RuntimeDriverIdentity::matcha_agent().endpoint() {
            super::status::matcha_state(
                &self.runtime_directory,
                &self.matcha_startup_diagnostics,
                &self.admission,
                &self.startup,
            )
        } else if *key
            == crate::composition::runtime_ports::RuntimeDriverIdentity::open_claw().endpoint()
        {
            super::status::open_claw_state(
                &self.runtime_directory,
                &self.openclaw_startup_diagnostics,
                &self.admission,
                &self.startup,
            )
        } else {
            unreachable!("registered peer runtime must have a fixed status projection")
        }
    }

    pub(super) fn startup(&self) -> &PeerStartupState {
        &self.startup
    }

    pub(super) fn open_claw_runtime_events(&self) -> Option<&tokio::sync::mpsc::Sender<()>> {
        self.startup.runtime_events()
    }

    pub(super) async fn record_matcha_start(&self, result: Result<StartOutcome, DriverStartFailure>) {
        let process = self.matcha_ready_projection.lock().await.process;
        self.startup.record_matcha(result, process);
    }

    pub(super) fn record_open_claw_start(&self, result: Result<StartOutcome, DriverStartFailure>) {
        self.startup.record_open_claw(
            result,
            self.runtime_directory
                .lookup(
                    &crate::composition::runtime_ports::RuntimeDriverIdentity::open_claw()
                        .endpoint(),
                )
                .and_then(|driver| {
                    driver
                        .host_lifecycle_ops()
                        .and_then(|ops| ops.snapshot().process())
                }),
        );
    }

    pub(super) fn notify_open_claw_runtime(&self) {
        self.startup.notify();
    }
}

pub(crate) struct PeerOwner {
    shared: PeerShared,
}

impl PeerOwner {
    pub(crate) fn new(
        admission: Arc<HostAdmission>,
        matcha_startup_diagnostics: ::diagnostics::RuntimeStartupDiagnostics,
        matcha_agent: Arc<matcha_agent::driver::MatchaRuntimeDriver>,
        open_claw: Arc<openclaw::driver::OpenClawDriver>,
        openclaw_startup_diagnostics: ::diagnostics::RuntimeStartupDiagnostics,
        provider: ProviderHandle,
        connector: connectors::ConnectorModule,
        settings: settings::SettingsModule,
        security: security::SecurityModule,
        team_run: TeamRunCoordinatorHandle,
        organization: OrganizationHandle,
        runtime_directory: Arc<RuntimeDriverDirectory>,
        startup: PeerStartupState,
    ) -> Self {
        Self {
            shared: PeerShared {
                admission,
                matcha_startup_diagnostics,
                matcha_agent,
                matcha_ready_projection: Arc::new(tokio::sync::Mutex::new(
                    super::MatchaReadyProjection::default(),
                )),
                open_claw,
                openclaw_startup_diagnostics,
                provider,
                connector,
                settings,
                security,
                team_run,
                organization,
                runtime_directory,
                startup,
            },
        }
    }

    pub(crate) fn lane_retention() -> LaneRetention {
        LaneRetention::LowFrequency
    }
}

impl OwnerSpec for PeerOwner {
    type Command = PeerCommand;
    type Query = PeerQuery;
    type Key = PeerLaneKey;
    type Shared = PeerShared;
    type GlobalState = PeerGlobalState;
    type LaneState = PeerLaneState;

    fn split(self) -> (Self::Shared, Self::GlobalState) {
        (self.shared, ())
    }

    fn route_command(command: &Self::Command) -> CommandRoute<Self::Key> {
        command.route_command()
    }

    fn route_query(query: &Self::Query) -> QueryRoute<Self::Key> {
        query.route_query()
    }

    fn open_lane(_shared: &Self::Shared, _key: &Self::Key) -> Self::LaneState {}

    async fn handle_keyed_command(
        shared: Self::Shared,
        key: Self::Key,
        _lane: &mut Self::LaneState,
        command: Self::Command,
    ) {
        let PeerLaneKey::Lifecycle(endpoint) = key else {
            unreachable!("peer commands only use lifecycle lanes");
        };
        handle_command(&shared, &endpoint, command).await;
    }

    async fn handle_global_command(
        _shared: Self::Shared,
        _global: &mut Self::GlobalState,
        _command: Self::Command,
    ) {
    }

    async fn handle_direct_query(shared: Self::Shared, query: Self::Query) {
        handle_query(&shared, query).await;
    }

    async fn handle_keyed_query(
        shared: Self::Shared,
        _key: Self::Key,
        _lane: &mut Self::LaneState,
        query: Self::Query,
    ) {
        handle_query(&shared, query).await;
    }

    async fn handle_global_query(
        shared: Self::Shared,
        _global: &mut Self::GlobalState,
        query: Self::Query,
    ) {
        handle_query(&shared, query).await;
    }

    async fn handle_exclusive_query(
        shared: Self::Shared,
        _global: &mut Self::GlobalState,
        query: Self::Query,
    ) {
        handle_query(&shared, query).await;
    }
}

async fn handle_command(shared: &PeerShared, key: &PeerKey, mut command: PeerCommand) {
    let _reservation = match &mut command {
        PeerCommand::AutostartOpenClaw { .. } => None,
        PeerCommand::StartRuntime { reservation, .. }
        | PeerCommand::StopRuntime { reservation, .. }
        | PeerCommand::RestartRuntime { reservation, .. }
        | PeerCommand::RepairRuntime { reservation, .. }
        | PeerCommand::RestartOpenClawAfterPluginChange { reservation, .. } => reservation.take(),
        PeerCommand::AutostartMatcha | PeerCommand::MatchaReady { .. } => None,
    };
    let Some(driver) = shared.runtime_directory().lookup(key) else {
        reject_missing_lifecycle(shared, command).await;
        return;
    };
    let Some(lifecycle) = driver.host_lifecycle_ops() else {
        reject_missing_lifecycle(shared, command).await;
        return;
    };
    match command {
        PeerCommand::AutostartMatcha => {
            let _ = super::matcha::start(shared, lifecycle).await;
        }
        PeerCommand::MatchaReady { process } => {
            let snapshot = lifecycle.snapshot();
            if snapshot.phase() == foundation::process::supervision::SupervisorPhase::Running
                && snapshot.process() == Some(process)
            {
                if shared.matcha_ready_projection().lock().await.process != Some(process) {
                    shared.startup().begin_matcha();
                }
                let result = super::matcha::apply_ready_projections(shared, lifecycle).await;
                if result.is_ok() {
                    shared.team_run().recover_materialization_receipts().await;
                }
                shared
                    .record_matcha_start(result.map(|()| StartOutcome::Started))
                    .await;
            }
        }
        PeerCommand::AutostartOpenClaw { reply, reservation } => {
            let _reservation = reservation;
            let _ = reply.send(super::openclaw::autostart(shared).await);
        }
        PeerCommand::StartRuntime { call, .. } => {
            if !run_lifecycle_call(&call, key).await {
                return;
            }
            let result = start_runtime(shared, key, lifecycle).await;
            let status = match &result {
                Ok(state) => lifecycle_success_status(
                    key,
                    state,
                    runtime_directory::control_loopback::RuntimeControlOperation::LifecycleStart,
                ),
                Err(RuntimeStartCommandError::RuntimeStart(error)) => start_failure_status(*error),
            };
            let state = result
                .as_ref()
                .cloned()
                .unwrap_or_else(|_| shared.runtime_state(key));
            finish_manual_lifecycle_call(
                Some(call),
                key,
                status,
                &state,
                result
                    .as_ref()
                    .err()
                    .map(|_| runtime_directory::RuntimeControlLifecycleError::CommandFailed),
            )
            .await;
        }
        PeerCommand::StopRuntime { call, reply, .. } => {
            if let Some(call) = &call {
                if !run_lifecycle_call(call, key).await {
                    if let Some(reply) = reply {
                        let _ = reply.send(Err(RuntimeStopCommandError::AdmissionClosed));
                    }
                    return;
                }
            }
            let result = stop_runtime(shared, key, lifecycle).await;
            let status = match &result {
                Ok(state) => lifecycle_success_status(
                    key,
                    state,
                    runtime_directory::control_loopback::RuntimeControlOperation::LifecycleStop,
                ),
                Err(RuntimeStopCommandError::AdmissionClosed) => {
                    platform::call::CallStatus::Rejected
                }
                Err(RuntimeStopCommandError::RuntimeStop(error)) => {
                    lifecycle_failure_status(*error)
                }
            };
            let state = result
                .as_ref()
                .cloned()
                .unwrap_or_else(|_| shared.runtime_state(key));
            finish_manual_lifecycle_call(
                call,
                key,
                status,
                &state,
                result.as_ref().err().map(|error| match error {
                    RuntimeStopCommandError::AdmissionClosed => {
                        runtime_directory::RuntimeControlLifecycleError::Unavailable
                    }
                    RuntimeStopCommandError::RuntimeStop(_) => {
                        runtime_directory::RuntimeControlLifecycleError::CommandFailed
                    }
                }),
            )
            .await;
            if let Some(reply) = reply {
                let _ = reply.send(result);
            }
        }
        PeerCommand::RepairRuntime { call, .. } => {
            if !run_lifecycle_call(&call, key).await {
                return;
            }
            let result = super::openclaw::repair_manual(shared).await;
            let repair = shared.open_claw().repair_snapshot();
            let state = result.as_ref().cloned().unwrap_or_else(|_| shared.runtime_state(key));
            let status = if result.is_ok()
                && state.lifecycle() == crate::RuntimeLifecycle::Running
                && repair.phase == runtime_directory::RuntimeRepairPhase::Succeeded
            {
                platform::call::CallStatus::Succeeded
            } else if repair.phase == runtime_directory::RuntimeRepairPhase::Failed {
                platform::call::CallStatus::Failed
            } else {
                platform::call::CallStatus::Unknown
            };
            let mut detail = runtime_directory::call::RuntimeControlCallDetail::new(key);
            let observation = super::status::runtime_control_status(&state);
            detail.lifecycle = Some(observation.lifecycle);
            detail.failure = observation.failure;
            detail.startup_diagnostic = observation.startup_diagnostic;
            detail.repair = Some(repair);
            detail.error = result.err().map(|_| runtime_directory::RuntimeControlLifecycleError::CommandFailed);
            detail.result = Some(match status {
                platform::call::CallStatus::Succeeded => runtime_directory::call::RuntimeControlCallResult::Succeeded,
                platform::call::CallStatus::Failed => runtime_directory::call::RuntimeControlCallResult::Failed,
                _ => runtime_directory::call::RuntimeControlCallResult::Unknown,
            });
            runtime_directory::call::finish_runtime_control_call(Some(call.context), status, &detail).await;
        }
        PeerCommand::RestartOpenClawAfterPluginChange { reply, .. } => {
            let _ = reply.send(super::openclaw::restart_admitted(shared).await);
        }
        PeerCommand::RestartRuntime { call, .. } => {
            if !run_lifecycle_call(&call, key).await {
                return;
            }
            let result = restart_runtime(shared, key, lifecycle).await;
            let status = match &result {
                Ok(state) => lifecycle_success_status(
                    key,
                    state,
                    runtime_directory::control_loopback::RuntimeControlOperation::LifecycleRestart,
                ),
                Err(RuntimeRestartCommandError::RuntimeRestart(error)) => {
                    lifecycle_failure_status(*error)
                }
            };
            let state = result
                .as_ref()
                .cloned()
                .unwrap_or_else(|_| shared.runtime_state(key));
            finish_manual_lifecycle_call(
                Some(call),
                key,
                status,
                &state,
                result
                    .as_ref()
                    .err()
                    .map(|_| runtime_directory::RuntimeControlLifecycleError::CommandFailed),
            )
            .await;
        }
    }
}

async fn start_runtime(
    shared: &PeerShared,
    key: &PeerKey,
    lifecycle: &dyn crate::composition::runtime_ports::LifecycleOps,
) -> Result<crate::RuntimeState, RuntimeStartCommandError> {
    if *key == crate::composition::runtime_ports::RuntimeDriverIdentity::open_claw().endpoint() {
        return super::openclaw::start_admitted(shared).await;
    }
    let result = super::matcha::start(shared, lifecycle).await;
    super::status::runtime_start_result(result)
        .map(|()| shared.runtime_state(key))
        .map_err(RuntimeStartCommandError::RuntimeStart)
}

async fn stop_runtime(
    shared: &PeerShared,
    key: &PeerKey,
    lifecycle: &dyn crate::composition::runtime_ports::LifecycleOps,
) -> Result<crate::RuntimeState, RuntimeStopCommandError> {
    if *key == crate::composition::runtime_ports::RuntimeDriverIdentity::open_claw().endpoint() {
        return super::openclaw::stop(shared).await;
    }
    if shared.admission().admit_request().is_err() {
        return Err(RuntimeStopCommandError::AdmissionClosed);
    }
    let result = lifecycle.stop().await;
    if result.is_ok() {
        shared.startup().clear_matcha();
    }
    super::status::runtime_stop_result(result)
        .map(|()| shared.runtime_state(key))
        .map_err(RuntimeStopCommandError::RuntimeStop)
}

async fn restart_runtime(
    shared: &PeerShared,
    key: &PeerKey,
    lifecycle: &dyn crate::composition::runtime_ports::LifecycleOps,
) -> Result<crate::RuntimeState, RuntimeRestartCommandError> {
    if *key == crate::composition::runtime_ports::RuntimeDriverIdentity::open_claw().endpoint() {
        return super::openclaw::restart_manual(shared).await;
    }
    shared.startup().begin_matcha();
    let result = lifecycle.restart().await;
    let result = match result {
        Ok(outcome @ foundation::process::supervision::RestartOutcome::Restarted) => {
            super::matcha::apply_ready_projections(shared, lifecycle)
                .await
                .map(|()| outcome)
                .map_err(|_| {
                    crate::composition::runtime_ports::RuntimeLifecycleFailure::CompletionFailed
                })
        }
        other => other,
    };
    shared.record_matcha_start(
        result
            .clone()
            .map(|outcome| match outcome {
                foundation::process::supervision::RestartOutcome::Restarted => {
                    StartOutcome::Started
                }
                foundation::process::supervision::RestartOutcome::Cancelled { by, cleanup } => {
                    StartOutcome::Cancelled { by, cleanup }
                }
            })
            .map_err(super::status::lifecycle_start_failure),
    )
    .await;
    super::status::runtime_restart_result(result)
        .map(|()| shared.runtime_state(key))
        .map_err(RuntimeRestartCommandError::RuntimeRestart)
}

async fn handle_query(shared: &PeerShared, query: PeerQuery) {
    match query {
        PeerQuery::State { reply } => {
            let _ = reply.send(super::status::host_state(
                shared.admission(),
                shared.runtime_directory(),
                shared.matcha_startup_diagnostics(),
                shared.openclaw_startup_diagnostics(),
                shared.startup(),
            ));
        }
        PeerQuery::OpenClawRepairStatus { reply } => {
            let _ = reply.send(shared.open_claw().repair_snapshot());
        }
        PeerQuery::OpenClawStatus { reply } => {
            let _ = reply.send(super::status::open_claw_state(
                shared.runtime_directory(),
                shared.openclaw_startup_diagnostics(),
                shared.admission(),
                shared.startup(),
            ));
        }
        PeerQuery::OpenClawLogs { cursor, reply } => {
            let result = match shared.admission().admit_request() {
                Ok(()) => shared.open_claw().logs(cursor).await,
                Err(_) => Err(()),
            };
            let _ = reply.send(result);
        }
        PeerQuery::MatchaDiagnosticLogs {
            cancellation,
            reply,
        } => {
            let result = match shared.admission().admit_request() {
                Ok(()) => Ok(shared.matcha_agent().diagnostic_logs(&cancellation).await),
                Err(_) => Err(()),
            };
            let _ = reply.send(result);
        }
        PeerQuery::OpenClawGatewayHealth { probe, reply } => {
            let result = shared
                .admission()
                .admit_request()
                .map(|()| shared.open_claw().gateway_health_observation(probe));
            let _ = reply.send(result);
        }
        PeerQuery::OpenClawGatewayStatus {
            include_channel_summary,
            reply,
        } => {
            let result = shared.admission().admit_request().map(|()| {
                shared
                    .open_claw()
                    .gateway_status_observation(include_channel_summary)
            });
            let _ = reply.send(result);
        }
        PeerQuery::OpenClawControlUiUrl { reply } => {
            let _ = reply.send(shared.open_claw().control_ui_url());
        }
        PeerQuery::OpenClawGatewaySnapshot { reply } => {
            let result = shared
                .admission()
                .admit_request()
                .map(|()| shared.open_claw().gateway_snapshot_observation());
            let _ = reply.send(result);
        }
        PeerQuery::OpenClawControlSnapshot { reply } => {
            let result = shared
                .admission()
                .admit_request()
                .map(|()| shared.open_claw().control_snapshot_observation());
            let _ = reply.send(result);
        }
        PeerQuery::RuntimeLogs {
            endpoint,
            cursor,
            reply,
        } => {
            let _ = reply.send(
                runtime_logs(
                    shared.admission(),
                    shared.runtime_directory(),
                    endpoint,
                    cursor,
                )
                .await,
            );
        }
        PeerQuery::RuntimeControlReadiness { endpoint, reply } => {
            let _ = reply.send(
                runtime_control_readiness(shared.admission(), shared.runtime_directory(), endpoint)
                    .await,
            );
        }
        PeerQuery::RuntimeGatewayHealth {
            endpoint,
            probe,
            reply,
        } => {
            let _ = reply.send(
                runtime_gateway_health(
                    shared.admission(),
                    shared.runtime_directory(),
                    endpoint,
                    probe,
                )
                .await,
            );
        }
        PeerQuery::RuntimeGatewayStatus {
            endpoint,
            include_channel_summary,
            reply,
        } => {
            let _ = reply.send(
                runtime_gateway_status(
                    shared.admission(),
                    shared.runtime_directory(),
                    endpoint,
                    include_channel_summary,
                )
                .await,
            );
        }
        PeerQuery::RuntimeControlUiUrl { endpoint, reply } => {
            let _ = reply.send(
                runtime_control_ui_url(shared.admission(), shared.runtime_directory(), endpoint)
                    .await,
            );
        }
        PeerQuery::OpenClawBrowserRequest {
            request,
            call,
            reply,
        } => {
            if !run_call(
                call.as_ref(),
                openclaw::gateway::loopback::GatewayOperation::BrowserRequest,
            )
            .await
            {
                let _ = reply.send(Ok(openclaw::port::OpenClawGatewayRequestOutcome::Unavailable));
                return;
            }
            let result = match shared.admission().admit_request() {
                Ok(()) => Ok(shared.open_claw().browser_request(request).await),
                Err(error) => Err(error),
            };
            finish_gateway_call(
                call,
                openclaw::gateway::loopback::GatewayOperation::BrowserRequest,
                &result,
            )
            .await;
            let _ = reply.send(result);
        }
        PeerQuery::OpenClawMcpAppRequest {
            request,
            call,
            reply,
        } => {
            if !run_call(
                call.as_ref(),
                openclaw::gateway::loopback::GatewayOperation::McpAppRequest,
            )
            .await
            {
                let _ = reply.send(Ok(openclaw::port::OpenClawGatewayRequestOutcome::Unavailable));
                return;
            }
            let result = match shared.admission().admit_request() {
                Ok(()) => Ok(shared.open_claw().mcp_app_request(request).await),
                Err(error) => Err(error),
            };
            finish_gateway_call(
                call,
                openclaw::gateway::loopback::GatewayOperation::McpAppRequest,
                &result,
            )
            .await;
            let _ = reply.send(result);
        }
        PeerQuery::OpenClawCanvasRequest {
            request,
            call,
            reply,
        } => {
            if !run_call(
                call.as_ref(),
                openclaw::gateway::loopback::GatewayOperation::CanvasRequest,
            )
            .await
            {
                let _ = reply.send(Ok(openclaw::port::OpenClawGatewayRequestOutcome::Unavailable));
                return;
            }
            let result = match shared.admission().admit_request() {
                Ok(()) => Ok(shared.open_claw().canvas_request(request).await),
                Err(error) => Err(error),
            };
            finish_gateway_call(
                call,
                openclaw::gateway::loopback::GatewayOperation::CanvasRequest,
                &result,
            )
            .await;
            let _ = reply.send(result);
        }
        PeerQuery::OpenClawProgressCardRequest { request, reply } => {
            let result = match shared.admission().admit_request() {
                Ok(()) => Ok(shared.open_claw().progress_card_request(request).await),
                Err(error) => Err(error),
            };
            let _ = reply.send(result);
        }
        PeerQuery::OpenClawQuestionList { request, reply } => {
            let result = match shared.admission().admit_request() {
                Ok(()) => Ok(shared.open_claw().question_list(request).await),
                Err(error) => Err(error),
            };
            let _ = reply.send(result);
        }
        PeerQuery::OpenClawQuestionResolve {
            request,
            call,
            reply,
        } => {
            if !run_call(
                call.as_ref(),
                openclaw::gateway::loopback::GatewayOperation::QuestionResolve,
            )
            .await
            {
                let _ = reply.send(Ok(openclaw::port::OpenClawGatewayRequestOutcome::Unavailable));
                return;
            }
            let result = match shared.admission().admit_request() {
                Ok(()) => Ok(shared.open_claw().question_resolve(request).await),
                Err(error) => Err(error),
            };
            finish_gateway_call(
                call,
                openclaw::gateway::loopback::GatewayOperation::QuestionResolve,
                &result,
            )
            .await;
            let _ = reply.send(result);
        }
        PeerQuery::OpenClawVideoTaskRefresh { request, call, reply } => {
            if !run_call(
                call.as_ref(),
                openclaw::gateway::loopback::GatewayOperation::VideoTaskRefresh,
            ).await {
                let _ = reply.send(Ok(openclaw::port::OpenClawGatewayRequestOutcome::Unavailable));
                return;
            }
            let result = match shared.admission().admit_request() {
                Ok(()) => Ok(shared.open_claw().video_task_refresh(request).await),
                Err(error) => Err(error),
            };
            finish_gateway_call(
                call,
                openclaw::gateway::loopback::GatewayOperation::VideoTaskRefresh,
                &result,
            ).await;
            let _ = reply.send(result);
        }
    }
}

async fn reject_missing_lifecycle(shared: &PeerShared, command: PeerCommand) {
    match command {
        PeerCommand::AutostartMatcha | PeerCommand::MatchaReady { .. } => {
            shared.record_matcha_start(Err(DriverStartFailure::Unsupported)).await;
        }
        PeerCommand::AutostartOpenClaw { reply, .. } => {
            shared.record_open_claw_start(Err(DriverStartFailure::Unsupported));
            shared.notify_open_claw_runtime();
            let _ = reply.send(Err(AutostartOpenClawError::RuntimeStart));
        }
        PeerCommand::StartRuntime { endpoint, call, .. } => {
            finish_lifecycle_call(
                Some(call),
                &endpoint,
                runtime_directory::control_loopback::RuntimeControlOperation::LifecycleStart,
                &Err(runtime_directory::RuntimeControlLifecycleError::Unsupported),
            )
            .await;
            if endpoint
                == crate::composition::runtime_ports::RuntimeDriverIdentity::open_claw().endpoint()
            {
                shared.record_open_claw_start(Err(DriverStartFailure::Unsupported));
                shared.notify_open_claw_runtime();
            }
        }
        PeerCommand::StopRuntime {
            endpoint,
            call,
            reply,
            ..
        } => {
            finish_lifecycle_call(
                call,
                &endpoint,
                runtime_directory::control_loopback::RuntimeControlOperation::LifecycleStop,
                &Err(runtime_directory::RuntimeControlLifecycleError::Unsupported),
            )
            .await;
            if endpoint
                == crate::composition::runtime_ports::RuntimeDriverIdentity::open_claw().endpoint()
            {
                shared.notify_open_claw_runtime();
            }
            if let Some(reply) = reply {
                let _ = reply.send(Err(RuntimeStopCommandError::RuntimeStop(
                    crate::RuntimeLifecycleFailure::Rejected,
                )));
            }
        }
        PeerCommand::RestartOpenClawAfterPluginChange { reply, .. } => {
            shared.notify_open_claw_runtime();
            let _ = reply.send(Err(RuntimeRestartCommandError::RuntimeRestart(
                crate::RuntimeLifecycleFailure::Rejected,
            )));
        }
        PeerCommand::RepairRuntime { endpoint, call, .. } => {
            finish_lifecycle_call(
                Some(call),
                &endpoint,
                runtime_directory::control_loopback::RuntimeControlOperation::LifecycleRepair,
                &Err(runtime_directory::RuntimeControlLifecycleError::Unsupported),
            ).await;
        }
        PeerCommand::RestartRuntime { endpoint, call, .. } => {
            finish_lifecycle_call(
                Some(call),
                &endpoint,
                runtime_directory::control_loopback::RuntimeControlOperation::LifecycleRestart,
                &Err(runtime_directory::RuntimeControlLifecycleError::Unsupported),
            )
            .await;
            if endpoint
                == crate::composition::runtime_ports::RuntimeDriverIdentity::open_claw().endpoint()
            {
                shared.notify_open_claw_runtime();
            }
        }
    }
}

async fn runtime_logs(
    admission: &HostAdmission,
    directory: &RuntimeDriverDirectory,
    endpoint: PeerKey,
    cursor: Option<u64>,
) -> Result<
    crate::composition::runtime_ports::RuntimeLogSnapshot,
    crate::composition::runtime_ports::RuntimeControlFailure,
> {
    let driver = runtime_control_driver(admission, directory, &endpoint)?;
    match driver.runtime_control_ops() {
        Some(ops) => ops.logs(cursor).await,
        None => Err(crate::composition::runtime_ports::RuntimeControlFailure::Unsupported),
    }
}

async fn runtime_control_readiness(
    admission: &HostAdmission,
    directory: &RuntimeDriverDirectory,
    endpoint: PeerKey,
) -> Result<
    crate::composition::runtime_ports::RuntimeControlReadiness,
    crate::composition::runtime_ports::RuntimeControlFailure,
> {
    let driver = runtime_control_driver(admission, directory, &endpoint)?;
    match driver.runtime_control_ops() {
        Some(ops) => ops.control_readiness().await,
        None => Err(crate::composition::runtime_ports::RuntimeControlFailure::Unsupported),
    }
}

async fn runtime_gateway_health(
    admission: &HostAdmission,
    directory: &RuntimeDriverDirectory,
    endpoint: PeerKey,
    probe: bool,
) -> Result<
    crate::composition::runtime_ports::RuntimeGatewayHealth,
    crate::composition::runtime_ports::RuntimeControlFailure,
> {
    let driver = runtime_control_driver(admission, directory, &endpoint)?;
    match driver.runtime_control_ops() {
        Some(ops) => ops.gateway_health(probe).await,
        None => Err(crate::composition::runtime_ports::RuntimeControlFailure::Unsupported),
    }
}

async fn runtime_gateway_status(
    admission: &HostAdmission,
    directory: &RuntimeDriverDirectory,
    endpoint: PeerKey,
    include_channel_summary: bool,
) -> Result<
    crate::composition::runtime_ports::RuntimeGatewayStatus,
    crate::composition::runtime_ports::RuntimeControlFailure,
> {
    let driver = runtime_control_driver(admission, directory, &endpoint)?;
    match driver.runtime_control_ops() {
        Some(ops) => ops.gateway_status(include_channel_summary).await,
        None => Err(crate::composition::runtime_ports::RuntimeControlFailure::Unsupported),
    }
}

async fn runtime_control_ui_url(
    admission: &HostAdmission,
    directory: &RuntimeDriverDirectory,
    endpoint: PeerKey,
) -> Result<String, crate::composition::runtime_ports::RuntimeControlFailure> {
    let driver = runtime_control_driver(admission, directory, &endpoint)?;
    match driver.runtime_control_ops() {
        Some(ops) => ops.control_ui_url().await,
        None => Err(crate::composition::runtime_ports::RuntimeControlFailure::Unsupported),
    }
}

fn runtime_control_driver(
    admission: &HostAdmission,
    directory: &RuntimeDriverDirectory,
    endpoint: &PeerKey,
) -> Result<
    std::sync::Arc<dyn crate::composition::runtime_ports::RuntimeDriver>,
    crate::composition::runtime_ports::RuntimeControlFailure,
> {
    admission
        .admit_request()
        .map_err(|_| crate::composition::runtime_ports::RuntimeControlFailure::Unavailable)?;
    directory
        .lookup(endpoint)
        .ok_or(crate::composition::runtime_ports::RuntimeControlFailure::Unsupported)
}

async fn run_lifecycle_call(call: &RuntimeLifecycleCall, endpoint: &PeerKey) -> bool {
    let admission = async {
        call.accepted().await?;
        call.context.running().await
    }
    .await;
    if let Err(error) = admission {
        eprintln!(
            "[runtime-control] call_id={} admission audit failed; lifecycle effect withheld: {error}",
            call.context.id().as_str()
        );
        let mut detail = runtime_directory::call::RuntimeControlCallDetail::new(endpoint);
        detail.result = Some(runtime_directory::call::RuntimeControlCallResult::Unknown);
        detail.error = Some(runtime_directory::RuntimeControlLifecycleError::CommandFailed);
        runtime_directory::call::finish_runtime_control_call(
            Some(call.context.clone()),
            platform::call::CallStatus::Unknown,
            &detail,
        )
        .await;
        return false;
    }
    true
}

async fn run_call(
    call: Option<&openclaw::gateway::loopback::GatewayCallContext>,
    operation: openclaw::gateway::loopback::GatewayOperation,
) -> bool {
    let Some(call) = call else {
        return true;
    };
    let admission = async {
        call.accepted().await?;
        call.running().await
    }
    .await;
    if admission.is_err() {
        record_call_error(admission);
        record_call_error(
            openclaw::gateway::loopback::finish_gateway_call_status(
                call,
                operation,
                platform::call::CallStatus::Unknown,
            )
            .await,
        );
        return false;
    }
    true
}

fn record_call_error(result: Result<(), platform::call::CallLogError>) {
    if let Err(error) = result {
        eprintln!("[peer] call transition could not be recorded: {error}");
    }
}

async fn finish_lifecycle_call(
    call: Option<RuntimeLifecycleCall>,
    endpoint: &PeerKey,
    operation: runtime_directory::control_loopback::RuntimeControlOperation,
    result: &Result<
        runtime_directory::RuntimeControlLifecycleStatus,
        runtime_directory::RuntimeControlLifecycleError,
    >,
) {
    if let Some(call) = &call {
        if !run_lifecycle_call(call, endpoint).await {
            return;
        }
    }
    let (status, detail) = runtime_directory::call::RuntimeControlCallDetail::lifecycle_result(
        endpoint, operation, result,
    );
    runtime_directory::call::finish_runtime_control_call(
        call.map(|call| call.context),
        status,
        &detail,
    )
    .await;
}

async fn finish_gateway_call(
    call: Option<openclaw::gateway::loopback::GatewayCallContext>,
    operation: openclaw::gateway::loopback::GatewayOperation,
    result: &Result<openclaw::port::OpenClawGatewayRequestOutcome, crate::RequestAdmissionClosed>,
) {
    if let Some(call) = call {
        let recorded = match result {
            Ok(outcome) => {
                openclaw::gateway::loopback::finish_gateway_call(&call, operation, outcome).await
            }
            Err(_) => {
                openclaw::gateway::loopback::finish_gateway_call_status(
                    &call,
                    operation,
                    platform::call::CallStatus::Rejected,
                )
                .await
            }
        };
        record_call_error(recorded);
    }
}

fn lifecycle_success_status(
    endpoint: &PeerKey,
    state: &crate::RuntimeState,
    operation: runtime_directory::control_loopback::RuntimeControlOperation,
) -> platform::call::CallStatus {
    runtime_directory::call::RuntimeControlCallDetail::lifecycle_result(
        endpoint,
        operation,
        &Ok(super::status::runtime_control_status(state)),
    )
    .0
}

fn start_failure_status(error: crate::RuntimeStartFailure) -> platform::call::CallStatus {
    use crate::RuntimeStartFailure;
    use platform::call::CallStatus;
    match error {
        RuntimeStartFailure::Busy
        | RuntimeStartFailure::Rejected
        | RuntimeStartFailure::ShuttingDown => CallStatus::Rejected,
        RuntimeStartFailure::CompletionFailed | RuntimeStartFailure::Cancelled => {
            CallStatus::Failed
        }
        RuntimeStartFailure::SupervisorStopped => CallStatus::Unknown,
    }
}

fn lifecycle_failure_status(error: crate::RuntimeLifecycleFailure) -> platform::call::CallStatus {
    use crate::RuntimeLifecycleFailure;
    use platform::call::CallStatus;
    match error {
        RuntimeLifecycleFailure::Busy
        | RuntimeLifecycleFailure::Rejected
        | RuntimeLifecycleFailure::ShuttingDown => CallStatus::Rejected,
        RuntimeLifecycleFailure::CompletionFailed | RuntimeLifecycleFailure::Cancelled => {
            CallStatus::Failed
        }
        RuntimeLifecycleFailure::SupervisorStopped | RuntimeLifecycleFailure::AlreadySatisfied => {
            CallStatus::Unknown
        }
    }
}

async fn finish_manual_lifecycle_call(
    call: Option<RuntimeLifecycleCall>,
    endpoint: &PeerKey,
    status: platform::call::CallStatus,
    state: &crate::RuntimeState,
    error: Option<runtime_directory::RuntimeControlLifecycleError>,
) {
    let mut detail = runtime_directory::call::RuntimeControlCallDetail::new(endpoint);
    let observation = super::status::runtime_control_status(state);
    detail.lifecycle = Some(observation.lifecycle);
    detail.failure = observation.failure;
    detail.startup_diagnostic = observation.startup_diagnostic;
    detail.error = error;
    detail.result = Some(match status {
        platform::call::CallStatus::Succeeded => {
            runtime_directory::call::RuntimeControlCallResult::Succeeded
        }
        platform::call::CallStatus::Rejected => {
            runtime_directory::call::RuntimeControlCallResult::Unavailable
        }
        platform::call::CallStatus::Failed => {
            runtime_directory::call::RuntimeControlCallResult::Failed
        }
        _ => runtime_directory::call::RuntimeControlCallResult::Unknown,
    });
    runtime_directory::call::finish_runtime_control_call(
        call.map(|call| call.context),
        status,
        &detail,
    )
    .await;
}

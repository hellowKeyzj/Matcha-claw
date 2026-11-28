use std::{collections::HashMap, future::Future, pin::Pin, sync::Arc, time::{SystemTime, UNIX_EPOCH}};

use organization::{ActivityExecutionOutcome, ActivityExecutionRequest, RoleSessionIdentityResolver};
use platform::endpoint::runtime_address::RuntimeEndpoint;
use platform::trace::{identifier_hash, runtime_trace, session_trace, with_session_trace};
use serde_json::json;
use sessions_module::{
    SessionHandle, SessionRunTerminalSnapshot, SessionTerminalHook,
    command::SessionEnsureOutcome,
    send::{SessionDeliveryContext, SessionSendCommand, SessionSendOutcome},
    send_hook::{
        SessionSendHook, SessionSendHookFuture, SessionSendHookPrepared, SessionSendHookState,
    },
    state::{RunPhase, SessionEndpoint, SessionIdentity, SessionProvider, SessionSourceBinding},
};
use tokio_util::sync::CancellationToken;

use crate::{
    composition::runtime_ports::RuntimeDriverDirectory,
    composition::{HostAdmission, RequestAdmission},
};

pub(crate) struct OrganizationSessionOwnership {
    organization: organization::OrganizationHandle,
    runtime_directory: Arc<RuntimeDriverDirectory>,
}

impl OrganizationSessionOwnership {
    pub(crate) fn new(
        organization: organization::OrganizationHandle,
        runtime_directory: Arc<RuntimeDriverDirectory>,
    ) -> Self {
        Self {
            organization,
            runtime_directory,
        }
    }
}

impl sessions_module::ports::SessionOwnershipReader for OrganizationSessionOwnership {
    fn lookup<'a>(
        &'a self,
        queries: Vec<sessions_module::ports::SessionOwnershipQuery>,
    ) -> sessions_module::ports::SessionFuture<
        'a,
        Option<HashMap<platform::endpoint::runtime_address::SessionIdentity, SessionSourceBinding>>,
    > {
        Box::pin(async move {
            let receipts = self
                .organization
                .session_ownership(
                    queries
                        .into_iter()
                        .map(|query| (query.identity, query.endpoint_session_id))
                        .collect(),
                    self.runtime_directory.clone(),
                )
                .await
                .ok()?
                .ok()??;
            Some(
                receipts
                    .into_iter()
                    .map(|(identity, receipt)| {
                        (identity, SessionSourceBinding::team_from_receipt(&receipt))
                    })
                    .collect(),
            )
        })
    }
}

pub(crate) struct OrganizationSessionTerminal {
    inner: organization::OrganizationSessionTerminal<SessionSourceBinding>,
}

impl OrganizationSessionTerminal {
    pub(crate) fn start(
        organization: organization::OrganizationHandle,
        resolver: Arc<dyn RoleSessionIdentityResolver>,
        observation: foundation::execution::ObservationSink,
    ) -> Self {
        Self {
            inner: organization::OrganizationSessionTerminal::start(organization, resolver, observation),
        }
    }

    pub(crate) fn weak_hook(self: &Arc<Self>) -> Arc<dyn SessionTerminalHook> {
        Arc::new(WeakTerminalHook(Arc::downgrade(self)))
    }

    pub(crate) fn bind_repair_session(
        &self,
        session: Arc<dyn organization::TeamMessageRepairSessionPort<SessionSourceBinding>>,
    ) {
        self.inner.bind_repair_session(session);
    }

    pub(crate) async fn close_and_join_checked(
        &self,
    ) -> Result<(), organization::OrganizationTerminalCloseError> {
        self.inner.close_and_join_checked().await
    }
}

struct WeakTerminalHook(std::sync::Weak<OrganizationSessionTerminal>);

impl SessionTerminalHook for WeakTerminalHook {
    fn run_terminal_async<'a>(
        &'a self,
        snapshot: SessionRunTerminalSnapshot,
        cancellation: CancellationToken,
    ) -> Pin<Box<dyn Future<Output = Result<(), SessionRunTerminalSnapshot>> + Send + 'a>> {
        Box::pin(async move {
            let Some(terminal) = self.0.upgrade() else {
                return Err(snapshot);
            };
            let identity = snapshot.identity.clone();
            let phase = snapshot.phase;
            terminal.inner
                .run_terminal_async(organization_terminal_snapshot(snapshot), cancellation)
                .await
                .map_err(|snapshot| SessionRunTerminalSnapshot {
                    identity,
                    source_binding: snapshot.source_binding,
                    native_run_id: snapshot.native_run_id,
                    delivery_context: snapshot.delivery_context.map(|(delivery_id, endpoint_session_id)| {
                        SessionDeliveryContext { delivery_id, endpoint_session_id }
                    }),
                    execution_context: snapshot.execution_context,
                    native_request_id: snapshot.native_request_id,
                    native_message_id: snapshot.native_message_id,
                    measurement: snapshot.measurement,
                    phase,
                    assistant_texts: snapshot.assistant_texts,
                })
        })
    }
}

fn organization_terminal_snapshot(
    snapshot: SessionRunTerminalSnapshot,
) -> organization::OrganizationRunTerminalSnapshot<SessionSourceBinding> {
    runtime_trace("runtime.team_run.terminal.bridge", || json!({
        "nativeRunHash": identifier_hash(&snapshot.native_run_id),
        "deliveryHash": snapshot.delivery_context.as_ref().map(|context| identifier_hash(context.delivery_id.as_str())),
        "phase": format!("{:?}", snapshot.phase),
        "candidateCount": snapshot.assistant_texts.as_ref().ok().map(Vec::len),
        "hasDeliveryContext": snapshot.delivery_context.is_some(),
    }));
    organization::OrganizationRunTerminalSnapshot {
        identity: platform::endpoint::runtime_address::SessionIdentity::try_new(
            platform::endpoint::runtime_address::RuntimeEndpoint::try_new(
                snapshot.identity.provider().as_str(),
                snapshot.identity.endpoint.runtime_instance_id,
            )
            .expect("validated session endpoint"),
            snapshot.identity.agent_id,
            snapshot.identity.session_key,
        )
        .expect("validated session identity"),
        source_binding: snapshot.source_binding,
        native_run_id: snapshot.native_run_id,
        delivery_context: snapshot
            .delivery_context
            .map(|context| (context.delivery_id, context.endpoint_session_id)),
        execution_context: snapshot.execution_context,
        native_request_id: snapshot.native_request_id,
        native_message_id: snapshot.native_message_id,
        measurement: snapshot.measurement,
        phase: run_phase(snapshot.phase),
        assistant_texts: snapshot.assistant_texts,
    }
}

pub(crate) struct SessionRepairPort {
    session: SessionHandle,
    preparation: StartGateSessionSendHook,
}

impl SessionRepairPort {
    fn new(session: SessionHandle, preparation: StartGateSessionSendHook) -> Self {
        Self { session, preparation }
    }
}

impl organization::TeamMessageRepairSessionPort<SessionSourceBinding> for SessionRepairPort {
    fn send_repair<'a>(
        &'a self,
        request: organization::TeamMessageRepairSessionRequest<SessionSourceBinding>,
    ) -> Pin<Box<dyn Future<Output = organization::TeamMessageRepairSessionOutcome> + Send + 'a>>
    {
        self.send_repair_cancellable(request, CancellationToken::new())
    }

    fn send_repair_cancellable<'a>(
        &'a self,
        request: organization::TeamMessageRepairSessionRequest<SessionSourceBinding>,
        cancellation: CancellationToken,
    ) -> Pin<Box<dyn Future<Output = organization::TeamMessageRepairSessionOutcome> + Send + 'a>>
    {
        Box::pin(async move {
            let started = platform::trace::enabled().then(std::time::Instant::now);
            let native_run_hash = platform::trace::enabled().then(|| identifier_hash(&request.requested_run_id));
            runtime_trace("runtime.team_run.repair.send.begin", || json!({
                "nativeRunHash": native_run_hash,
            }));
            let Some(command) = repair_send_command(request) else {
                runtime_trace("runtime.team_run.repair.send.result", || json!({
                    "nativeRunHash": native_run_hash, "outcome": "rejected",
                    "error": "invalid_repair_command", "elapsedMs": started.map(|start| start.elapsed().as_millis()),
                }));
                return organization::TeamMessageRepairSessionOutcome::Rejected;
            };
            let command = match self.preparation.prepare_workspace(command).await {
                Ok(command) => command,
                Err(()) => return organization::TeamMessageRepairSessionOutcome::NotDelivered,
            };
            let result = self.session.send_session_cancellable(command, cancellation).await;
            runtime_trace("runtime.team_run.repair.send.result", || json!({
                "nativeRunHash": native_run_hash,
                "actualNativeRunHash": match &result {
                    Ok(SessionSendOutcome::Queued { run_id } | SessionSendOutcome::Succeeded { run_id, .. }) => Some(identifier_hash(run_id)),
                    _ => None,
                },
                "outcome": match &result {
                    Ok(SessionSendOutcome::Queued { .. }) => "queued",
                    Ok(SessionSendOutcome::Succeeded { .. }) => "succeeded",
                    Ok(SessionSendOutcome::Rejected) => "rejected",
                    Ok(SessionSendOutcome::Unsupported) => "unsupported",
                    Ok(SessionSendOutcome::Unavailable) => "unavailable",
                    Ok(SessionSendOutcome::Unknown) => "unknown",
                    Err(_) => "admission_or_reply_closed",
                },
                "elapsedMs": started.map(|start| start.elapsed().as_millis()),
            }));
            match result {
                Ok(SessionSendOutcome::Queued { run_id })
                | Ok(SessionSendOutcome::Succeeded { run_id, .. }) => {
                    organization::TeamMessageRepairSessionOutcome::Queued {
                        native_run_id: run_id,
                    }
                }
                Ok(SessionSendOutcome::Rejected) | Ok(SessionSendOutcome::Unsupported) => {
                    organization::TeamMessageRepairSessionOutcome::Rejected
                }
                Ok(SessionSendOutcome::Unavailable) => {
                    organization::TeamMessageRepairSessionOutcome::NotDelivered
                }
                Ok(SessionSendOutcome::Unknown) | Err(_) => {
                    organization::TeamMessageRepairSessionOutcome::Unknown
                }
            }
        })
    }
}

pub(crate) fn repair_port(
    session: SessionHandle,
    organization: organization::OrganizationHandle,
    resolver: Arc<dyn RoleSessionIdentityResolver>,
) -> Arc<SessionRepairPort> {
    Arc::new(SessionRepairPort::new(session, StartGateSessionSendHook::new(organization, resolver)))
}

#[derive(Clone)]
pub(crate) struct StartGateSessionSendHook {
    inner: organization::StartGateSendHook,
    organization: organization::OrganizationHandle,
    resolver: Arc<dyn RoleSessionIdentityResolver>,
}

impl StartGateSessionSendHook {
    pub(crate) fn new(
        organization: organization::OrganizationHandle,
        resolver: Arc<dyn RoleSessionIdentityResolver>,
    ) -> Self {
        Self {
            inner: organization::StartGateSendHook::new(organization.clone(), resolver.clone()),
            organization,
            resolver,
        }
    }

    async fn prepare_node_continuation(
        &self,
        command: &mut SessionSendCommand,
        run_id: organization::GraphRunId,
        lookup: organization::StartGateRuntimeBindingLookup,
        request_id: String,
        now_millis: u64,
    ) -> Result<Option<NodeContinuationSendState>, ()> {
        let Some(prepared) = self.organization.prepare_node_continuation(
            run_id.clone(), lookup, self.resolver.clone(), request_id, command.message.clone(), now_millis,
        ).await.map_err(|_| ())?.map_err(|_| ())? else {
            return Ok(None);
        };
        let delivery = prepared.request.delivery_request();
        let binding = prepared.request.binding();
        let state = NodeContinuationSendState {
            organization: self.organization.clone(),
            run_id,
            claim: prepared.claim,
            endpoint_session_id: binding.endpoint_session_id().clone(),
        };
        command.message = delivery.message.clone();
        command.run_id = None;
        command.idempotency_key = Some(delivery.idempotency_key.clone());
        command.endpoint_session_id = Some(binding.endpoint_session_id().as_str().to_owned());
        command.source_binding = SessionSourceBinding::team_from_receipt(binding);
        command.delivery_context = Some(SessionDeliveryContext {
            delivery_id: delivery.delivery_id.clone(),
            endpoint_session_id: binding.endpoint_session_id().clone(),
        });
        command.team_tool_binding = Some(organization::TeamToolBinding::from_session(
            binding,
            delivery.idempotency_key.clone(),
            organization::TeamToolScope::Node {
                node_id: delivery.node_id.clone(),
                node_execution_id: delivery.node_execution_id.clone(),
                delivery_id: delivery.delivery_id.as_str().to_owned(),
            },
        ));
        command.execution_context = prepared.request.execution_context().cloned();
        command.expected_workspace = prepared.workspace.map(|workspace| workspace.root().to_owned());
        Ok(Some(state))
    }

    async fn prepare_workspace(&self, command: SessionSendCommand) -> Result<SessionSendCommand, ()> {
        let request = organization::StartGateSendRequest::new(
            team_session_lookup(&command)?,
            command.endpoint_session_id.clone(),
            true,
            command.request_run_identity().ok_or(())?.to_owned(),
        );
        let Some(prepared) = self.inner.prepare(request).await? else {
            return Ok(command);
        };
        Ok(match prepared.workspace() {
            Some(workspace) => command.with_expected_workspace(workspace.root().to_owned()),
            None => command,
        })
    }
}

impl SessionSendHook for StartGateSessionSendHook {
    fn before_send<'a>(
        &'a self,
        command: SessionSendCommand,
        now_millis: u64,
    ) -> SessionSendHookFuture<'a> {
        Box::pin(with_session_trace(command.trace_id().map(str::to_owned), async move {
            let request_id = match command.request_run_identity() {
                Some(value) => value.to_owned(),
                None => {
                    let mut entropy = [0_u8; 16];
                    getrandom::fill(&mut entropy).map_err(|_| ())?;
                    let suffix: String = entropy.iter().map(|byte| format!("{byte:02x}")).collect();
                    format!("team-input-{suffix}")
                }
            };
            let lookup = team_session_lookup(&command)?;
            let request = organization::StartGateSendRequest::new(
                lookup.clone(),
                command.endpoint_session_id.clone(),
                command.delivery_context.is_some(),
                request_id.clone(),
            );
            let Some(prepared) = self.inner.prepare(request).await? else {
                return Ok(SessionSendHookPrepared::unchanged(command));
            };
            let mut command = command;
            if command.intent.is_none() && command.delivery_context.is_none() {
                if let Some(state) = self.prepare_node_continuation(
                    &mut command, prepared.run_id().clone(), lookup, request_id.clone(), now_millis,
                ).await? {
                    return Ok(SessionSendHookPrepared::with_state(command, Box::new(state)));
                }
            }
            if command.intent.is_none() {
                if command.request_run_identity().is_none() {
                    command.idempotency_key = Some(request_id);
                }
                if command.team_tool_binding.is_none() {
                    command = command.with_team_tool_binding(prepared.tool_binding().clone());
                }
            }
            if let Some(workspace) = prepared.workspace() {
                command = command.with_expected_workspace(workspace.root().to_owned());
            }
            if let Some(receipt) = prepared.system_provenance_receipt() {
                command = command.with_system_provenance_receipt(receipt.to_owned()).map_err(|_| {
                    session_trace("runtime.start-gate.injected", || json!({
                        "outcome": "error", "reason": "invalid_provenance_receipt",
                    }));
                })?;
                session_trace("runtime.start-gate.injected", || json!({ "outcome": "injected" }));
            }
            Ok(SessionSendHookPrepared::unchanged(command))
        }))
    }
}

struct NodeContinuationSendState {
    organization: organization::OrganizationHandle,
    run_id: organization::GraphRunId,
    claim: organization::ActivityClaim,
    endpoint_session_id: organization::EndpointSessionId,
}

impl SessionSendHookState for NodeContinuationSendState {
    fn after_send<'a>(
        self: Box<Self>,
        outcome: &'a SessionSendOutcome,
    ) -> Pin<Box<dyn Future<Output = Result<(), ()>> + Send + 'a>> {
        Box::pin(async move {
            let outcome = activity_send_outcome(&self.endpoint_session_id, outcome);
            let observed_at = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default()
                .as_millis().try_into().unwrap_or(u64::MAX);
            self.organization.finish_node_continuation(
                self.run_id.clone(), self.claim.clone(), outcome, observed_at,
            ).await.map_err(|_| ())
        })
    }

}

fn activity_send_outcome(
    endpoint_session_id: &organization::EndpointSessionId,
    outcome: &SessionSendOutcome,
) -> ActivityExecutionOutcome {
    match outcome {
        SessionSendOutcome::Queued { run_id } | SessionSendOutcome::Succeeded { run_id, .. } => {
            ActivityExecutionOutcome::accepted(endpoint_session_id.clone(), run_id.clone())
        }
        SessionSendOutcome::Rejected | SessionSendOutcome::Unsupported => {
            ActivityExecutionOutcome::Rejected { rejection: organization::DeliveryRejection::Permanent }
        }
        SessionSendOutcome::Unavailable => {
            ActivityExecutionOutcome::Rejected { rejection: organization::DeliveryRejection::Retryable }
        }
        SessionSendOutcome::Unknown => ActivityExecutionOutcome::Unknown,
    }
}

fn team_session_lookup(
    command: &SessionSendCommand,
) -> Result<organization::StartGateRuntimeBindingLookup, ()> {
    let endpoint = organization::RuntimeEndpointReference::try_new(
        runtime_directory::endpoint_reference(&session_runtime_endpoint(&command.identity)?),
    ).map_err(|_| ())?;
    Ok(organization::StartGateRuntimeBindingLookup {
        endpoint,
        agent: organization::ManagedAgentReference::try_new(command.identity.agent_id.clone()).map_err(|_| ())?,
        session_key: command.identity.session_key.clone(),
    })
}

#[derive(Clone)]
pub(in crate::composition::host) struct TeamSessionExecutor {
    admission: Arc<HostAdmission>,
    session: sessions_module::SessionHandle,
    runtime_directory: Arc<RuntimeDriverDirectory>,
    preparation: StartGateSessionSendHook,
}

impl TeamSessionExecutor {
    pub(in crate::composition::host) fn new(
        admission: Arc<HostAdmission>,
        session: sessions_module::SessionHandle,
        runtime_directory: Arc<RuntimeDriverDirectory>,
        organization: organization::OrganizationHandle,
    ) -> Self {
        Self {
            admission,
            session,
            preparation: StartGateSessionSendHook::new(organization, runtime_directory.clone()),
            runtime_directory,
        }
    }

    fn activity_session_identity(&self, request: &ActivityExecutionRequest) -> Option<(SessionIdentity, String)> {
        let binding = request.binding();
        let failed = |kind| {
            runtime_trace("runtime.team_run.activity.resolve", || json!({
                "runHash": identifier_hash(&request.delivery_request().run_id),
                "activityHash": identifier_hash(request.delivery_request().delivery_id.as_str()),
                "outcome": "error", "kind": kind,
            }));
            None
        };
        let Some(endpoint) = runtime_directory::endpoint_from_reference(binding.endpoint().as_str()) else {
            return failed("invalid_runtime_reference");
        };
        let Some(driver) = self.runtime_directory.lookup(&endpoint) else {
            return failed("driver_not_found");
        };
        let Some(session_ops) = driver.session_ops() else {
            return failed("session_unsupported");
        };
        let Some(session_key) = session_ops.agent_scoped_session_key(binding.agent().as_str(), binding.endpoint_session_id().as_str()) else {
            return failed("session_key_unresolved");
        };
        let provider = match endpoint.runtime_adapter_id() {
            "openclaw" => SessionProvider::OpenClaw,
            "matcha-agent" => SessionProvider::MatchaAgent,
            _ => return failed("runtime_unsupported"),
        };
        let Ok(session_identity) = SessionIdentity::with_endpoint(
            session_key.clone(),
            SessionEndpoint {
                kind: "native-runtime".to_owned(),
                runtime_adapter_id: provider,
                runtime_instance_id: endpoint.runtime_instance_id().to_owned(),
            },
            binding.agent().as_str().to_owned(),
        ) else {
            return failed("invalid_session_identity");
        };
        Some((session_identity, session_key))
    }
}

impl organization::TeamRunAdmission for HostAdmission {
    fn is_admitted(&self) -> bool {
        self.state().request_admission() == RequestAdmission::Accepting
    }
}

fn repair_send_command(
    request: organization::TeamMessageRepairSessionRequest<SessionSourceBinding>,
) -> Option<SessionSendCommand> {
    let provider = match request.identity.endpoint().runtime_adapter_id() {
        "openclaw" => SessionProvider::OpenClaw,
        "matcha-agent" => SessionProvider::MatchaAgent,
        _ => return None,
    };
    let identity = SessionIdentity::with_endpoint(
        request.identity.session_key(),
        SessionEndpoint {
            kind: "native-runtime".to_owned(),
            runtime_adapter_id: provider,
            runtime_instance_id: request.identity.endpoint().runtime_instance_id().to_owned(),
        },
        request.identity.agent_id().to_owned(),
    )
    .ok()?;
    SessionSendCommand::try_new(
        identity,
        Some(request.endpoint_session_id.as_str().to_owned()),
        request.prompt,
        Some(request.requested_run_id),
        None,
        Some(true),
        Vec::new(),
        None,
    )
    .ok()
    .map(|command| command.with_source_binding(request.source_binding))
}

const fn run_phase(phase: RunPhase) -> organization::OrganizationRunPhase {
    match phase {
        RunPhase::Queued => organization::OrganizationRunPhase::Queued,
        RunPhase::Started | RunPhase::Yielded => organization::OrganizationRunPhase::Started,
        RunPhase::WaitingForApproval => organization::OrganizationRunPhase::WaitingForApproval,
        RunPhase::CancellationRequested => {
            organization::OrganizationRunPhase::CancellationRequested
        }
        RunPhase::Cancelled => organization::OrganizationRunPhase::Cancelled,
        RunPhase::Completed => organization::OrganizationRunPhase::Completed,
        RunPhase::Failed => organization::OrganizationRunPhase::Failed,
        RunPhase::Interrupted => organization::OrganizationRunPhase::Interrupted,
    }
}

fn session_runtime_endpoint(identity: &SessionIdentity) -> Result<RuntimeEndpoint, ()> {
    if identity.endpoint.kind != "native-runtime" {
        return Err(());
    }
    RuntimeEndpoint::try_new(identity.provider().as_str(), identity.endpoint.runtime_instance_id.clone())
        .map_err(|_| ())
}

impl organization::TeamActivityExecutor for TeamSessionExecutor {
    fn inspect_cancellable(
        &self,
        request: ActivityExecutionRequest,
        terminal_run_id: Option<String>,
        cancellation: CancellationToken,
    ) -> runtime_directory::OwnedRuntimeFuture<organization::task_execution::TaskActivityInspection> {
        let executor = self.clone();
        Box::pin(async move {
            use organization::task_execution::{TaskActivityInspection, TaskNativeExecution, TaskNativePhase};
            use sessions_module::execution::{SessionRunReadCommand, SessionRunReadOutcome, SessionRunSelector};
            let Some((identity, _)) = executor.activity_session_identity(&request) else {
                return TaskActivityInspection::Unknown;
            };
            // OpenClaw returns the original Run even when a continuation supplies the terminal.
            let expected_run_id = terminal_run_id.filter(|_| identity.provider() == SessionProvider::MatchaAgent);
            let request_id = request.delivery_request().idempotency_key.clone();
            let endpoint_session_id = request.binding().endpoint_session_id().as_str().to_owned();
            let Ok(command) = SessionRunReadCommand::try_new(
                identity,
                Some(endpoint_session_id.clone()),
                SessionRunSelector::RequestId(request_id),
            ) else {
                return TaskActivityInspection::Unknown;
            };
            let result = tokio::select! {
                _ = cancellation.cancelled() => return TaskActivityInspection::Unknown,
                result = executor.session.read_session_run(command) => result,
            };
            match result {
                Ok(SessionRunReadOutcome::Found(record)) => {
                    if expected_run_id.as_ref().is_some_and(|id| id != &record.run_id) {
                        return TaskActivityInspection::Unknown;
                    }
                    TaskActivityInspection::Found {
                        execution: TaskNativeExecution {
                            endpoint_session_id,
                            native_run_id: record.run_id,
                            native_request_id: record.request_id,
                            native_message_id: Some(record.message_id),
                            measurement: record.measurement,
                        },
                        phase: match record.phase {
                            RunPhase::Queued => TaskNativePhase::Queued,
                            RunPhase::Started | RunPhase::Yielded => TaskNativePhase::Started,
                            RunPhase::WaitingForApproval => TaskNativePhase::WaitingForApproval,
                            RunPhase::CancellationRequested => TaskNativePhase::CancellationRequested,
                            RunPhase::Cancelled => TaskNativePhase::Cancelled,
                            RunPhase::Completed => TaskNativePhase::Completed,
                            RunPhase::Failed => TaskNativePhase::Failed,
                            RunPhase::Interrupted => TaskNativePhase::Interrupted,
                        },
                        assistant_texts: record.assistant_texts,
                    }
                }
                Ok(SessionRunReadOutcome::Unavailable | SessionRunReadOutcome::Unsupported) => {
                    TaskActivityInspection::Unavailable
                }
                Ok(SessionRunReadOutcome::NotFound | SessionRunReadOutcome::Rejected | SessionRunReadOutcome::Unknown)
                | Err(_) => TaskActivityInspection::Unknown,
            }
        })
    }

    fn prepare_cancellable(
        &self,
        request: ActivityExecutionRequest,
        cancellation: CancellationToken,
    ) -> runtime_directory::OwnedRuntimeFuture<Result<(), ActivityExecutionOutcome>> {
        let executor = self.clone();
        Box::pin(async move {
            if cancellation.is_cancelled() || executor.admission.admit_request().is_err() {
                return Err(ActivityExecutionOutcome::Rejected { rejection: organization::DeliveryRejection::Retryable });
            }
            let ready = runtime_directory::endpoint_from_reference(request.binding().endpoint().as_str())
                .and_then(|endpoint| executor.runtime_directory.lookup(&endpoint))
                .is_some_and(|driver| driver.session_ops().is_some()
                    && driver.host_lifecycle_ops().is_some_and(|ops| ops.readiness()));
            if !ready {
                return Err(ActivityExecutionOutcome::Rejected { rejection: organization::DeliveryRejection::Retryable });
            }
            let Some((identity, _)) = executor.activity_session_identity(&request) else {
                return Err(ActivityExecutionOutcome::Unknown);
            };
            runtime_trace("runtime.team_run.activity.ensure", || json!({
                "runHash": identifier_hash(&request.delivery_request().run_id),
                "activityHash": identifier_hash(request.delivery_request().delivery_id.as_str()),
                "outcome": "begin",
            }));
            let endpoint_session_id = (identity.provider() == SessionProvider::MatchaAgent)
                .then(|| request.binding().endpoint_session_id().as_str().to_owned());
            let result = executor.session.ensure_bound_session(identity, endpoint_session_id, SessionSourceBinding::team_from_receipt(request.binding())).await;
            runtime_trace("runtime.team_run.activity.ensure", || json!({
                "runHash": identifier_hash(&request.delivery_request().run_id),
                "activityHash": identifier_hash(request.delivery_request().delivery_id.as_str()),
                "outcome": match &result {
                    Ok(SessionEnsureOutcome::Created(_) | SessionEnsureOutcome::Existing(_)) => "success",
                    Ok(SessionEnsureOutcome::RuntimeNotFound | SessionEnsureOutcome::RuntimeNoSessionSupport) => "error",
                    Ok(SessionEnsureOutcome::Failed) | Err(_) => "unknown",
                },
            }));
            match result {
                Ok(SessionEnsureOutcome::Created(_)) | Ok(SessionEnsureOutcome::Existing(_)) => Ok(()),
                Ok(SessionEnsureOutcome::RuntimeNotFound | SessionEnsureOutcome::RuntimeNoSessionSupport) => Err(ActivityExecutionOutcome::Rejected {
                    rejection: organization::DeliveryRejection::Permanent,
                }),
                Ok(SessionEnsureOutcome::Failed) | Err(_) => Err(ActivityExecutionOutcome::Unknown),
            }
        })
    }

    fn execute(
        &self,
        request: ActivityExecutionRequest,
    ) -> runtime_directory::OwnedRuntimeFuture<ActivityExecutionOutcome> {
        self.execute_cancellable(request, CancellationToken::new())
    }

    fn execute_cancellable(
        &self,
        request: ActivityExecutionRequest,
        cancellation: CancellationToken,
    ) -> runtime_directory::OwnedRuntimeFuture<ActivityExecutionOutcome> {
        let session = self.session.clone();
        let executor = self.clone();
        Box::pin(async move {
            if cancellation.is_cancelled() {
                return ActivityExecutionOutcome::Rejected {
                    rejection: organization::DeliveryRejection::Retryable,
                };
            }
            let trace = |stage: &'static str, outcome: &'static str, kind: &'static str| {
                runtime_trace(stage, || json!({
                    "runHash": identifier_hash(&request.delivery_request().run_id),
                    "activityHash": identifier_hash(request.delivery_request().delivery_id.as_str()),
                    "nodeHash": identifier_hash(&request.delivery_request().node_id),
                    "endpointSessionHash": identifier_hash(request.binding().endpoint_session_id().as_str()),
                    "outcome": outcome,
                    "kind": kind,
                }));
            };
            let delivery = request.delivery_request().clone();
            let binding = request.binding().clone();
            let Some((session_identity, session_key)) = executor.activity_session_identity(&request) else {
                return ActivityExecutionOutcome::Unknown;
            };
            runtime_trace("runtime.team_run.activity.resolve", || json!({
                "runHash": identifier_hash(&delivery.run_id),
                "activityHash": identifier_hash(delivery.delivery_id.as_str()),
                "nodeHash": identifier_hash(&delivery.node_id),
                "sessionHash": identifier_hash(&session_key),
                "endpointSessionHash": identifier_hash(binding.endpoint_session_id().as_str()),
                "outcome": "success",
            }));
            let tool_binding = organization::TeamToolBinding::from_session(
                &binding,
                delivery.idempotency_key.clone(),
                organization::TeamToolScope::Node {
                    node_id: delivery.node_id.clone(),
                    node_execution_id: delivery.node_execution_id.clone(),
                    delivery_id: delivery.delivery_id.as_str().to_owned(),
                },
            );
            let source_binding = SessionSourceBinding::team_from_receipt(&binding);
            let command = match SessionSendCommand::try_new(
                session_identity,
                Some(binding.endpoint_session_id().as_str().to_owned()),
                delivery.message,
                None,
                Some(delivery.idempotency_key),
                Some(true),
                Vec::new(),
                None,
            ) {
                Ok(command) => command
                    .with_team_tool_binding(tool_binding)
                    .with_source_binding(source_binding)
                    .with_delivery_context(SessionDeliveryContext {
                        delivery_id: delivery.delivery_id,
                        endpoint_session_id: binding.endpoint_session_id().clone(),
                    }),
                Err(_) => {
                    trace("runtime.team_run.activity.send", "error", "invalid_send_command");
                    return ActivityExecutionOutcome::Unknown;
                }
            };
            let command = match request.execution_context() {
                Some(context) => command.with_execution_context(context.clone()),
                None => command,
            };
            let command = match executor.preparation.prepare_workspace(command).await {
                Ok(command) => command,
                Err(()) => return ActivityExecutionOutcome::Rejected {
                    rejection: organization::DeliveryRejection::Retryable,
                },
            };
            trace("runtime.team_run.activity.send", "begin", "send");
            let result = session.send_session_cancellable(command, cancellation).await;
            runtime_trace("runtime.team_run.activity.send", || json!({
                "runHash": identifier_hash(&request.delivery_request().run_id),
                "activityHash": identifier_hash(request.delivery_request().delivery_id.as_str()),
                "sessionHash": identifier_hash(&session_key),
                "nativeRunHash": match &result {
                    Ok(SessionSendOutcome::Queued { run_id } | SessionSendOutcome::Succeeded { run_id, .. }) => Some(identifier_hash(run_id)),
                    _ => None,
                },
                "outcome": match &result {
                    Ok(SessionSendOutcome::Queued { .. }) => "queued",
                    Ok(SessionSendOutcome::Succeeded { .. }) => "native_receipt",
                    Ok(SessionSendOutcome::Rejected | SessionSendOutcome::Unsupported) => "rejected",
                    Ok(SessionSendOutcome::Unavailable) => "unavailable",
                    Ok(SessionSendOutcome::Unknown) | Err(_) => "unknown",
                },
                "nativeReceiptObserved": matches!(&result, Ok(SessionSendOutcome::Succeeded { .. })),
            }));
            match result {
                Ok(outcome) => activity_send_outcome(binding.endpoint_session_id(), &outcome),
                Err(_) => ActivityExecutionOutcome::Unknown,
            }
        })
    }

}

use super::*;
use tokio_util::sync::CancellationToken;
use sessions_module::{
    state::{SessionProvider, SessionView},
    timeline,
};

impl OpenClawDriver {
    pub(crate) async fn list_sessions(
        &self,
        params: crate::session::protocol::SessionsListParams,
    ) -> Result<crate::session::protocol::SessionsListResult, crate::port::OpenClawSessionError>
    {
        self.session_gateway.list_sessions(params).await
    }

    pub(crate) async fn history(
        &self,
        params: crate::session::protocol::ChatHistoryParams,
    ) -> Result<crate::session::protocol::ChatHistoryResult, crate::port::OpenClawSessionError>
    {
        self.session_gateway.history(params).await
    }

    pub(crate) async fn send_chat(
        &self,
        params: crate::session::protocol::ChatSendParams,
    ) -> Result<
        InvocationOutcome<
            crate::session::protocol::ChatSendResult,
            crate::port::OpenClawSessionError,
        >,
        crate::port::OpenClawSessionError,
    > {
        self.session_gateway.send_chat(params).await
    }

    pub(crate) async fn abort_chat(
        &self,
        params: crate::session::protocol::ChatAbortParams,
    ) -> Result<
        InvocationOutcome<
            crate::session::protocol::ChatAbortResult,
            crate::port::OpenClawSessionError,
        >,
        crate::port::OpenClawSessionError,
    > {
        self.session_gateway.abort_chat(params).await
    }

    pub(crate) async fn patch_session_label(
        &self,
        params: crate::session::protocol::SessionLabelPatchParams,
    ) -> Result<
        InvocationOutcome<
            crate::session::protocol::SessionLabelPatchResult,
            crate::port::OpenClawSessionError,
        >,
        crate::port::OpenClawSessionError,
    > {
        self.session_gateway.patch_session_label(params).await
    }

    pub(crate) async fn delete_session(
        &self,
        params: crate::session::protocol::SessionDeleteParams,
    ) -> Result<
        InvocationOutcome<
            crate::session::protocol::SessionDeleteResult,
            crate::port::OpenClawSessionError,
        >,
        crate::port::OpenClawSessionError,
    > {
        self.session_gateway.delete_session(params).await
    }

    pub(crate) async fn abort_session(&self, command: SessionAbortCommand) -> SessionAbortOutcome {
        use crate::session::{protocol, trace};
        use sessions_module::trace as session_trace;

        let started = platform::trace::enabled().then(std::time::Instant::now);
        let trace_id = platform::trace::enabled().then(|| command.trace_id().map(str::to_owned)).flatten();
        let method = if command.run_id.is_some() {
            protocol::CHAT_ABORT_METHOD
        } else {
            protocol::SESSIONS_ABORT_METHOD
        };
        trace::log_unscoped("openclaw.sessions.abort.request", || serde_json::json!({
            "traceId": trace_id,
            "method": method,
            "sessionKey": session_trace::id_shape(Some(&command.identity.session_key)),
            "runId": session_trace::id_shape(command.run_id.as_deref()),
        }));
        if !valid_command_identity(&command.identity) { return SessionAbortOutcome::Rejected; }
        let image_tasks = match command.run_id.as_deref() {
            Some(run_id) => self.session_gateway.cancel_image_tasks(&command.identity, run_id).await,
            None => Ok(None),
        };
        if let Ok(Some(result)) = &image_tasks && result.standalone {
            return if result.cancelled { SessionAbortOutcome::Succeeded } else { SessionAbortOutcome::Rejected };
        }
        let session_key = match protocol::SessionKey::try_new(command.identity.session_key) {
            Ok(session_key) => session_key,
            Err(_) => {
                trace::log_unscoped("openclaw.sessions.abort.invalid", || serde_json::json!({ "traceId": trace_id, "method": method, "reason": "session-key", "elapsedMs": started.map(|started| started.elapsed().as_millis()).unwrap_or_default() }));
                return SessionAbortOutcome::Rejected;
            }
        };
        let (outcome, invocation_outcome, native_receipt) = match command.run_id {
            Some(run_id) => {
                let run_id = match protocol::RunId::try_new(run_id) {
                    Ok(run_id) => run_id,
                    Err(_) => {
                        trace::log_unscoped("openclaw.sessions.abort.invalid", || serde_json::json!({ "traceId": trace_id, "method": method, "reason": "run-id", "elapsedMs": started.map(|started| started.elapsed().as_millis()).unwrap_or_default() }));
                        return SessionAbortOutcome::Rejected;
                    }
                };
                let params = protocol::ChatAbortParams::new(session_key).for_run(run_id);
                match self.session_gateway.abort_chat(params).await {
                    Ok(InvocationOutcome::Succeeded(result)) => (
                        if result.aborted || !result.run_ids.is_empty() {
                            SessionAbortOutcome::Succeeded
                        } else {
                            SessionAbortOutcome::Unknown
                        },
                        "succeeded",
                        if platform::trace::enabled() { serde_json::json!({
                            "ok": result.ok,
                            "aborted": result.aborted,
                            "runCount": result.run_ids.len(),
                        }) } else { Value::Null },
                    ),
                    Ok(InvocationOutcome::TargetRejected(_)) => (SessionAbortOutcome::Rejected, "target-rejected", Value::Null),
                    Ok(InvocationOutcome::Cancelled) => (SessionAbortOutcome::Unknown, "cancelled", Value::Null),
                    Ok(InvocationOutcome::Unknown) => (SessionAbortOutcome::Unknown, "unknown", Value::Null),
                    Err(_) => (SessionAbortOutcome::Unknown, "error", Value::Null),
                }
            }
            None => {
                let params = protocol::SessionAbortParams::new(session_key);
                match self.session_gateway.abort_session(params).await {
                    Ok(InvocationOutcome::Succeeded(result)) => (
                        if result.status == protocol::SessionAbortStatus::Aborted {
                            SessionAbortOutcome::Succeeded
                        } else {
                            SessionAbortOutcome::Unknown
                        },
                        "succeeded",
                        if platform::trace::enabled() { serde_json::json!({
                            "ok": result.ok,
                            "status": match result.status {
                                protocol::SessionAbortStatus::Aborted => "aborted",
                                protocol::SessionAbortStatus::NoActiveRun => "no-active-run",
                            },
                            "hasAbortedRunId": result.aborted_run_id.is_some(),
                        }) } else { Value::Null },
                    ),
                    Ok(InvocationOutcome::TargetRejected(_)) => (SessionAbortOutcome::Rejected, "target-rejected", Value::Null),
                    Ok(InvocationOutcome::Cancelled) => (SessionAbortOutcome::Unknown, "cancelled", Value::Null),
                    Ok(InvocationOutcome::Unknown) => (SessionAbortOutcome::Unknown, "unknown", Value::Null),
                    Err(_) => (SessionAbortOutcome::Unknown, "error", Value::Null),
                }
            }
        };
        let outcome = match image_tasks {
            Ok(Some(result)) if !result.cancelled => SessionAbortOutcome::Rejected,
            Ok(Some(_)) if outcome != SessionAbortOutcome::Rejected => SessionAbortOutcome::Succeeded,
            Err(sessions_module::ports::RuntimeOperationFailure::TargetRejected) => SessionAbortOutcome::Rejected,
            Err(_) => SessionAbortOutcome::Unknown,
            Ok(None) | Ok(Some(_)) => outcome,
        };
        trace::log_unscoped("openclaw.sessions.abort.receipt", || serde_json::json!({
            "traceId": trace_id,
            "method": method,
            "invocationOutcome": invocation_outcome,
            "nativeReceipt": native_receipt,
            "outcome": outcome,
            "elapsedMs": started.map(|started| started.elapsed().as_millis()).unwrap_or_default(),
        }));
        outcome
    }

    pub(crate) async fn session_permission(
        &self,
        command: SessionPermissionCommand,
    ) -> SessionPermissionOutcome {
        use sessions_module::session_permission::{NativeEndpoint, SessionPermissionSelection};

        if command.endpoint != NativeEndpoint::OpenClawLocal {
            return SessionPermissionOutcome::Rejected;
        }
        let identity = sessions_module::state::SessionIdentity {
            endpoint: sessions_module::state::SessionEndpoint::local(SessionProvider::OpenClaw),
            agent_id: command.agent_id().to_owned(),
            session_key: command.session_key().to_owned(),
        };
        if !valid_command_identity(&identity) {
            return SessionPermissionOutcome::Rejected;
        }
        let session_key =
            match crate::session::protocol::SessionKey::try_new(identity.session_key) {
                Ok(session_key) => session_key,
                Err(_) => return SessionPermissionOutcome::Rejected,
            };
        let outcome = match command.action() {
            SessionPermissionAction::Get => self
                .session_gateway
                .get_session_permission(session_key, command.agent_id())
                .await
                .map(InvocationOutcome::Succeeded),
            SessionPermissionAction::Set {
                selection: SessionPermissionSelection::OpenClaw(permission_mode),
            } => {
                self.session_gateway
                    .set_session_permission(
                        crate::session::protocol::SessionPermissionPatchParams::new(
                            session_key,
                            permission_mode.map(openclaw_session_permission_mode),
                        ),
                        command.agent_id(),
                    )
                    .await
            }
            SessionPermissionAction::Set { .. } => return SessionPermissionOutcome::Rejected,
        };
        match outcome {
            Ok(InvocationOutcome::Succeeded(projection)) => SessionPermissionOutcome::projection(
                project_openclaw_session_permission(projection),
            ),
            Ok(InvocationOutcome::TargetRejected(_))
            | Err(crate::port::OpenClawSessionError::TargetRejected) => SessionPermissionOutcome::Rejected,
            Ok(InvocationOutcome::Cancelled | InvocationOutcome::Unknown)
            | Err(crate::port::OpenClawSessionError::UnknownResponse) => SessionPermissionOutcome::Unknown,
            Err(_) => SessionPermissionOutcome::Unavailable,
        }
    }

    async fn configured_agent_model(&self, agent_id: &str) -> Option<String> {
        self.gateway
            .list_agents()
            .await
            .ok()?
            .agents
            .into_iter()
            .find(|agent| agent.id == agent_id)
            .and_then(|agent| agent.model)
    }

    pub(crate) async fn select_session_model(
        &self,
        command: ResolvedSessionModelSelection,
    ) -> SessionModelSelectionOutcome {
        self.select_session_model_cancellable(command, CancellationToken::new()).await
    }

    pub(crate) async fn select_session_model_cancellable(
        &self,
        command: ResolvedSessionModelSelection,
        cancellation: CancellationToken,
    ) -> SessionModelSelectionOutcome {
        let session_key = match crate::session::protocol::SessionKey::try_new(command.session_key) {
            Ok(session_key) => session_key,
            Err(_) => {
                return SessionModelSelectionOutcome::target_rejected(
                    SessionModelSelectionRejection::InvalidSessionKey,
                );
            }
        };
        let model = match command.binding {
            SessionModelSelectionBinding::OpenClaw(model) => {
                match crate::session::protocol::ModelRef::try_new(model) {
                    Ok(model) => model,
                    Err(_) => {
                        return SessionModelSelectionOutcome::target_rejected_with_diagnostic(
                            SessionModelSelectionRejection::OpenClawModelRefInvalid,
                            command.diagnostic.clone(),
                        );
                    }
                }
            }
            SessionModelSelectionBinding::Matcha { .. } => {
                return SessionModelSelectionOutcome::target_rejected(
                    SessionModelSelectionRejection::BindingMismatch,
                );
            }
        };
        let params =
            crate::session::protocol::SessionModelPatchParams::new(session_key, Some(model.clone()));
        match self
            .session_gateway
            .patch_session_model_diagnostic_cancellable(params, &cancellation)
            .await
        {
            Ok(InvocationOutcome::Succeeded(result)) => {
                let mut model_state = result.resolved.model_state();
                if model_state.selected_ref() != Some(model.as_str()) {
                    return SessionModelSelectionOutcome::OutcomeUnknown;
                }
                model_state.selection_id = Some(command.model_selection_id);
                SessionModelSelectionOutcome::Succeeded { model_state }
            },
            Ok(InvocationOutcome::TargetRejected(
                crate::port::SessionModelPatchFailure::TargetRejected(Some(rejection)),
            )) => SessionModelSelectionOutcome::target_rejected(
                SessionModelSelectionRejection::OpenClawRuntimeTargetRejected(
                    OpenClawPatchRejection::new(
                        rejection.code().to_owned(),
                        rejection.message().to_owned(),
                    ),
                ),
            ),
            Ok(InvocationOutcome::TargetRejected(_)) => {
                SessionModelSelectionOutcome::target_rejected(
                    SessionModelSelectionRejection::RuntimeTargetRejected,
                )
            }
            Ok(InvocationOutcome::Cancelled) => SessionModelSelectionOutcome::Unavailable,
            Ok(InvocationOutcome::Unknown) | Err(_) => {
                SessionModelSelectionOutcome::OutcomeUnknown
            }
        }
    }

    pub(crate) async fn send_session(&self, command: SessionSendCommand) -> SessionSendOutcome {
        self.send_session_cancellable(command, CancellationToken::new()).await
    }

    pub(crate) async fn send_session_cancellable(
        &self,
        command: SessionSendCommand,
        cancellation: CancellationToken,
    ) -> SessionSendOutcome {
        if cancellation.is_cancelled() {
            return SessionSendOutcome::Unavailable;
        }
        let idempotency_key = match &command.intent {
            Some(sessions_module::goal::SessionSendIntent::GoalStart { .. }) => command.idempotency_key.as_deref(),
            None => command.request_run_identity(),
        };
        let Some(idempotency_key) = idempotency_key.map(str::to_owned) else {
            return SessionSendOutcome::Rejected;
        };
        if !valid_command_identity(&command.identity) {
            return SessionSendOutcome::Rejected;
        }
        if let Some(expected) = command.expected_workspace.as_deref() {
            let key = match crate::session::protocol::AgentScopedSessionKey::try_parse(&command.identity.session_key) {
                Ok(key) => key,
                Err(_) => return SessionSendOutcome::Rejected,
            };
            let identity = match crate::session::cwd::read_identity(&self.gateway, &key, &cancellation).await {
                Ok(Some(identity)) => identity,
                Ok(None) | Err(crate::port::OpenClawSessionError::TargetRejected) => return SessionSendOutcome::Rejected,
                Err(_) => return SessionSendOutcome::Unavailable,
            };
            let binding = tokio::select! {
                biased;
                _ = cancellation.cancelled() => return SessionSendOutcome::Unavailable,
                binding = crate::session::cwd::bind_expected_workspace(&self.workspace, &identity, expected) => binding,
            };
            match binding {
                Ok(_) => {}
                Err(crate::session::cwd::SessionCwdError::Mismatch) => return SessionSendOutcome::Rejected,
                Err(crate::session::cwd::SessionCwdError::Unavailable) => return SessionSendOutcome::Unavailable,
            }
        }
        let goal_start = match &command.intent {
            Some(sessions_module::goal::SessionSendIntent::GoalStart { issued_at_ms }) => {
                if *issued_at_ms > sessions_module::state::MAX_SAFE_INTEGER || command.idempotency_key.as_deref() != Some(idempotency_key.as_str()) || idempotency_key.len() > 128 || command.run_id.is_some() || command.message.trim().is_empty() || command.message.encode_utf16().count() > 16_000 || command.system_provenance_receipt.is_some() || command.deliver == Some(true) {
                    return SessionSendOutcome::Rejected;
                }
                let availability = tokio::select! {
                    biased;
                    _ = cancellation.cancelled() => return SessionSendOutcome::Unavailable,
                    availability = self.session_gateway.goal_availability() => availability,
                };
                match availability {
                    Ok(()) => Some(*issued_at_ms),
                    Err(sessions_module::ports::RuntimeOperationFailure::Unsupported) => return SessionSendOutcome::Unsupported,
                    Err(_) => return SessionSendOutcome::Unavailable,
                }
            }
            None => None,
        };
        let goal_operation_id = idempotency_key.clone();
        let goal_agent_id = command.identity.agent_id.clone();
        let goal_session_id = command.endpoint_session_id.clone();
        let session_key = match crate::session::protocol::SessionKey::try_new(command.identity.session_key) {
            Ok(session_key) => session_key,
            Err(_) => return SessionSendOutcome::Rejected,
        };
        let idempotency_key = match crate::session::protocol::RunId::try_new(idempotency_key) {
            Ok(idempotency_key) => idempotency_key,
            Err(_) => return SessionSendOutcome::Rejected,
        };
        let mut params = match crate::session::protocol::ChatSendParams::try_new(
            session_key,
            command.message,
            idempotency_key,
        ) {
            Ok(params) => params,
            Err(_) => return SessionSendOutcome::Rejected,
        };
        if let Some(binding) = command.team_tool_binding {
            params = params.with_team_tool_binding(binding);
        }
        let system_provenance_receipt_bytes = command.system_provenance_receipt.as_ref().map(String::len);
        if let Some(receipt) = command.system_provenance_receipt {
            params = params.with_system_provenance_receipt(receipt);
        }
        for attachment in command.attachments {
            let attachment = match map_attachment(attachment) {
                Ok(attachment) => attachment,
                Err(()) => return SessionSendOutcome::Rejected,
            };
            params = match params.try_with_attachment(attachment) {
                Ok(params) => params,
                Err(_) => return SessionSendOutcome::Rejected,
            };
        }
        if let Some(deliver) = command.deliver {
            params = params.with_delivery(deliver);
        }
        if let Some(issued_at_ms) = goal_start {
            params = params.with_goal_start(goal_agent_id, goal_session_id.clone(), issued_at_ms);
            return match self.session_gateway.start_goal_cancellable(params, &cancellation).await {
                Ok(InvocationOutcome::Succeeded(receipt)) if receipt.action == sessions_module::goal::SessionGoalAction::Start && receipt.operation_id == goal_operation_id && goal_session_id.as_ref().is_none_or(|session| session == &receipt.session_id) => SessionSendOutcome::Succeeded {
                    run_id: receipt.run_id.clone().expect("validated started Goal receipt"),
                    status: sessions_module::send::SessionSendStatus::Started,
                    goal: Some(receipt),
                },
                Ok(InvocationOutcome::TargetRejected(_)) => SessionSendOutcome::Rejected,
                Ok(InvocationOutcome::Cancelled) => SessionSendOutcome::Unavailable,
                Ok(_) => SessionSendOutcome::Unknown,
                Err(sessions_module::ports::RuntimeOperationFailure::Unsupported) => SessionSendOutcome::Unsupported,
                Err(_) => SessionSendOutcome::Unavailable,
            };
        }
        if crate::session::trace::enabled() {
            crate::session::trace::log_unscoped("openclaw.chat.send.request", || serde_json::json!({
                "traceId": command.trace_id,
                "systemProvenanceReceiptPresent": system_provenance_receipt_bytes.is_some(),
                "systemProvenanceReceiptBytes": system_provenance_receipt_bytes.unwrap_or(0),
            }));
        }
        match self.session_gateway.send_chat_cancellable(params, &cancellation).await {
            Ok(InvocationOutcome::Succeeded(result)) => SessionSendOutcome::Succeeded {
                run_id: result.run_id.as_str().to_owned(),
                status: match result.status {
                    crate::session::protocol::ChatSendStatus::Started => sessions_module::send::SessionSendStatus::Started,
                    crate::session::protocol::ChatSendStatus::InFlight => sessions_module::send::SessionSendStatus::InFlight,
                    crate::session::protocol::ChatSendStatus::Ok => sessions_module::send::SessionSendStatus::Ok,
                    crate::session::protocol::ChatSendStatus::Timeout | crate::session::protocol::ChatSendStatus::Error => {
                        return if result.stop_reason.as_deref() == Some("restart") {
                            SessionSendOutcome::Unknown
                        } else {
                            SessionSendOutcome::Rejected
                        };
                    }
                },
                goal: None,
            },
            Ok(InvocationOutcome::TargetRejected(_)) => SessionSendOutcome::Rejected,
            Ok(InvocationOutcome::Cancelled) => SessionSendOutcome::Unavailable,
            Ok(InvocationOutcome::Unknown) => SessionSendOutcome::Unknown,
            Err(_) => SessionSendOutcome::Unavailable,
        }
    }
}

fn openclaw_session_permission_mode(
    mode: sessions_module::session_permission::SessionPermissionMode,
) -> crate::session::protocol::SessionPermissionMode {
    match mode {
        sessions_module::session_permission::SessionPermissionMode::ReadOnly => {
            crate::session::protocol::SessionPermissionMode::ReadOnly
        }
        sessions_module::session_permission::SessionPermissionMode::Guarded => {
            crate::session::protocol::SessionPermissionMode::Guarded
        }
        sessions_module::session_permission::SessionPermissionMode::Workspace => {
            crate::session::protocol::SessionPermissionMode::Workspace
        }
        sessions_module::session_permission::SessionPermissionMode::Full => {
            crate::session::protocol::SessionPermissionMode::Full
        }
    }
}

fn project_openclaw_session_permission(
    projection: crate::session::protocol::SessionPermissionProjection,
) -> SessionPermissionProjection {
    if projection.supported {
        SessionPermissionProjection::supported(
            projection
                .mode
                .map(project_openclaw_session_permission_mode),
            projection
                .default_mode
                .map(project_openclaw_session_permission_mode),
            projection.pending,
            projection.can_select_full,
        )
    } else {
        SessionPermissionProjection::unsupported("Session permission is unsupported")
    }
}

fn project_openclaw_session_permission_mode(
    mode: crate::session::protocol::SessionPermissionMode,
) -> sessions_module::session_permission::SessionPermissionMode {
    match mode {
        crate::session::protocol::SessionPermissionMode::ReadOnly => {
            sessions_module::session_permission::SessionPermissionMode::ReadOnly
        }
        crate::session::protocol::SessionPermissionMode::Guarded => {
            sessions_module::session_permission::SessionPermissionMode::Guarded
        }
        crate::session::protocol::SessionPermissionMode::Workspace => {
            sessions_module::session_permission::SessionPermissionMode::Workspace
        }
        crate::session::protocol::SessionPermissionMode::Full => {
            sessions_module::session_permission::SessionPermissionMode::Full
        }
    }
}

fn openclaw_create_params(
    command: &SessionCreateCommand,
    model: crate::session::protocol::ModelRef,
) -> Result<crate::session::protocol::SessionCreateParams, ()> {
    let agent_id = crate::session::protocol::AgentId::try_new(command.agent_id().to_owned())
        .map_err(|_| ())?;
    let endpoint_session_id = crate::session::protocol::EndpointSessionId::try_new(
        command.endpoint_session_id().to_owned(),
    )
    .map_err(|_| ())?;
    crate::session::protocol::SessionCreateParams::try_new(agent_id, endpoint_session_id, model)
        .map_err(|_| ())
}

fn project_openclaw_create(
    command: &SessionCreateCommand,
    outcome: InvocationOutcome<
        crate::session::protocol::SessionCreateResult,
        crate::port::OpenClawSessionMutationFailure,
    >,
    epoch: u64,
) -> SessionCreateOutcome {
    match outcome {
        InvocationOutcome::Succeeded(result) => {
            sessions_module::create::project_created_session_view(
                command.session_key().to_owned(),
                Some(result.native_session_id().as_str().to_owned()),
                SessionProvider::OpenClaw,
                Some(command.agent_id().to_owned()),
                epoch,
            )
            .map(|view| {
                SessionCreateOutcome::Succeeded(SessionView {
                    model_state: result.model_state(),
                    ..view
                })
            })
            .unwrap_or(SessionCreateOutcome::Unknown)
        }
        InvocationOutcome::TargetRejected(_) => SessionCreateOutcome::TargetRejected,
        InvocationOutcome::Cancelled | InvocationOutcome::Unknown => SessionCreateOutcome::Unknown,
    }
}

const fn project_openclaw_create_error(
    error: crate::port::OpenClawSessionError,
) -> SessionCreateOutcome {
    match error {
        crate::port::OpenClawSessionError::TargetRejected => SessionCreateOutcome::TargetRejected,
        crate::port::OpenClawSessionError::SessionConnection
        | crate::port::OpenClawSessionError::RequestIdExhausted
        | crate::port::OpenClawSessionError::RequestDeadline
        | crate::port::OpenClawSessionError::ConnectionClosed
        | crate::port::OpenClawSessionError::UnknownResponse
        | crate::port::OpenClawSessionError::Transport
        | crate::port::OpenClawSessionError::Protocol(_)
        | crate::port::OpenClawSessionError::EventBackpressure => SessionCreateOutcome::Unavailable,
    }
}

fn openclaw_rename_params(
    command: &SessionRenameCommand,
) -> Result<crate::session::protocol::SessionLabelPatchParams, ()> {
    if command.identity.validate().is_err()
        || command.identity.endpoint
            != sessions_module::state::SessionEndpoint::local(
                sessions_module::state::SessionProvider::OpenClaw,
            )
    {
        return Err(());
    }
    let agent_id = crate::session::protocol::AgentId::try_new(command.identity.agent_id.clone())
        .map_err(|_| ())?;
    let prefix = format!("agent:{}:", agent_id.as_str());
    let endpoint_session_id = command
        .identity
        .session_key
        .strip_prefix(&prefix)
        .and_then(|value| {
            crate::session::protocol::EndpointSessionId::try_new(value.to_owned()).ok()
        })
        .ok_or(())?;
    let session_key =
        crate::session::protocol::AgentScopedSessionKey::try_new(agent_id, endpoint_session_id)
            .map_err(|_| ())?;
    let session_key =
        crate::session::protocol::SessionKey::try_new(session_key.as_str().to_owned())
            .map_err(|_| ())?;
    crate::session::protocol::SessionLabelPatchParams::try_new(session_key, command.label.clone())
        .map_err(|_| ())
}

fn project_openclaw_rename(
    outcome: InvocationOutcome<
        crate::session::protocol::SessionLabelPatchResult,
        crate::port::OpenClawSessionError,
    >,
) -> SessionRenameOutcome {
    match outcome {
        InvocationOutcome::Succeeded(_) => SessionRenameOutcome::Succeeded,
        InvocationOutcome::TargetRejected(_) => SessionRenameOutcome::TargetRejected,
        InvocationOutcome::Cancelled | InvocationOutcome::Unknown => SessionRenameOutcome::Unknown,
    }
}

const fn project_openclaw_rename_error(
    error: crate::port::OpenClawSessionError,
) -> SessionRenameOutcome {
    match error {
        crate::port::OpenClawSessionError::TargetRejected => SessionRenameOutcome::TargetRejected,
        crate::port::OpenClawSessionError::SessionConnection
        | crate::port::OpenClawSessionError::RequestIdExhausted
        | crate::port::OpenClawSessionError::RequestDeadline
        | crate::port::OpenClawSessionError::ConnectionClosed
        | crate::port::OpenClawSessionError::UnknownResponse
        | crate::port::OpenClawSessionError::Transport
        | crate::port::OpenClawSessionError::Protocol(_)
        | crate::port::OpenClawSessionError::EventBackpressure => SessionRenameOutcome::Unknown,
    }
}

fn openclaw_delete_params(
    command: &SessionDeleteCommand,
) -> Result<crate::session::protocol::SessionDeleteParams, ()> {
    if command.identity.validate().is_err()
        || command.identity.endpoint
            != sessions_module::state::SessionEndpoint::local(
                sessions_module::state::SessionProvider::OpenClaw,
            )
    {
        return Err(());
    }
    let agent_id = crate::session::protocol::AgentId::try_new(command.identity.agent_id.clone())
        .map_err(|_| ())?;
    let scoped = command.identity.session_key.strip_prefix("agent:").ok_or(())?;
    let (actual_agent_id, endpoint_session_id) = scoped.split_once(':').ok_or(())?;
    if actual_agent_id != agent_id.as_str() {
        return Err(());
    }
    let endpoint_session_id =
        crate::session::protocol::EndpointSessionId::try_new(endpoint_session_id.to_owned())
            .map_err(|_| ())?;
    let key =
        crate::session::protocol::AgentScopedSessionKey::try_new(agent_id, endpoint_session_id)
            .map_err(|_| ())?;
    Ok(crate::session::protocol::SessionDeleteParams::new(key))
}

fn project_openclaw_delete(
    outcome: InvocationOutcome<
        crate::session::protocol::SessionDeleteResult,
        crate::port::OpenClawSessionError,
    >,
) -> SessionDeleteOutcome {
    match outcome {
        InvocationOutcome::Succeeded(crate::session::protocol::SessionDeleteResult {
            deleted: true,
        }) => SessionDeleteOutcome::Succeeded,
        InvocationOutcome::Succeeded(crate::session::protocol::SessionDeleteResult {
            deleted: false,
        })
        | InvocationOutcome::TargetRejected(_) => SessionDeleteOutcome::TargetRejected,
        InvocationOutcome::Cancelled | InvocationOutcome::Unknown => SessionDeleteOutcome::Unknown,
    }
}

const fn project_openclaw_delete_error(
    error: crate::port::OpenClawSessionError,
) -> SessionDeleteOutcome {
    match error {
        crate::port::OpenClawSessionError::TargetRejected => SessionDeleteOutcome::TargetRejected,
        crate::port::OpenClawSessionError::SessionConnection
        | crate::port::OpenClawSessionError::RequestIdExhausted
        | crate::port::OpenClawSessionError::RequestDeadline
        | crate::port::OpenClawSessionError::ConnectionClosed
        | crate::port::OpenClawSessionError::UnknownResponse
        | crate::port::OpenClawSessionError::Transport
        | crate::port::OpenClawSessionError::Protocol(_)
        | crate::port::OpenClawSessionError::EventBackpressure => SessionDeleteOutcome::Unknown,
    }
}

fn project_openclaw_session_catalog(
    result: crate::session::protocol::SessionsListResult,
) -> SessionCatalog {
    SessionCatalog {
        sessions: result
            .sessions
            .into_iter()
            .filter_map(project_openclaw_session_catalog_entry)
            .collect(),
    }
}

fn project_openclaw_session_catalog_entry(
    session: crate::session::protocol::SessionSummary,
) -> Option<SessionCatalogEntry> {
    let entry = session.agent_scoped_catalog_entry()?;
    Some(SessionCatalogEntry {
        endpoint: RuntimeDriverIdentity::open_claw().endpoint(),
        key: entry.session_key.as_str().to_owned(),
        agent_id: entry.agent_id.as_str().to_owned(),
        endpoint_session_id: entry.native_session_id.as_str().to_owned(),
        ownership: None,
        model_state: session.model_state(),
        label: session.label,
        display_name: session
            .display_name
            .filter(|name| !name.trim().is_empty() && name.as_str() != session.key.as_str())
            .or(session.derived_title),
        updated_at: session.updated_at,
        preferred: None,
        protocol_id: None,
        runtime_endpoint_id: None,
    })
}

fn project_openclaw_session_history(
    result: crate::session::protocol::ChatHistoryResult,
) -> SessionHistoryView {
    SessionHistoryView {
        messages: result
            .messages
            .into_iter()
            .map(project_openclaw_session_history_message)
            .collect(),
    }
}

fn project_openclaw_session_history_message(
    message: crate::session::protocol::HistoryMessage,
) -> SessionHistoryMessage {
    SessionHistoryMessage {
        role: match message.role {
            crate::session::protocol::HistoryRole::User => SessionHistoryRole::User,
            crate::session::protocol::HistoryRole::Assistant => SessionHistoryRole::Assistant,
        },
        text: message.text,
    }
}

const fn project_openclaw_session_history_error(
    error: crate::port::OpenClawSessionError,
) -> SessionHistoryFailure {
    match error {
        crate::port::OpenClawSessionError::TargetRejected => SessionHistoryFailure::Rejected,
        crate::port::OpenClawSessionError::RequestDeadline => SessionHistoryFailure::Deadline,
        crate::port::OpenClawSessionError::Protocol(_)
        | crate::port::OpenClawSessionError::UnknownResponse => SessionHistoryFailure::Protocol,
        crate::port::OpenClawSessionError::SessionConnection
        | crate::port::OpenClawSessionError::RequestIdExhausted
        | crate::port::OpenClawSessionError::ConnectionClosed
        | crate::port::OpenClawSessionError::Transport
        | crate::port::OpenClawSessionError::EventBackpressure => {
            SessionHistoryFailure::Unavailable
        }
    }
}

impl SessionOpenOps for OpenClawDriver {
    fn on_load_session_timeline<'a>(
        &'a self,
        command: &'a timeline::Command,
        view: SessionView,
    ) -> sessions_module::SessionFuture<'a, SessionView> {
        Box::pin(async move {
            use crate::session::protocol::{SessionDescribeParams, SessionKey};

            let Ok(session_key) = SessionKey::try_new(command.session_key().to_owned()) else {
                return view;
            };
            let result = self
                .session_gateway
                .describe_session(SessionDescribeParams::new(session_key, None))
                .await;
            platform::trace::runtime_trace("runtime.session-model.read", || {
                serde_json::json!({
                    "sessionKey": sessions_module::trace::id_shape(Some(command.session_key())),
                    "endpointSessionId": sessions_module::trace::id_shape(command.endpoint_session_id()),
                    "outcome": match &result {
                        Ok(Some(_)) => "succeeded",
                        Ok(None) => "not_found",
                        Err(_) => "unavailable",
                    },
                    "modelState": session_model_trace_state(
                        result.as_ref().ok().and_then(|row| row.as_ref())
                            .and_then(|row| row.model_state()).as_ref(),
                    ),
                })
            });
            match result {
                Ok(row) => SessionView {
                    model_state: row.and_then(|row| row.model_state()),
                    ..view
                },
                Err(_) => view,
            }
        })
    }
}

fn session_model_trace_state(state: Option<&sessions_module::state::SessionModelState>) -> Value {
    use sessions_module::trace as session_trace;

    serde_json::json!({
        "present": state.is_some(),
        "selectedRefHash": state.and_then(|state| state.selected_ref()).map(session_trace::fingerprint),
        "activeRefHash": state.and_then(|state| state.active.as_ref()).map(|model| session_trace::fingerprint(&model.model_ref)),
        "overrideSource": state.and_then(|state| state.override_source.as_ref()),
        "selectionHash": state.and_then(|state| state.selection_id.as_deref()).map(session_trace::fingerprint),
    })
}

fn valid_command_identity(identity: &sessions_module::state::SessionIdentity) -> bool {
    crate::port::validate_observation_identity(identity).is_ok()
}

impl SessionOps for OpenClawDriver {
    fn pending_approvals<'a>(&'a self, command: sessions_module::approval::PendingApprovalsCommand) -> sessions_module::SessionFuture<'a, sessions_module::approval::PendingApprovalsOutcome> {
        Box::pin(self.session_gateway.pending_approvals(command))
    }

    fn respond_to_approval<'a>(&'a self, command: sessions_module::approval::SessionApprovalCommand) -> sessions_module::SessionFuture<'a, sessions_module::approval::SessionApprovalOutcome> {
        Box::pin(self.session_gateway.respond_to_approval(command))
    }

    fn supports_goal(&self) -> bool { self.session_gateway.supports_goal() }

    fn mutate_session_goal<'a>(&'a self, command: sessions_module::goal::SessionGoalCommand) -> sessions_module::SessionFuture<'a, sessions_module::goal::SessionGoalOutcome> {
        self.mutate_session_goal_cancellable(command, CancellationToken::new())
    }

    fn mutate_session_goal_cancellable<'a>(&'a self, command: sessions_module::goal::SessionGoalCommand, cancellation: CancellationToken) -> sessions_module::SessionFuture<'a, sessions_module::goal::SessionGoalOutcome> {
        Box::pin(async move {
            use sessions_module::{goal::SessionGoalOutcome, ports::RuntimeOperationFailure};
            if command.validate().is_err() || !valid_command_identity(&command.identity) { return SessionGoalOutcome::TargetRejected; }
            let availability = self.session_gateway.goal_availability();
            tokio::pin!(availability);
            let availability = tokio::select! {
                result = &mut availability => result,
                _ = cancellation.cancelled() => return SessionGoalOutcome::Unavailable,
            };
            match availability {
                Ok(()) => {},
                Err(RuntimeOperationFailure::Unsupported) => return SessionGoalOutcome::Unsupported,
                Err(_) => return SessionGoalOutcome::Unavailable,
            }
            match self.session_gateway.mutate_goal_cancellable(&command, &cancellation).await {
                Ok(InvocationOutcome::Succeeded(receipt)) if receipt.operation_id == command.operation_id && receipt.session_id == command.endpoint_session_id && receipt.goal_id == command.goal_id && receipt.action == crate::session::goal::action(&command.mutation) => SessionGoalOutcome::Succeeded { receipt },
                Ok(InvocationOutcome::TargetRejected(_)) => SessionGoalOutcome::TargetRejected,
                Ok(InvocationOutcome::Cancelled) => SessionGoalOutcome::Unavailable,
                Ok(_) => SessionGoalOutcome::Unknown,
                Err(RuntimeOperationFailure::Unsupported) => SessionGoalOutcome::Unsupported,
                Err(_) => SessionGoalOutcome::Unavailable,
            }
        })
    }

    fn prepare_observation(
        &self,
        request: sessions_module::ports::SessionObservationRequest,
    ) -> Result<Arc<dyn sessions_module::ports::SessionObservation>, sessions_module::ports::RuntimeOperationFailure> {
        self.session_gateway.prepare_observation(request)
    }

    fn admission(&self) -> SessionAdmission {
        SessionAdmission::new(
            RuntimeDriverIdentity::open_claw().endpoint(),
            sessions_module::state::SessionProvider::OpenClaw,
        )
    }

    fn agent_scoped_session_key(
        &self,
        agent_id: &str,
        endpoint_session_id: &str,
    ) -> Option<String> {
        let agent_id = crate::session::protocol::AgentId::try_new(agent_id.to_owned()).ok()?;
        let endpoint_session_id =
            crate::session::protocol::EndpointSessionId::try_new(endpoint_session_id.to_owned())
                .ok()?;
        crate::session::protocol::AgentScopedSessionKey::try_new(agent_id, endpoint_session_id)
            .ok()
            .map(|key| key.as_str().to_owned())
    }

    fn abort_session<'a>(
        &'a self,
        command: SessionAbortCommand,
    ) -> sessions_module::SessionFuture<'a, SessionAbortOutcome> {
        Box::pin(self.abort_session(command))
    }

    fn create_session<'a>(
        &'a self,
        command: SessionCreateCommand,
        epoch: u64,
    ) -> sessions_module::SessionFuture<'a, SessionCreateOutcome> {
        Box::pin(async move {
            let default_model = match self.configured_agent_model(command.agent_id()).await {
                Some(model) => model,
                None => return SessionCreateOutcome::Unavailable,
            };
            platform::trace::runtime_trace("runtime.openclaw.sessions.create.request", || serde_json::json!({
                "sessionHash": sessions_module::trace::fingerprint(command.session_key()),
                "agentHash": sessions_module::trace::fingerprint(command.agent_id()),
                "endpointSessionHash": sessions_module::trace::fingerprint(command.endpoint_session_id()),
                "configuredDefaultModel": sessions_module::trace::id_shape(Some(&default_model)),
            }));
            let model = match crate::session::protocol::ModelRef::try_new(default_model) {
                Ok(model) => model,
                Err(_) => return SessionCreateOutcome::TargetRejected,
            };
            let params = match openclaw_create_params(&command, model) {
                Ok(params) => params,
                Err(_) => return SessionCreateOutcome::TargetRejected,
            };
            let result = self.session_gateway.create_session(params).await;
            platform::trace::runtime_trace("runtime.openclaw.sessions.create.result", || {
                let (outcome, native_session_id, model_state) = match &result {
                    Ok(InvocationOutcome::Succeeded(result)) => ("succeeded", Some(result.native_session_id().as_str()), result.model_state()),
                    Ok(InvocationOutcome::TargetRejected(_)) => ("target_rejected", None, None),
                    Ok(InvocationOutcome::Cancelled) => ("cancelled", None, None),
                    Ok(InvocationOutcome::Unknown) => ("unknown", None, None),
                    Err(_) => ("error", None, None),
                };
                let peer_rejection = match &result {
                    Ok(InvocationOutcome::TargetRejected(failure)) => failure.peer_rejection().map(|rejection| {
                        let code = match rejection.code() {
                            "INVALID_REQUEST" => "INVALID_REQUEST",
                            "FORBIDDEN" => "FORBIDDEN",
                            "UNAVAILABLE" => "UNAVAILABLE",
                            _ => "unrecognized",
                        };
                        let reason = match (rejection.code(), rejection.message()) {
                            ("INVALID_REQUEST", "unknown method: sessions.create") => "unknown_method",
                            ("INVALID_REQUEST", message) if message.starts_with("invalid sessions.create params:") => "invalid_params",
                            ("INVALID_REQUEST", message) if message.starts_with("Unknown agent id \"") => "unknown_agent",
                            ("INVALID_REQUEST", message) if message.starts_with("invalid model:") => "invalid_model",
                            ("INVALID_REQUEST", message) if message.starts_with("Model ") && message.contains(" requires agent harness \"") && message.ends_with("\", but no enabled plugin provides it. Install and enable its plugin, restart the Gateway, then select the model again.") => "agent_harness_plugin_unavailable",
                            ("INVALID_REQUEST", message) if message.starts_with("agent \"") && message.contains(" does not match session key agent \"") => "agent_session_mismatch",
                            ("UNAVAILABLE", "model catalog is still loading; retry in a few seconds") => "model_catalog_loading",
                            _ => "native_rejected",
                        };
                        serde_json::json!({ "code": code, "reason": reason })
                    }),
                    _ => None,
                };
                serde_json::json!({
                    "sessionHash": sessions_module::trace::fingerprint(command.session_key()),
                    "agentHash": sessions_module::trace::fingerprint(command.agent_id()),
                    "outcome": outcome, "nativeSessionId": sessions_module::trace::id_shape(native_session_id),
                    "modelState": session_model_trace_state(model_state.as_ref()),
                    "peerRejection": peer_rejection,
                })
            });
            match result {
                Ok(outcome) => project_openclaw_create(&command, outcome, epoch),
                Err(error) => project_openclaw_create_error(error),
            }
        })
    }

    fn load_session_catalog<'a>(
        &'a self,
        command: SessionCatalogCommand,
    ) -> sessions_module::SessionFuture<'a, SessionCatalogOutcome> {
        Box::pin(async move {
            if command.endpoint() != &RuntimeDriverIdentity::open_claw().endpoint() {
                return SessionCatalogOutcome::Unavailable;
            }
            match self
                .list_sessions(
                    crate::session::protocol::SessionsListParams::default().include_derived_titles(),
                )
                .await
            {
                Ok(result) => {
                    SessionCatalogOutcome::Listed(project_openclaw_session_catalog(result))
                }
                Err(_) => SessionCatalogOutcome::Unavailable,
            }
        })
    }

    fn open_session_ops(&self) -> Option<&dyn SessionOpenOps> {
        Some(self)
    }

    fn load_session_history<'a>(
        &'a self,
        command: SessionHistoryCommand,
    ) -> sessions_module::SessionFuture<'a, SessionHistoryOutcome> {
        Box::pin(async move {
            let session_key = match crate::session::protocol::SessionKey::try_new(
                command.session_key().to_owned(),
            ) {
                Ok(session_key) => session_key,
                Err(_) => return SessionHistoryOutcome::Failed(SessionHistoryFailure::Protocol),
            };
            let mut params = crate::session::protocol::ChatHistoryParams::new(session_key);
            if let Some(limit) = command.limit() {
                params = match params.try_with_limit(limit) {
                    Ok(params) => params,
                    Err(_) => {
                        return SessionHistoryOutcome::Failed(SessionHistoryFailure::Protocol);
                    }
                };
            }
            match self.history(params).await {
                Ok(result) => {
                    SessionHistoryOutcome::Loaded(project_openclaw_session_history(result))
                }
                Err(error) => {
                    SessionHistoryOutcome::Failed(project_openclaw_session_history_error(error))
                }
            }
        })
    }

    fn rename_session<'a>(
        &'a self,
        command: SessionRenameCommand,
    ) -> sessions_module::SessionFuture<'a, SessionRenameOutcome> {
        Box::pin(async move {
            let params = match openclaw_rename_params(&command) {
                Ok(params) => params,
                Err(_) => return SessionRenameOutcome::TargetRejected,
            };
            match self.patch_session_label(params).await {
                Ok(outcome) => project_openclaw_rename(outcome),
                Err(error) => project_openclaw_rename_error(error),
            }
        })
    }

    fn delete_session<'a>(
        &'a self,
        command: SessionDeleteCommand,
    ) -> sessions_module::SessionFuture<'a, SessionDeleteOutcome> {
        Box::pin(async move {
            let params = match openclaw_delete_params(&command) {
                Ok(params) => params,
                Err(_) => return SessionDeleteOutcome::TargetRejected,
            };
            match self.delete_session(params).await {
                Ok(outcome) => project_openclaw_delete(outcome),
                Err(error) => project_openclaw_delete_error(error),
            }
        })
    }

    fn read_session_run<'a>(
        &'a self,
        command: sessions_module::execution::SessionRunReadCommand,
    ) -> sessions_module::SessionFuture<'a, sessions_module::execution::SessionRunReadOutcome> {
        Box::pin(self.session_gateway.read_request_run(command))
    }

    fn read_execution_result<'a>(
        &'a self,
        command: sessions_module::execution::SessionRunReadCommand,
    ) -> sessions_module::SessionFuture<'a, Option<sessions_module::execution::SessionExecutionResult>> {
        Box::pin(async move {
            use sessions_module::{
                execution::{SessionExecutionMessage, SessionExecutionMessagesStatus, SessionExecutionResult, SessionExecutionRuntime, SessionRunSelector},
                state::{MAX_ITEMS, MAX_TEXT_BYTES, SessionFact, SessionItem},
            };

            if !valid_command_identity(&command.identity) { return None; }
            let SessionRunSelector::RunId(run_id) = command.selector else { return None; };
            let timeline = timeline::Command::new(
                timeline::Operation::Load, command.identity.clone(),
                timeline::WindowRequest::new(timeline::Direction::Latest, MAX_ITEMS, None)?,
                command.endpoint_session_id.clone(), false,
            )?;
            let view = match self.load_openclaw_session_timeline(timeline, 1).await {
                timeline::Outcome::Complete(view) | timeline::Outcome::Incomplete(view) => view,
                timeline::Outcome::Unavailable(_) => return None,
            };
            if view.identity != command.identity
                || command.endpoint_session_id.as_ref().is_some_and(|id| view.endpoint_session_id.as_ref() != Some(id))
            { return None; }
            let items = match view.items {
                SessionFact::Complete(items) | SessionFact::Incomplete { facts: items, .. } => items,
                SessionFact::Unavailable | SessionFact::Unknown => return None,
            };
            let messages: Vec<_> = items.into_iter().filter_map(|item| match item {
                SessionItem::AssistantTurn { item_id, run_id: Some(owner), text, status, .. } if owner == run_id => {
                    Some(SessionExecutionMessage { item_id: Some(item_id), text, status })
                }
                _ => None,
            }).collect();
            if messages.len() > MAX_ITEMS || messages.iter().any(|message| message.text.len() > MAX_TEXT_BYTES || message.text.contains('\0')) {
                return None;
            }
            let runtime = match view.runtime {
                SessionFact::Complete(runtime) => Some(SessionExecutionRuntime {
                    phase: runtime.phase, active_run_id: runtime.active_run_id, issue: runtime.issue,
                }),
                SessionFact::Incomplete { .. } | SessionFact::Unavailable | SessionFact::Unknown => None,
            };
            // Native history candidates do not prove that this run's full response is present.
            Some(SessionExecutionResult {
                identity: command.identity, run_id, runtime, messages,
                messages_status: SessionExecutionMessagesStatus::Incomplete, complete: false,
            })
        })
    }

    fn load_session_timeline<'a>(
        &'a self,
        command: sessions_module::timeline::Command,
        epoch: u64,
    ) -> sessions_module::SessionFuture<'a, sessions_module::timeline::Outcome> {
        Box::pin(self.load_openclaw_session_timeline(command, epoch))
    }

    fn load_session_content<'a>(
        &'a self,
        command: sessions_module::timeline::ContentCommand,
    ) -> sessions_module::SessionFuture<'a, sessions_module::timeline::ContentOutcome> {
        Box::pin(self.session_gateway.load_content(command))
    }

    fn send_session<'a>(
        &'a self,
        command: SessionSendCommand,
    ) -> sessions_module::SessionFuture<'a, SessionSendOutcome> {
        Box::pin(self.send_session(command))
    }

    fn send_session_cancellable<'a>(
        &'a self,
        command: SessionSendCommand,
        cancellation: CancellationToken,
    ) -> sessions_module::SessionFuture<'a, SessionSendOutcome> {
        Box::pin(self.send_session_cancellable(command, cancellation))
    }

    fn select_session_model<'a>(
        &'a self,
        command: ResolvedSessionModelSelection,
    ) -> sessions_module::SessionFuture<'a, SessionModelSelectionOutcome> {
        Box::pin(self.select_session_model(command))
    }

    fn select_session_model_cancellable<'a>(
        &'a self,
        command: ResolvedSessionModelSelection,
        cancellation: CancellationToken,
    ) -> sessions_module::SessionFuture<'a, SessionModelSelectionOutcome> {
        Box::pin(self.select_session_model_cancellable(command, cancellation))
    }

    fn session_permission<'a>(
        &'a self,
        command: SessionPermissionCommand,
    ) -> sessions_module::SessionFuture<'a, SessionPermissionOutcome> {
        Box::pin(self.session_permission(command))
    }

    fn session_thinking<'a>(
        &'a self,
        command: sessions_module::thinking::SessionThinkingCommand,
    ) -> sessions_module::SessionFuture<'a, sessions_module::thinking::SessionThinkingOutcome> {
        Box::pin(self.session_gateway.session_thinking(command))
    }
}

fn map_attachment(attachment: Attachment) -> Result<crate::session::protocol::ChatAttachment, ()> {
    crate::session::protocol::ChatAttachment::try_new(
        attachment.mime_type,
        attachment.file_name,
        attachment.content,
    )
    .map_err(|_| ())
}

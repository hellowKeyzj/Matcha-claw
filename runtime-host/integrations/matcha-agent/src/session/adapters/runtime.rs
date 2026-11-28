use super::{catalog, interaction, model::send_failure, model_selection, permission, thinking};
use crate::{
    client::Client,
    driver::MatchaRuntimeDriver,
    session::{
        model::{RunRecord, RunStatus, SessionId, SessionRecord, valid_agent_id, valid_uuid},
        projection::{parse_session_key, session_key},
        rpc::{self, Failure, FailureKind},
        runs,
    },
};
use runtime_directory::RuntimeDriverIdentity;
use serde_json::{Value, json};
use sessions_module::{
    SessionFuture, SessionOps,
    abort::{SessionAbortCommand, SessionAbortOutcome},
    approval::{
        PendingApprovalsCommand, PendingApprovalsOutcome, SessionApprovalCommand,
        SessionApprovalOutcome,
    },
    create::{SessionAdmission, SessionCreateCommand, SessionCreateOutcome, project_matcha_create},
    delete::{SessionDeleteCommand, SessionDeleteOutcome},
    model_selection::{
        MatchaSessionModelRuntimeCommand, ResolvedSessionModelSelection,
        SessionModelSelectionOutcome,
    },
    rename::{SessionRenameCommand, SessionRenameOutcome},
    send::{SessionSendCommand, SessionSendOutcome},
    session_catalog::{SessionCatalogCommand, SessionCatalogOutcome},
    session_history::{SessionHistoryCommand, SessionHistoryOutcome},
    session_permission::{SessionPermissionCommand, SessionPermissionOutcome},
    thinking::{SessionThinkingCommand, SessionThinkingOutcome},
    timeline,
};
use tokio_util::sync::CancellationToken;

impl SessionOps for MatchaRuntimeDriver {
    fn admission(&self) -> SessionAdmission {
        SessionAdmission::new(
            RuntimeDriverIdentity::matcha_agent().endpoint(),
            sessions_module::state::SessionProvider::MatchaAgent,
        )
    }
    fn prepare_observation(
        &self,
        request: sessions_module::SessionObservationRequest,
    ) -> Result<
        std::sync::Arc<dyn sessions_module::SessionObservation>,
        sessions_module::RuntimeOperationFailure,
    > {
        super::observation::prepare(self.session_handle(), self.renderer_events(), request)
    }
    fn agent_scoped_session_key(&self, agent: &str, id: &str) -> Option<String> {
        (valid_agent_id(agent) && SessionId::is_valid(id)).then(|| session_key(agent, id))
    }
    fn abort_session<'a>(
        &'a self,
        command: SessionAbortCommand,
    ) -> SessionFuture<'a, SessionAbortOutcome> {
        let client = self.native_client();
        Box::pin(async move { abort(&client, command).await })
    }
    fn create_session<'a>(
        &'a self,
        command: SessionCreateCommand,
        epoch: u64,
    ) -> SessionFuture<'a, SessionCreateOutcome> {
        let client = self.native_client();
        Box::pin(async move {
            if command.endpoint() != &RuntimeDriverIdentity::matcha_agent().endpoint()
                || parse_session_key(command.session_key())
                    != Some((command.agent_id(), command.endpoint_session_id()))
            {
                return SessionCreateOutcome::TargetRejected;
            }
            let Ok(id) = SessionId::try_new(command.endpoint_session_id().to_owned()) else {
                return SessionCreateOutcome::TargetRejected;
            };
            match crate::peer::session_create::create(&client, command.agent_id(), &id, None).await {
                Ok(record) => project_matcha_create(
                    command.session_key().to_owned(),
                    record.session_id.as_str().to_owned(),
                    Some(record.agent_id),
                    epoch,
                ),
                Err(error) => match error.kind() {
                    FailureKind::Rejected => SessionCreateOutcome::TargetRejected,
                    FailureKind::Unknown => SessionCreateOutcome::Unknown,
                    _ => SessionCreateOutcome::Unavailable,
                },
            }
        })
    }
    fn load_session_catalog<'a>(
        &'a self,
        command: SessionCatalogCommand,
    ) -> SessionFuture<'a, SessionCatalogOutcome> {
        let client = self.native_client();
        Box::pin(async move {
            let identity = RuntimeDriverIdentity::matcha_agent();
            if command.endpoint() != &identity.endpoint() {
                return SessionCatalogOutcome::Unavailable;
            }
            match catalog::load(&client, &identity).await {
                Ok(catalog) => SessionCatalogOutcome::Listed(catalog),
                Err(_) => SessionCatalogOutcome::Unavailable,
            }
        })
    }
    fn rename_session<'a>(
        &'a self,
        command: SessionRenameCommand,
    ) -> SessionFuture<'a, SessionRenameOutcome> {
        let client = self.native_client();
        Box::pin(async move {
            let result = async {
                if command.identity.validate().is_err()
                    || command.identity.endpoint
                        != sessions_module::state::SessionEndpoint::local(
                            sessions_module::state::SessionProvider::MatchaAgent,
                        )
                {
                    return Err(Failure::InvalidInput);
                }
                let (agent, id) = parse_session_key(&command.identity.session_key)
                    .ok_or(Failure::InvalidInput)?;
                if agent != command.identity.agent_id {
                    return Err(Failure::InvalidInput);
                }
                rpc::get(&client, id, Some(agent)).await?;
                let record: SessionRecord = rpc::decode(
                    rpc::call(
                        &client,
                        "sessions.rename",
                        json!({"sessionId":id,"title":command.label}),
                    )
                    .await?,
                )?;
                if !record.validate(id, Some(agent))
                    || record.title.as_deref() != Some(command.label.as_str())
                {
                    return Err(Failure::InvalidReadback);
                }
                Ok(())
            }
            .await;
            match result {
                Ok(()) => SessionRenameOutcome::Succeeded,
                Err(error) if error.kind() == FailureKind::Rejected => {
                    SessionRenameOutcome::TargetRejected
                }
                Err(_) => SessionRenameOutcome::Unknown,
            }
        })
    }
    fn delete_session<'a>(
        &'a self,
        command: SessionDeleteCommand,
    ) -> SessionFuture<'a, SessionDeleteOutcome> {
        let client = self.native_client();
        Box::pin(async move {
            use SessionDeleteOutcome::{Succeeded, TargetRejected, Unknown};

            if command.identity.validate().is_err()
                || command.identity.endpoint
                    != sessions_module::state::SessionEndpoint::local(
                        sessions_module::state::SessionProvider::MatchaAgent,
                    )
            {
                return TargetRejected;
            }
            let Some((agent, id)) = parse_session_key(&command.identity.session_key) else {
                return TargetRejected;
            };
            if agent != command.identity.agent_id {
                return TargetRejected;
            }
            let needs_close = match deletion_needs_close(&client, id, agent).await {
                Ok(needs_close) => needs_close,
                Err(error) if error.kind() == FailureKind::Rejected => return TargetRejected,
                Err(_) => return Unknown,
            };
            if needs_close {
                match rpc::call(&client, "sessions.close", json!({"sessionId":id})).await {
                    Ok(value) => {
                        let Ok(closed) = rpc::decode::<SessionRecord>(value) else {
                            return Unknown;
                        };
                        if !closed.validate(id, Some(agent)) || closed.status != "closed" {
                            return Unknown;
                        }
                    }
                    Err(error) if error.native_kind() == Some("session_deleting") => {}
                    Err(error) if error.is_not_found() => {
                        // A close failure is not itself an absence readback.
                        if !matches!(deletion_needs_close(&client, id, agent).await, Ok(false)) {
                            return Unknown;
                        }
                    }
                    Err(_) => return Unknown,
                }
            }
            match rpc::call(
                &client,
                "sessions.delete",
                json!({"sessionId":id,"expectedAgentId":agent}),
            )
            .await
            {
                Ok(receipt)
                    if receipt["sessionId"].as_str() == Some(id)
                        && receipt["deleted"] == true
                        && receipt["cleanupComplete"] == true
                        && receipt["scope"] == "session" =>
                {
                    Succeeded
                }
                Err(error)
                    if error.kind() == FailureKind::Rejected
                        && error
                            .data()
                            .and_then(|data| data.get("deleteStage"))
                            .is_none() =>
                {
                    TargetRejected
                }
                _ => Unknown,
            }
        })
    }
    fn send_session<'a>(
        &'a self,
        command: SessionSendCommand,
    ) -> SessionFuture<'a, SessionSendOutcome> {
        self.send_session_cancellable(command, CancellationToken::new())
    }
    fn send_session_cancellable<'a>(
        &'a self,
        command: SessionSendCommand,
        cancellation: CancellationToken,
    ) -> SessionFuture<'a, SessionSendOutcome> {
        let client = self.native_client();
        Box::pin(async move {
            if command.intent.is_some() {
                return SessionSendOutcome::Unsupported;
            }
            if cancellation.is_cancelled() {
                return SessionSendOutcome::Unavailable;
            }
            if let Some(context) = &command.execution_context {
                if !super::model::unsupported_budget(&context.budget).is_empty() {
                    return SessionSendOutcome::Unsupported;
                }
                if command.request_run_identity().is_none() {
                    return SessionSendOutcome::Rejected;
                }
            }
            let record = match rpc::bound(
                &client,
                &command.identity,
                command.endpoint_session_id.as_deref(),
            )
            .await
            {
                Ok(record) => record,
                Err(error) => return send_failure(error),
            };
            if command.expected_workspace.as_deref().is_some_and(|root| {
                !root.is_absolute() || root != std::path::Path::new(&record.cwd)
            }) {
                return SessionSendOutcome::Rejected;
            }
            let content = match super::model::content(&command) {
                Ok(content) => content,
                Err(outcome) => return outcome,
            };
            let mut params = json!({"sessionId":record.session_id.as_str(),"content":content});
            if let Some(request_id) = command.request_run_identity() {
                params["requestId"] = json!(request_id);
            }
            if let Some(context) = &command.execution_context {
                params["budget"] = super::model::native_budget(&context.budget);
            }
            if let Some(binding) = &command.team_tool_binding {
                params["teamToolBinding"] = json!(binding);
            }
            if let Some(receipt) = &command.system_provenance_receipt {
                params["systemProvenanceReceipt"] = json!(receipt);
            }
            let result = rpc::call_cancellable(&client, "runs.submit", params, &cancellation).await;
            match result {
                Ok(receipt) if command.request_run_identity().is_some() => {
                    let native: RunRecord = match rpc::decode(receipt) {
                        Ok(native) => native,
                        Err(_) => return SessionSendOutcome::Unknown,
                    };
                    if !native.validate(record.session_id.as_str())
                        || native.request_id.as_deref() != command.request_run_identity()
                        || native
                            .content_budget_digest
                            .as_deref()
                            .is_none_or(|digest| {
                                digest.len() != 64
                                    || !digest.bytes().all(|byte| byte.is_ascii_hexdigit())
                            })
                    {
                        return SessionSendOutcome::Unknown;
                    }
                    match native.status {
                        RunStatus::Queued => SessionSendOutcome::Queued {
                            run_id: native.run_id,
                        },
                        _ => SessionSendOutcome::Succeeded {
                            run_id: native.run_id,
                            status: if native.status.terminal() {
                                sessions_module::send::SessionSendStatus::Ok
                            } else {
                                sessions_module::send::SessionSendStatus::InFlight
                            },
                            goal: None,
                        },
                    }
                }
                Ok(receipt) => match (
                    receipt.get("sessionId").and_then(|v| v.as_str()),
                    receipt.get("runId").and_then(|v| v.as_str()),
                    receipt.get("status").and_then(|v| v.as_str()),
                ) {
                    (Some(id), Some(run), Some("queued"))
                        if id == record.session_id.as_str() && valid_uuid(run) =>
                    {
                        SessionSendOutcome::Queued {
                            run_id: run.to_owned(),
                        }
                    }
                    _ => SessionSendOutcome::Unknown,
                },
                Err(error) => send_failure(error),
            }
        })
    }
    fn unsupported_task_budget(
        &self,
        budget: &organization::TaskExecutionBudget,
    ) -> Vec<organization::TaskBudgetDimension> {
        super::model::unsupported_budget(budget)
    }
    fn read_session_run<'a>(
        &'a self,
        command: sessions_module::execution::SessionRunReadCommand,
    ) -> SessionFuture<'a, sessions_module::execution::SessionRunReadOutcome> {
        let client = self.native_client();
        Box::pin(async move {
            use sessions_module::execution::{
                SessionRunMeasurement, SessionRunReadOutcome as Outcome, SessionRunRecord,
                SessionRunSelector,
            };
            let record = match rpc::bound(
                &client,
                &command.identity,
                command.endpoint_session_id.as_deref(),
            )
            .await
            {
                Ok(record) => record,
                Err(error) => {
                    return match error.kind() {
                        FailureKind::Rejected => Outcome::Rejected,
                        FailureKind::Unknown => Outcome::Unknown,
                        _ => Outcome::Unavailable,
                    };
                }
            };
            let (method, params) = match &command.selector {
                SessionRunSelector::RequestId(id) => (
                    "runs.getByRequest",
                    json!({"sessionId":record.session_id.as_str(),"requestId":id}),
                ),
                SessionRunSelector::RunId(id) if valid_uuid(id) => {
                    ("runs.get", json!({"runId":id}))
                }
                _ => return Outcome::Rejected,
            };
            let value = match rpc::call(&client, method, params).await {
                Ok(value) if value.is_null() => return Outcome::NotFound,
                Ok(value) => value,
                Err(error) if error.is_not_found() => return Outcome::NotFound,
                Err(error) => {
                    return match error.kind() {
                        FailureKind::Rejected => Outcome::Rejected,
                        FailureKind::Unknown => Outcome::Unknown,
                        _ => Outcome::Unavailable,
                    };
                }
            };
            let native: RunRecord = match rpc::decode(value) {
                Ok(native) => native,
                Err(_) => return Outcome::Unknown,
            };
            if !native.validate(record.session_id.as_str())
                || match &command.selector {
                    SessionRunSelector::RequestId(id) => native.request_id.as_ref() != Some(id),
                    SessionRunSelector::RunId(id) => &native.run_id != id,
                }
            {
                return Outcome::Unknown;
            }
            let mut result = native.result.filter(|result| {
                result["session_id"].as_str() == Some(record.session_id.as_str())
                    && result["input_message_id"].as_str().is_some_and(valid_uuid)
                    && match result.get("request_message_id") {
                        Some(id) => id.as_str() == Some(native.message_id.as_str()),
                        None => {
                            result["input_message_id"].as_str() == Some(native.message_id.as_str())
                        }
                    }
            });
            let measurement = if native.status.terminal() {
                result
                    .as_mut()
                    .and_then(Value::as_object_mut)
                    .and_then(|result| result.remove("native_measurement"))
                    .and_then(|value| serde_json::from_value(value).ok())
                    .map(SessionRunMeasurement::Available)
                    .unwrap_or_default()
            } else {
                SessionRunMeasurement::Unavailable
            };
            let assistant_texts = result
                .filter(|result| {
                    native.status == RunStatus::Succeeded
                        && result["subtype"] == "success"
                        && result["is_error"] == false
                })
                .and_then(|mut result| result.as_object_mut()?.remove("result"))
                .and_then(|value| match value {
                    Value::String(text) if !text.is_empty() => Some(vec![text]),
                    _ => None,
                })
                .unwrap_or_default();
            Outcome::Found(SessionRunRecord {
                run_id: native.run_id,
                message_id: native.message_id,
                request_id: native.request_id,
                phase: native.status.phase(),
                measurement,
                assistant_texts,
            })
        })
    }
    fn read_execution_result<'a>(
        &'a self,
        command: sessions_module::execution::SessionRunReadCommand,
    ) -> SessionFuture<'a, Option<sessions_module::execution::SessionExecutionResult>> {
        Box::pin(async move {
            use sessions_module::execution::{
                SessionRunReadOutcome, SessionRunSelector, native_execution_result,
            };
            let SessionRunSelector::RunId(run_id) = command.selector.clone() else {
                return None;
            };
            let identity = command.identity.clone();
            match self.read_session_run(command).await {
                SessionRunReadOutcome::Found(record) => native_execution_result(identity, run_id, record),
                _ => None,
            }
        })
    }
    fn session_model_runtime_command_cancellable<'a>(
        &'a self,
        identity: &'a sessions_module::state::SessionIdentity,
        endpoint_session_id: Option<&'a str>,
        trace_id: Option<&'a str>,
        cancellation: CancellationToken,
    ) -> SessionFuture<'a, Result<Option<MatchaSessionModelRuntimeCommand>, SessionSendOutcome>>
    {
        let client = self.native_client();
        Box::pin(async move {
            model_selection::restore(
                &client,
                identity,
                endpoint_session_id,
                trace_id,
                &cancellation,
            )
            .await
        })
    }
    fn select_session_model<'a>(
        &'a self,
        command: ResolvedSessionModelSelection,
    ) -> SessionFuture<'a, SessionModelSelectionOutcome> {
        self.select_session_model_cancellable(command, CancellationToken::new())
    }
    fn select_session_model_cancellable<'a>(
        &'a self,
        command: ResolvedSessionModelSelection,
        cancellation: CancellationToken,
    ) -> SessionFuture<'a, SessionModelSelectionOutcome> {
        let client = self.native_client();
        Box::pin(async move { model_selection::select(&client, command, &cancellation).await })
    }
    fn load_session_history<'a>(
        &'a self,
        command: SessionHistoryCommand,
    ) -> SessionFuture<'a, SessionHistoryOutcome> {
        let client = self.native_client();
        Box::pin(async move { super::timeline::history(&client, command).await })
    }
    fn load_session_timeline<'a>(
        &'a self,
        command: timeline::Command,
        epoch: u64,
    ) -> SessionFuture<'a, timeline::Outcome> {
        let client = self.native_client();
        Box::pin(async move { super::timeline::load(&client, command, epoch).await })
    }
    fn load_session_content<'a>(
        &'a self,
        command: timeline::ContentCommand,
    ) -> SessionFuture<'a, timeline::ContentOutcome> {
        let client = self.native_client();
        Box::pin(async move { super::timeline::content(&client, command).await })
    }
    fn pending_approvals<'a>(
        &'a self,
        command: PendingApprovalsCommand,
    ) -> SessionFuture<'a, PendingApprovalsOutcome> {
        let client = self.native_client();
        Box::pin(async move { interaction::approvals(&client, command).await })
    }
    fn respond_to_approval<'a>(
        &'a self,
        command: SessionApprovalCommand,
    ) -> SessionFuture<'a, SessionApprovalOutcome> {
        let client = self.native_client();
        Box::pin(async move { interaction::approve(&client, command).await })
    }
    fn pending_questions<'a>(
        &'a self,
        command: sessions_module::question::PendingQuestionsCommand,
    ) -> SessionFuture<'a, sessions_module::question::PendingQuestionsOutcome> {
        let client = self.native_client();
        Box::pin(async move { interaction::questions(&client, command).await })
    }
    fn respond_to_question<'a>(
        &'a self,
        command: sessions_module::question::SessionQuestionCommand,
    ) -> SessionFuture<'a, sessions_module::question::SessionQuestionOutcome> {
        let client = self.native_client();
        Box::pin(async move { interaction::answer(&client, command).await })
    }
    fn session_permission<'a>(
        &'a self,
        command: SessionPermissionCommand,
    ) -> SessionFuture<'a, SessionPermissionOutcome> {
        let client = self.native_client();
        Box::pin(async move { permission::apply(&client, command).await })
    }
    fn session_thinking<'a>(
        &'a self,
        command: SessionThinkingCommand,
    ) -> SessionFuture<'a, SessionThinkingOutcome> {
        let client = self.native_client();
        Box::pin(async move { thinking::apply(&client, command).await })
    }
}

async fn deletion_needs_close(client: &Client, id: &str, agent: &str) -> Result<bool, Failure> {
    match rpc::get(client, id, Some(agent)).await {
        Ok(record) => Ok(record.status != "deleting"),
        // Neither absence nor the deletion fence proves cleanup. The native
        // delete still has to confirm it for this exact Agent and UUID.
        Err(error) if error.is_not_found() || error.native_kind() == Some("session_deleting") => {
            Ok(false)
        }
        Err(error) => Err(error),
    }
}

async fn abort(client: &Client, command: SessionAbortCommand) -> SessionAbortOutcome {
    let result = async {
        let record = rpc::bound(
            client,
            &command.identity,
            command.endpoint_session_id.as_deref(),
        )
        .await?;
        if command.approval_ids.is_some() {
            return Err(Failure::InvalidInput);
        }
        let selected = match command.run_id {
            Some(id) => {
                let run: RunRecord =
                    rpc::decode(rpc::call(client, "runs.get", json!({"runId":id})).await?)?;
                if run.run_id != id || !run.validate(record.session_id.as_str()) {
                    return Err(Failure::InvalidReadback);
                }
                vec![run]
            }
            None => runs::pending(client, record.session_id.as_str(), &CancellationToken::new())
                .await?
                .runs,
        };
        for run in selected.into_iter().filter(|run| !run.status.terminal()) {
            let returned: RunRecord =
                rpc::decode(rpc::call(client, "runs.cancel", json!({"runId":run.run_id})).await?)?;
            if !returned.validate(record.session_id.as_str())
                || returned.run_id != run.run_id
                || (!returned.status.terminal() && returned.status != RunStatus::CancelRequested)
            {
                return Err(Failure::InvalidReadback);
            }
        }
        Ok(())
    }
    .await;
    match result {
        Ok(()) => SessionAbortOutcome::Succeeded,
        Err(error) => match error.kind() {
            FailureKind::Rejected => SessionAbortOutcome::Rejected,
            FailureKind::Unknown => SessionAbortOutcome::Unknown,
            _ => SessionAbortOutcome::Unavailable,
        },
    }
}

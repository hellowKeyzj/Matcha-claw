use super::{interaction, model::send_failure, model_selection, permission, thinking};
use crate::{
    client::Client,
    driver::MatchaRuntimeDriver,
    session::{
        model::{RunRecord, RunStatus, SessionId, SessionRecord, valid_agent_id, valid_uuid},
        projection::parse_session_key,
        rpc::{self, Failure, FailureKind},
    },
};
use runtime_directory::RuntimeDriverIdentity;
use serde::Deserialize;
use serde_json::json;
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
    session_catalog::{
        SessionCatalog, SessionCatalogCommand, SessionCatalogEntry, SessionCatalogOutcome,
    },
    session_history::{SessionHistoryCommand, SessionHistoryOutcome},
    session_permission::{SessionPermissionCommand, SessionPermissionOutcome},
    thinking::{SessionThinkingCommand, SessionThinkingOutcome},
    timeline,
};
use std::collections::HashSet;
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
        (valid_agent_id(agent) && valid_uuid(id)).then(|| format!("matcha-agent:{agent}:{id}"))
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
            match records(&client).await {
                Ok(records) => {
                    SessionCatalogOutcome::Listed(SessionCatalog {
                        sessions: records
                            .into_iter()
                            .map(|record| {
                                SessionCatalogEntry {
                            endpoint: identity.endpoint(),
                            key: format!(
                                "matcha-agent:{}:{}",
                                record.agent_id,
                                record.session_id.as_str()
                            ),
                            agent_id: record.agent_id,
                            endpoint_session_id: record.session_id.as_str().to_owned(),
                            ownership: None,
                            label: record.title,
                            display_name: record.display_name,
                            model_state: record.model.as_deref().and_then(|model| {
                                sessions_module::state::SessionModelState::selected_from_ref(model)
                                    .ok()
                            }).map(|mut model| {
                                model.selection_id = record.model_selection_id;
                                model
                            }),
                            updated_at: Some(record.updated_at_ms),
                            preferred: Some(false),
                            protocol_id: Some(identity.protocol_id().to_owned()),
                            runtime_endpoint_id: Some(identity.endpoint_id()),
                        }
                            })
                            .collect(),
                    })
                }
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
                let record = match rpc::get(&client, id, Some(agent)).await {
                    Ok(record) => Some(record),
                    Err(error) if error.native_kind() == Some("session_deleting") => Some(
                        records(&client)
                            .await?
                            .into_iter()
                            .find(|record| {
                                record.session_id.as_str() == id && record.agent_id == agent
                            })
                            .ok_or(Failure::InvalidReadback)?,
                    ),
                    // A missing row is not proof of deletion. Only the Server's
                    // agent-bound, completed tombstone can acknowledge a lost reply.
                    Err(error) if error.is_not_found() => None,
                    Err(error) => return Err(error),
                };
                if record.is_some_and(|record| record.status != "deleting") {
                    let closed: SessionRecord = rpc::decode(
                        rpc::call(&client, "sessions.close", json!({"sessionId":id})).await?,
                    )?;
                    if !closed.validate(id, Some(agent)) || closed.status != "closed" {
                        return Err(Failure::InvalidReadback);
                    }
                }
                let receipt = rpc::call(
                    &client,
                    "sessions.delete",
                    json!({"sessionId":id,"expectedAgentId":agent}),
                )
                .await?;
                if receipt.get("sessionId").and_then(|v| v.as_str()) != Some(id)
                    || receipt.get("deleted").and_then(|v| v.as_bool()) != Some(true)
                    || receipt.get("cleanupComplete").and_then(|v| v.as_bool()) != Some(true)
                    || receipt.get("scope").and_then(|v| v.as_str()) != Some("session")
                {
                    return Err(Failure::InvalidReadback);
                }
                Ok(())
            }
            .await;
            match result {
                Ok(()) => SessionDeleteOutcome::Succeeded,
                Err(error) if error.kind() == FailureKind::Rejected => {
                    SessionDeleteOutcome::TargetRejected
                }
                Err(_) => SessionDeleteOutcome::Unknown,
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
            let result = native.result.as_ref().filter(|result| {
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
                    .and_then(|result| result.get("native_measurement"))
                    .cloned()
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
                .and_then(|result| result["result"].as_str())
                .filter(|text| !text.is_empty())
                .map(|text| vec![text.to_owned()])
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

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CatalogPage {
    sessions: Vec<SessionRecord>,
    next_before_session_id: Option<String>,
}
async fn records(client: &Client) -> Result<Vec<SessionRecord>, Failure> {
    let mut records = Vec::new();
    let mut prior_page_ids = HashSet::new();
    let mut before = None::<String>;
    loop {
        let mut params = json!({"limit":100});
        if let Some(before) = &before {
            params["beforeSessionId"] = json!(before);
        }
        let page: CatalogPage = rpc::decode(rpc::call(client, "sessions.list", params).await?)?;
        if page.sessions.iter().any(|record| {
            !record.validate(record.session_id.as_str(), None)
                || prior_page_ids.contains(&record.session_id)
        }) {
            return Err(Failure::InvalidReadback);
        }
        let next = page.next_before_session_id;
        if next.is_some()
            && (page
                .sessions
                .last()
                .map(|record| record.session_id.as_str())
                != next.as_deref()
                || next == before)
        {
            return Err(Failure::InvalidReadback);
        }
        // Only earlier pages participate in duplicate checks; same-page duplicates remain accepted.
        prior_page_ids.extend(page.sessions.iter().map(|record| record.session_id.clone()));
        records.extend(page.sessions);
        before = next;
        if before.is_none() {
            return Ok(records);
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct RunsPage {
    pub runs: Vec<RunRecord>,
    pub current_run: Option<RunRecord>,
    pub latest_seq: u64,
    pub next_before_run_id: Option<String>,
}
pub(super) async fn runs(
    client: &Client,
    id: &str,
    before: Option<&str>,
) -> Result<RunsPage, Failure> {
    let mut params = json!({"sessionId":id,"limit":100});
    if let Some(before) = before {
        params["beforeRunId"] = json!(before);
    }
    let value = rpc::call(client, "runs.list", params).await?;
    if value.get("currentRun").is_none() {
        return Err(Failure::InvalidReadback);
    }
    let page: RunsPage = rpc::decode(value)?;
    if page.latest_seq > sessions_module::state::MAX_SAFE_INTEGER
        || page.runs.len() > 100
        || page
            .current_run
            .as_ref()
            .is_some_and(|run| !run.validate(id))
        || page.runs.iter().enumerate().any(|(index, run)| {
            !run.validate(id)
                || page.runs[..index]
                    .iter()
                    .any(|prior| prior.run_id == run.run_id)
        })
        || (page.next_before_run_id.is_some()
            && (page.runs.last().map(|run| run.run_id.as_str())
                != page.next_before_run_id.as_deref()
                || page.next_before_run_id.as_deref() == before))
    {
        return Err(Failure::InvalidReadback);
    }
    Ok(page)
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
            None => {
                let mut selected = Vec::new();
                let mut before = None;
                loop {
                    let page = runs(client, record.session_id.as_str(), before.as_deref()).await?;
                    if page.runs.iter().any(|run| {
                        selected
                            .iter()
                            .any(|prior: &RunRecord| prior.run_id == run.run_id)
                    }) {
                        return Err(Failure::InvalidReadback);
                    }
                    selected.extend(page.runs);
                    before = page.next_before_run_id;
                    if before.is_none() {
                        break selected;
                    }
                }
            }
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

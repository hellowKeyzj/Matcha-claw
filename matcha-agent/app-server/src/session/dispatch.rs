use std::sync::Arc;

use serde::Deserialize;
use serde_json::{Value, json};
use tokio::sync::{Mutex, Notify};
use uuid::Uuid;

use crate::{config, rpc};

use super::{Execution, Session, Sessions, history, native, record, run, validate_uuid};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Create {
    agent_id: String,
    session_id: Option<String>,
    model: Option<String>,
    mode: Option<String>,
    cwd: Option<std::path::PathBuf>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct SessionKey {
    session_id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Get {
    session_id: String,
    #[serde(default)]
    history: bool,
    #[serde(default)]
    offset: usize,
    limit: Option<usize>,
    input_ids: Option<Vec<String>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct List {
    agent_id: Option<String>,
    limit: Option<usize>,
    before_session_id: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Fork {
    session_id: String,
    new_session_id: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Submit {
    session_id: String,
    content: Value,
    request_id: Option<String>,
    budget: Option<run::Budget>,
    world_investigation: Option<super::investigation::Envelope>,
    team_tool_binding: Option<crate::cli::protocol::TeamToolBinding>,
    system_provenance_receipt: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct RequestKey {
    session_id: String,
    request_id: String,
    expected_digest: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct ReleaseInvestigation {
    run_id: String,
    request_id: String,
    request_digest: String,
    correlation: super::investigation::Correlation,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct SettleInvestigation {
    run_id: String,
    request_id: String,
    request_digest: String,
    correlation: Option<super::investigation::Correlation>,
    settled_at_ms: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct RunKey {
    run_id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Runs {
    session_id: String,
    limit: Option<usize>,
    before_run_id: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Mode {
    session_id: String,
    mode: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Proactive {
    session_id: String,
    enabled: bool,
}

impl Sessions {
    async fn release_investigation(&self, input: ReleaseInvestigation) -> rpc::Result<Value> {
        let stored = record::get_run(&self.0.database, &input.run_id).await?;
        let world = stored.run.world_investigation.as_ref()
            .ok_or_else(|| super::investigation::denied("investigation_not_found"))?;
        if stored.run.request_id.as_deref() != Some(input.request_id.as_str())
            || world.request_digest != input.request_digest
            || world.correlation(&stored.run).as_ref() != Some(&input.correlation)
        {
            return Err(super::investigation::denied("investigation_release_identity_mismatch"));
        }
        if world.dispatch_state == "released" { return rpc::value(stored.run); }
        if stored.run.status.terminal() || stored.run.cancel_requested_at_ms.is_some()
            || rpc::now_ms() >= world.deadline_ms
        {
            return Err(super::investigation::denied("investigation_release_inactive"));
        }
        let session = self.session(&stored.run.session_id).await?;
        let mut execution = session.data.lock().await;
        let active = execution.active.as_ref().filter(|active| active.record.run.run_id == input.run_id)
            .ok_or_else(|| super::investigation::denied("investigation_not_prepared"))?;
        if execution.closing || active.record.run.cancel_requested_at_ms.is_some()
            || execution.storage_fault.is_some()
        {
            return Err(super::investigation::denied("investigation_release_inactive"));
        }
        let mut updated = active.record.clone();
        let world = updated.run.world_investigation.as_mut().ok_or_else(|| super::investigation::denied("investigation_not_found"))?;
        if rpc::now_ms() >= world.deadline_ms || world.request_digest != input.request_digest
            || world.native_attempt_id.as_deref() != Some(input.correlation.native_attempt_id.as_str())
            || world.native_instance_id.as_deref() != Some(input.correlation.native_instance_id.as_str())
        { return Err(super::investigation::denied("investigation_release_inactive")); }
        if world.dispatch_state != "released" {
            if world.dispatch_state != "held" { return Err(super::investigation::denied("investigation_release_state_invalid")); }
            world.dispatch_state = "released".into();
            self.save_run_locked(&mut execution, &updated).await?;
            execution.active.as_mut().expect("locked active Run").record = updated.clone();
        }
        session.changed.notify_waiters();
        session.wake.notify_one();
        rpc::value(updated.run)
    }

    async fn settle_investigation(&self, input: SettleInvestigation) -> rpc::Result<Value> {
        let stored = record::get_run(&self.0.database, &input.run_id).await?;
        let session = self.stored_session(&stored.run.session_id).await?;
        let mut execution = session.data.lock().await;
        let mut stored = record::get_run(&self.0.database, &input.run_id).await?;
        let world = stored.run.world_investigation.as_ref()
            .ok_or_else(|| super::investigation::denied("investigation_not_found"))?;
        if stored.run.request_id.as_deref() != Some(input.request_id.as_str())
            || world.request_digest != input.request_digest
            || super::investigation::request_digest(&world.accepted_params)? != input.request_digest
            || world.accepted_params["sessionId"].as_str() != Some(stored.run.session_id.as_str())
            || world.accepted_params["requestId"].as_str() != Some(input.request_id.as_str())
            || stored.run.content_budget_digest.as_deref() != Some(run::content_budget_digest(&world.accepted_params["content"], &None)?.as_str())
            || match input.correlation.as_ref() {
                Some(correlation) => world.correlation(&stored.run).as_ref() != Some(correlation),
                None => world.input_delivery != "not_started" || !world.io.is_empty() || world.correlation(&stored.run).is_some(),
            }
        {
            return Err(super::investigation::denied("investigation_settle_identity_mismatch"));
        }
        if world.settled_at_ms.is_some() { return rpc::value(stored.run); }
        let receipt = world.receipt.as_ref().ok_or_else(|| super::investigation::denied("investigation_terminal_unconfirmed"))?;
        if !stored.run.status.terminal() || receipt["childrenJoined"] != true || receipt["pendingIo"] != "0"
            || receipt["nativeStopped"] != true || receipt["ownershipConfirmed"] != true
            || input.settled_at_ms < stored.run.finished_at_ms.unwrap_or(u64::MAX)
            || input.settled_at_ms > rpc::now_ms()
        {
            return Err(super::investigation::denied("investigation_terminal_unconfirmed"));
        }
        stored.run.world_investigation.as_mut().expect("World Run checked").settled_at_ms = Some(input.settled_at_ms);
        self.save_run_locked(&mut execution, &stored).await?;
        session.changed.notify_waiters();
        rpc::value(stored.run)
    }

    pub async fn dispatch(&self, method: &str, params: Value) -> rpc::Result<Value> {
        match method {
            "sessions.create" => self.create(rpc::params(params)?, None).await,
            "sessions.list" => self.list(rpc::params(params)?).await,
            "sessions.get" => self.get(rpc::params(params)?).await,
            "sessions.rename" => self.rename(rpc::params(params)?).await,
            "sessions.delete" => self.delete(rpc::params(params)?).await,
            "sessions.retire" => self.retire(rpc::params(params)?).await,
            "sessions.native" => {
                let input: SessionKey = rpc::params(params)?;
                self.native_snapshot(&input.session_id).await
            }
            "sessions.close" => {
                let input: SessionKey = rpc::params(params)?;
                let session = self.session(&input.session_id).await?;
                let owner = self.clone();
                tokio::spawn(async move {
                    owner.close_execution(session.clone(), true).await?;
                    Ok(session.record().view())
                })
                .await
                .map_err(|_| {
                    rpc::Error::new(
                        -32006,
                        "session_close_unknown",
                        "Session cleanup could not be confirmed",
                    )
                })?
            }
            "sessions.resume" => {
                let input: SessionKey = rpc::params(params)?;
                let owner = self.clone();
                tokio::spawn(async move { owner.resume(&input.session_id).await })
                    .await
                    .map_err(|error| {
                        rpc::Error::new(
                            -32006,
                            "session_resume_unknown",
                            "Session resume could not be confirmed",
                        )
                        .with_source(error)
                    })?
            }
            "sessions.fork" => self.fork(rpc::params(params)?).await,
            "sessions.setModel" => self.set_model(rpc::params(params)?).await,
            "sessions.setMode" => {
                let input: Mode = rpc::params(params)?;
                let owner = self.clone();
                tokio::spawn(async move { owner.set_mode(&input.session_id, &input.mode).await })
                    .await
                    .map_err(|error| {
                        rpc::Error::new(-32006, "selection_outcome_unknown", "Session permission mode selection could not be confirmed")
                            .with_source(error)
                    })?
            }
            "sessions.thinking.get" => {
                let input: SessionKey = rpc::params(params)?;
                self.get_thinking(&input.session_id).await
            }
            "sessions.thinking.set" => self.set_thinking(rpc::params(params)?).await,
            "sessions.setProactive" => {
                let input: Proactive = rpc::params(params)?;
                let owner = self.clone();
                tokio::spawn(async move { owner.set_proactive(input).await })
                    .await
                    .map_err(|error| {
                        rpc::Error::new(
                            -32006,
                            "proactive_control_unknown",
                            "The proactive control outcome could not be confirmed",
                        )
                        .with_source(error)
                    })?
            }
            "runs.submit" => {
                let world_request_digest = if params.get("worldInvestigation").is_some_and(|value| !value.is_null()) {
                    Some(super::investigation::request_digest(&params)?)
                } else {
                    None
                };
                let original_params = world_request_digest.as_ref().map(|_| params.clone());
                let input: Submit = rpc::params(params)?;
                let exact = input.request_id.is_some() || input.budget.is_some() || input.world_investigation.is_some() || input.team_tool_binding.is_some() || input.system_provenance_receipt.is_some();
                let run = self
                    .submit_run(
                        &input.session_id,
                        input.content,
                        input.request_id,
                        input.budget,
                        input.world_investigation,
                        world_request_digest,
                        original_params,
                        input.team_tool_binding,
                        input.system_provenance_receipt,
                    )
                    .await?;
                let run = self.prepared_investigation(run).await?;
                if exact {
                    rpc::value(run)
                } else {
                    Ok(
                        json!({ "sessionId": input.session_id, "runId": run.run_id, "status": run.status }),
                    )
                }
            }
            "runs.releaseInvestigation" => {
                let input: ReleaseInvestigation = rpc::params(params)?;
                let owner = self.clone();
                tokio::spawn(async move { owner.release_investigation(input).await })
                    .await.map_err(|_| rpc::Error::new(-32006, "investigation_release_unknown", "World release could not be confirmed"))?
            }
            "runs.settleInvestigation" => {
                let input: SettleInvestigation = rpc::params(params)?;
                let owner = self.clone();
                tokio::spawn(async move { owner.settle_investigation(input).await })
                    .await.map_err(|_| rpc::Error::new(-32006, "investigation_settle_unknown", "World settlement could not be confirmed"))?
            }
            "runs.getByRequest" => {
                let input: RequestKey = rpc::params(params)?;
                validate_uuid(&input.session_id)?;
                run::validate_request_id(&input.request_id)?;
                let existing = record::get_run_by_request(
                    &self.0.database,
                    &input.session_id,
                    &input.request_id,
                )
                .await?;
                if let (Some(expected), Some(existing)) = (&input.expected_digest, &existing) {
                    if existing.run.world_investigation.as_ref().map(|world| world.request_digest.as_str()) != Some(expected.as_str()) {
                        return Err(super::investigation::denied("investigation_request_digest_mismatch"));
                    }
                }
                rpc::value(existing.map(|record| record.run))
            }
            "runs.get" => {
                let input: RunKey = rpc::params(params)?;
                validate_uuid(&input.run_id)?;
                rpc::value(record::get_run(&self.0.database, &input.run_id).await?.run)
            }
            "runs.list" => self.list_runs(rpc::params(params)?).await,
            "runs.cancel" => {
                let input: RunKey = rpc::params(params)?;
                let owner = self.clone();
                tokio::spawn(async move { owner.cancel(&input.run_id).await })
                    .await
                    .map_err(|_| {
                        rpc::Error::new(
                            -32006,
                            "run_cancel_unknown",
                            "The cancellation outcome could not be confirmed",
                        )
                    })?
            }
            _ => Err(rpc::Error::method(method)),
        }
    }

    async fn create(&self, input: Create, forked_from: Option<String>) -> rpc::Result<Value> {
        self.accepting()?;
        config::validate_id(&input.agent_id)?;
        if let Some(model) = &input.model {
            selection(model, "model")?;
        }
        if let Some(mode) = &input.mode {
            validate_mode(mode)?;
        }
        let session_id = input
            .session_id
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        validate_uuid(&session_id)?;
        let owner = self.clone();
        tokio::spawn(async move {
            let _guard = owner.agent_admission(&input.agent_id).await;
            let _registration = owner.registration_guard(&session_id).await;
            owner.accepting()?;
            if !owner
                .0
                .config
                .snapshot()
                .await
                .agents
                .contains_key(&input.agent_id)
            {
                return Err(rpc::Error::not_found("Agent"));
            }
            let requested = input
                .cwd
                .as_ref()
                .cloned()
                .unwrap_or(owner.0.config.paths().workspace(&input.agent_id)?);
            let workspace = crate::workspace::session_directory(
                owner.0.config.paths(),
                &input.agent_id,
                &requested,
            )
            .await?;
            if let Some(existing) = owner.0.sessions.read().await.get(&session_id).cloned() {
                let record = existing.record();
                if record.agent_id != input.agent_id {
                    return Err(rpc::Error::conflict(
                        "session_agent_mismatch",
                        "This session identity belongs to another Agent",
                    ));
                }
                existing.mutable()?;
                if record.workspace != workspace {
                    return Err(rpc::Error::conflict(
                        "session_cwd_mismatch",
                        "This Session identity is already bound to another execution directory",
                    ));
                }
                return Ok(record.view());
            }
            record::assert_not_deleted(&owner.0.database, &session_id).await?;
            let source = if let Some(source_id) = &forked_from {
                let source = owner.session(source_id).await?;
                let _execution = source.data.lock().await;
                source.mutable()?;
                let record = source.record();
                if record.agent_id != input.agent_id || record.workspace != workspace {
                    return Err(rpc::Error::conflict(
                        "session_fork_cwd_mismatch",
                        "A fork must inherit its source Agent and execution directory",
                    ));
                }
                Some(record)
            } else {
                None
            };
            let now = rpc::now_ms();
            let record = record::Record {
                session_id: session_id.clone(),
                agent_id: input.agent_id.clone(),
                status: record::Status::Open,
                created_at_ms: now,
                updated_at_ms: now,
                model: input.model,
                mode: input.mode,
                effort: source.as_ref().and_then(|record| record.effort),
                title: None,
                title_attempted: false,
                native_title: Some(super::title::Projection::default()),
                provider_id: source
                    .as_ref()
                    .and_then(|record| record.provider_id.clone()),
                model_selection_id: source
                    .as_ref()
                    .and_then(|record| record.model_selection_id.clone()),
                provider_fingerprint: source
                    .as_ref()
                    .and_then(|record| record.provider_fingerprint.clone()),
                native_cleanup_failed: false,
                forked_from,
                native_started: false,
                workspace,
                runtime: owner.0.config.paths().runtime(&input.agent_id)?,
                transcript: None,
            };
            record::save_session(&owner.0.database, &record).await?;
            let result = record.view();
            let session = Arc::new(Session {
                committed: super::Committed::new(Arc::new(record)),
                deleting: std::sync::atomic::AtomicBool::new(false),
                data: Mutex::new(Execution {
                    title_attempted: false,
                    cleanup_failed: false,
                    record_unknown: None,
                    queue: Default::default(),
                    active: None,
                    cli: None,
                    native: native::Snapshot::default(),
                    idle: super::idle::Idle::Dormant,
                    launching: false,
                    launch_error: None,
                    selecting_provider: None,
                    sending: false,
                    closing: false,
                    consuming: false,
                    cancel_in_flight: false,
                    storage_fault: None,
                    run_storage_unknown: None,
                }),
                wake: Notify::new(),
                changed: Notify::new(),
                executor: Mutex::new(None),
                consumer: Mutex::new(None),
                close_guard: Mutex::new(()),
                stopped: tokio_util::sync::CancellationToken::new(),
            });
            let mut sessions = owner.0.sessions.write().await;
            if sessions.get(&session_id).is_some() {
                return Err(rpc::Error::conflict(
                    "session_identity_in_use",
                    "This session identity was created concurrently",
                ));
            }
            sessions.insert(session_id, now, input.agent_id, session.clone());
            drop(sessions);
            owner.start_executor(session).await;
            Ok(result)
        })
        .await
        .map_err(|_| {
            rpc::Error::new(
                -32006,
                "session_creation_unknown",
                "Session creation could not be confirmed",
            )
        })?
    }

    async fn list(&self, input: List) -> rpc::Result<Value> {
        if let Some(agent_id) = &input.agent_id {
            config::validate_id(agent_id)?;
        }
        if let Some(id) = &input.before_session_id {
            validate_uuid(id)?;
        }
        let limit = input.limit.unwrap_or(100);
        let mut sessions = self.0.sessions.read().await.page(
            input.agent_id.as_deref(),
            input.before_session_id.as_deref(),
            limit.saturating_add(1),
        )?;
        let more = sessions.len() > limit;
        sessions.truncate(limit);
        let mut selected = Vec::with_capacity(sessions.len());
        for session in sessions {
            selected.push(session.record());
        }
        self.hydrate_titles(&mut selected).await;
        let next = if more {
            selected.last().map(|record| record.session_id.clone())
        } else {
            None
        };
        Ok(
            json!({ "sessions": selected.iter().map(|record| record.view()).collect::<Vec<_>>(), "nextBeforeSessionId": next }),
        )
    }

    async fn get(&self, input: Get) -> rpc::Result<Value> {
        if let Some(input_ids) = &input.input_ids {
            if !input.history || input_ids.len() > 50 {
                return Err(rpc::Error::invalid(
                    "inputIds requires history and at most 50 unique requestIds",
                ));
            }
            let mut unique = std::collections::HashSet::new();
            for input_id in input_ids {
                run::validate_request_id(input_id)?;
                if !unique.insert(input_id) {
                    return Err(rpc::Error::invalid(
                        "inputIds must contain unique requestIds",
                    ));
                }
            }
        }
        let session = self.session(&input.session_id).await?;
        let mut record = session.record();
        self.hydrate_titles(std::slice::from_mut(&mut record)).await;
        if !input.history {
            return Ok(session.readable_record()?.view());
        }
        // Preserve the native-history/delete boundary without putting catalog reads on this lock.
        let _execution = session.data.lock().await;
        session.mutable()?;
        let record = session.record();
        let mut result = record.view();
        result["history"] = history::read(
            &self.0.database,
            &record.runtime,
            &record.workspace,
            &record.session_id,
            input.offset,
            input.limit.unwrap_or(80),
            input.input_ids.as_deref(),
        )
        .await?;
        Ok(result)
    }

    async fn resume(&self, session_id: &str) -> rpc::Result<Value> {
        self.accepting()?;
        let session = self.session(session_id).await?;
        let agent_id = session.record().agent_id.clone();
        let (_guard, _operation) = self.session_admission(&session, &agent_id).await;
        self.accepting()?;
        if !self
            .0
            .config
            .snapshot()
            .await
            .agents
            .contains_key(&agent_id)
        {
            return Err(rpc::Error::not_found("Agent"));
        }
        let mut execution = session.data.lock().await;
        session.mutable()?;
        if execution.cleanup_failed || session.record().native_cleanup_failed {
            return Err(rpc::Error::conflict(
                "native_cleanup_unconfirmed",
                "The previous CLI instance cleanup was not confirmed",
            ));
        }
        if execution.closing
            || execution.idle.handing_off()
            || execution.launching
            || execution.sending
        {
            return Err(rpc::Error::conflict(
                "session_transition_in_progress",
                "Wait for session cleanup or startup to finish",
            ));
        }
        if session.record().status == record::Status::Open {
            return Ok(session.record().view());
        }
        let mut resumed = (*session.record()).clone();
        if resumed.native_started {
            resumed.transcript =
                history::locate(&resumed.runtime, &resumed.workspace, session_id).await?;
            if resumed.transcript.is_none() {
                return Err(rpc::Error::not_found("Native transcript"));
            }
        }
        resumed.status = record::Status::Open;
        resumed.updated_at_ms = rpc::now_ms();
        session.commit(&self.0.database, &mut execution, resumed).await?;
        Ok(session.record().view())
    }

    async fn fork(&self, input: Fork) -> rpc::Result<Value> {
        self.accepting()?;
        let source = self.session(&input.session_id).await?;
        let agent_id = source.record().agent_id.clone();
        let (guard, _operation) = self.session_admission(&source, &agent_id).await;
        let execution = source.data.lock().await;
        source.mutable()?;
        let record = source.record();
        if execution.cleanup_failed || record.native_cleanup_failed {
            return Err(rpc::Error::conflict(
                "native_cleanup_unconfirmed",
                "The previous CLI instance cleanup was not confirmed",
            ));
        }
        if execution.active.is_some()
            || execution.launching
            || execution.sending
            || !execution.queue.is_empty()
            || execution.native.busy
            || execution.closing
            || execution.idle.handing_off()
        {
            return Err(rpc::Error::conflict(
                "session_busy",
                "Fork only after the native session is idle",
            ));
        }
        let path = history::locate(
            &record.runtime,
            &record.workspace,
            &input.session_id,
        )
        .await?;
        if path.is_none() {
            return Err(rpc::Error::not_found("Native transcript"));
        }
        let create = Create {
            agent_id,
            session_id: input.new_session_id,
            model: record.model.clone(),
            mode: record.mode.clone(),
            cwd: Some(record.workspace.clone()),
        };
        if create.session_id.as_deref() == Some(input.session_id.as_str()) {
            return Err(rpc::Error::invalid("Fork requires a new session identity"));
        }
        drop(execution);
        drop(_operation);
        drop(guard);
        self.create(create, Some(input.session_id)).await
    }

    async fn set_proactive(&self, input: Proactive) -> rpc::Result<Value> {
        let session = self
            .session(&input.session_id)
            .await
            .map_err(super::not_sent)?;
        let agent_id = session.record().agent_id.clone();
        let (guard, _operation) = self.session_admission(&session, &agent_id).await;
        self.accepting().map_err(super::not_sent)?;
        let (control, previous) = {
            let mut execution = session.data.lock().await;
            session.mutable().map_err(super::not_sent)?;
            if execution.closing || execution.idle.handing_off() {
                return Err(super::not_sent(rpc::Error::conflict(
                    "session_closing",
                    "Session cleanup is in progress",
                )));
            }
            let control = execution
                .cli
                .as_ref()
                .ok_or_else(|| {
                    super::not_sent(rpc::Error::unavailable(
                        "native_instance_absent",
                        "This session has no live CLI instance",
                    ))
                })?
                .admit()?;
            let previous = execution.native.proactive;
            execution.native.proactive = native::Proactive::OutcomeUnknown;
            if let Some(active) = execution.active.as_mut() {
                active.ownership_ambiguous = true;
            }
            (control, previous)
        };
        drop(guard);
        let instance_id = control.instance_id();
        let response = control
            .request(json!({ "subtype": "set_proactive", "enabled": input.enabled }))
            .await;
        let mut execution = session.data.lock().await;
        let same_instance = execution
            .cli
            .as_ref()
            .is_some_and(|cli| cli.instance_id() == instance_id);
        match response {
            Ok(_) => {
                if !same_instance {
                    return Err(rpc::Error::new(
                        -32006,
                        "proactive_instance_changed",
                        "The acknowledged CLI instance is no longer current",
                    )
                    .with_data(json!({ "nativeAcknowledged": true, "instanceId": instance_id })));
                }
                execution.native.proactive = if input.enabled {
                    native::Proactive::Enabled
                } else {
                    native::Proactive::Disabled
                };
                Ok(
                    json!({ "sessionId": input.session_id, "instanceId": instance_id, "enabled": input.enabled, "nativeAcknowledged": true }),
                )
            }
            Err(error) => {
                if same_instance
                    && error
                        .data
                        .as_ref()
                        .and_then(|data| data.get("delivery"))
                        .and_then(Value::as_str)
                        == Some("notSent")
                {
                    execution.native.proactive = previous;
                }
                Err(error)
            }
        }
    }

    async fn set_mode(&self, session_id: &str, selected: &str) -> rpc::Result<Value> {
        selection(selected, "mode")?;
        validate_mode(selected)?;
        let session = self.session(session_id).await?;
        let agent_id = session.record().agent_id.clone();
        let (guard, _operation) = self.session_admission(&session, &agent_id).await;
        self.accepting()?;
        let (cli, control) = {
            let mut execution = session.data.lock().await;
            session.mutable()?;
            if execution.closing
                || execution.idle.handing_off()
                || execution.launching
                || execution.sending
            {
                return Err(super::not_sent(rpc::Error::conflict(
                    "session_transition_in_progress",
                    "Wait for session startup or cleanup",
                )));
            }
            execution.idle.activity();
            session.wake.notify_one();
            (
                execution.cli.clone(),
                execution
                    .cli
                    .as_ref()
                    .map(crate::cli::Cli::admit)
                    .transpose()?,
            )
        };
        drop(guard);
        let response = if let Some(control) = &control {
            Some(
                control
                    .request(json!({ "subtype": "set_permission_mode", "mode": selected }))
                    .await?,
            )
        } else {
            None
        };
        self.accepting()?;
        let mut execution = session.data.lock().await;
        session.mutable()?;
        if execution.closing {
            return Err(rpc::Error::new(
                -32006,
                "selection_instance_changed",
                "The Session closed before its setting could be confirmed",
            ).with_data(json!({ "nativeAcknowledged": response.is_some() })));
        }
        if let Some(cli) = &cli
            && !execution
                .cli
                .as_ref()
                .is_some_and(|current| current.instance_id() == cli.instance_id())
        {
            return Err(rpc::Error::new(
                -32006,
                "selection_instance_changed",
                "Native acknowledgement belongs to an instance that has since exited",
            )
            .with_data(json!({ "nativeAcknowledged": true })));
        }
        let mut updated = (*session.record()).clone();
        session.mutable()?;
        updated.mode = Some(selected.to_owned());
        updated.updated_at_ms = rpc::now_ms();
        session.commit(&self.0.database, &mut execution, updated)
            .await
            .map_err(|error| {
                error.with_data(json!({ "nativeAcknowledged": response.is_some() }))
            })?;
        Ok(
            json!({ "session": session.record().view(), "applied": response.is_some(), "response": response }),
        )
    }

    async fn list_runs(&self, input: Runs) -> rpc::Result<Value> {
        self.session(&input.session_id).await?;
        if let Some(cursor) = &input.before_run_id {
            validate_uuid(cursor)?;
        }
        rpc::value(
            record::list_runs(
                &self.0.database,
                &input.session_id,
                input.before_run_id.as_deref(),
                input.limit.unwrap_or(100),
            )
            .await?,
        )
    }

    async fn cancel(&self, run_id: &str) -> rpc::Result<Value> {
        validate_uuid(run_id)?;
        let record = record::get_run(&self.0.database, run_id).await?;
        if record.run.status.terminal() {
            return rpc::value(record.run);
        }
        let session = self.session(&record.run.session_id).await?;
        let mut execution = session.data.lock().await;
        session.mutable()?;
        execution.idle.activity();
        session.wake.notify_one();
        if let Some(index) = execution
            .queue
            .iter()
            .position(|queued| queued.run.run_id == run_id)
        {
            let mut cancelled = execution.queue[index].clone();
            cancelled.finish(run::Status::Cancelled, "cancelled_before_send", None);
            self.save_run_locked(&mut execution, &cancelled).await?;
            execution.queue.remove(index);
            session.changed.notify_waiters();
            return rpc::value(cancelled.run);
        }
        let cli = execution.cli.clone();
        let control = execution
            .cli
            .as_ref()
            .map(crate::cli::Cli::admit)
            .transpose()?;
        let Some(active) = execution
            .active
            .as_mut()
            .filter(|active| active.record.run.run_id == run_id)
        else {
            drop(execution);
            return rpc::value(record::get_run(&self.0.database, run_id).await?.run);
        };
        if active.record.run.cancel_requested_at_ms.is_some() {
            return rpc::value(&active.record.run);
        }
        let mut requested = active.record.clone();
        requested.run.status = run::Status::CancelRequested;
        requested.run.cancel_requested_at_ms = Some(rpc::now_ms());
        self.save_run_locked(&mut execution, &requested).await?;
        let active = execution.active.as_mut().expect("active run checked");
        active.record = requested;
        let result = rpc::value(&active.record.run)?;
        if !active.input_started {
            session.changed.notify_waiters();
            return Ok(result);
        }
        let Some(cli) = cli else {
            return Ok(result);
        };
        execution.cancel_in_flight = true;
        drop(execution);
        // Bind this interrupt to the accepted input and instance. Wait only for the
        // prompt write, never for model execution or approval completion.
        let send = loop {
            let changed = session.changed.notified();
            tokio::pin!(changed);
            changed.as_mut().enable();
            let execution = session.data.lock().await;
            if !execution
                .cli
                .as_ref()
                .is_some_and(|current| current.instance_id() == cli.instance_id())
                || !execution
                    .active
                    .as_ref()
                    .is_some_and(|active| active.record.run.run_id == run_id)
            {
                break false;
            }
            if !execution.sending {
                break true;
            }
            drop(execution);
            changed.await;
        };
        let response = if send {
            control
                .as_ref()
                .expect("CLI control admission")
                .request(json!({ "subtype": "interrupt" }))
                .await
                .map(|_| ())
        } else {
            Ok(())
        };
        session.data.lock().await.cancel_in_flight = false;
        session.changed.notify_waiters();
        session.wake.notify_one();
        response.map_err(|error| {
            error.with_data(json!({ "runId": run_id, "cancelRequested": true }))
        })?;
        Ok(result)
    }
}

pub(super) fn selection(value: &str, field: &str) -> rpc::Result<()> {
    if value.trim().is_empty() || value.contains(['\0', '\n', '\r']) {
        return Err(rpc::Error::invalid(format!(
            "{field} must be nonempty and single-line"
        )));
    }
    Ok(())
}

fn validate_mode(mode: &str) -> rpc::Result<()> {
    if !matches!(
        mode,
        "default" | "acceptEdits" | "bypassPermissions" | "plan" | "dontAsk" | "auto"
    ) {
        return Err(rpc::Error::invalid("Unknown native permission mode"));
    }
    Ok(())
}

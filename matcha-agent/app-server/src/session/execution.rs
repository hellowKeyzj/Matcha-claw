use std::sync::{Arc, atomic::Ordering};

use crate::{cli::Cli, rpc};
use serde_json::{Value, json};

use super::{Session, Sessions, combined, native, record, run};

impl Sessions {
    pub(super) async fn start_executor(&self, session: Arc<Session>) {
        let owner = self.clone();
        let executing = session.clone();
        let task = tokio::spawn(async move {
            let budget_owner = owner.clone();
            let budget_session = executing.clone();
            let budget_stop = tokio_util::sync::CancellationToken::new();
            let stopping_budget = budget_stop.clone();
            let budget = async move {
                loop {
                    let changed = budget_session.changed.notified();
                    tokio::pin!(changed);
                    changed.as_mut().enable();
                    let deadline = {
                        let execution = budget_session.data.lock().await;
                        let active = execution.active.as_ref().filter(|active| !active.budget_expired)
                            .and_then(|active| active.deadline);
                        execution.queue.iter().filter_map(|queued| queued.run.world_investigation.as_ref()
                            .map(|world| tokio::time::Instant::now() + std::time::Duration::from_millis(
                                world.deadline_ms.saturating_sub(rpc::now_ms()))))
                            .chain(active).min()
                    };
                    tokio::select! {
                        _ = budget_session.stopped.cancelled() => break,
                        _ = stopping_budget.cancelled() => break,
                        _ = changed => continue,
                        _ = async {
                            match deadline {
                                Some(deadline) => tokio::time::sleep_until(deadline).await,
                                None => std::future::pending::<()>().await,
                            }
                        } => {}
                    }
                    if let Err(error) = budget_owner
                        .expire_budget(&budget_session, &stopping_budget)
                        .await
                    {
                        budget_owner.execution_fault(&budget_session, error).await;
                    }
                }
            };
            let executor = async {
                loop {
                    let (deadline, activity) = {
                        let mut execution = executing.data.lock().await;
                        let activity = execution.cli.as_ref().map(Cli::activity);
                        (execution.idle_deadline(&executing.record()), activity)
                    };
                    let sleep = tokio::select! {
                        _ = executing.stopped.cancelled() => break,
                        _ = executing.wake.notified() => false,
                        _ = async {
                            match activity {
                                Some(mut activity) => { let _ = activity.changed().await; }
                                None => std::future::pending::<()>().await,
                            }
                        } => false,
                        _ = async {
                            match deadline {
                                Some(deadline) => tokio::time::sleep_until(deadline).await,
                                None => std::future::pending::<()>().await,
                            }
                        } => true,
                    };
                    if owner.0.shutdown.load(Ordering::Acquire) {
                        break;
                    }
                    if sleep {
                        owner.sleep_instance(executing.clone()).await;
                    }
                    if let Err(error) = owner.advance(executing.clone()).await {
                        owner.execution_fault(&executing, error).await;
                    }
                }
            };
            tokio::pin!(executor);
            tokio::pin!(budget);
            tokio::select! {
                _ = &mut executor => { budget_stop.cancel(); budget.await; },
                _ = &mut budget => executor.await,
            }
        });
        *session.executor.lock().await = Some(task);
    }

    async fn advance(&self, session: Arc<Session>) -> rpc::Result<()> {
        let agent_id = session.record().agent_id.clone();
        let (admission, operation) = tokio::select! {
            _ = session.stopped.cancelled() => return Ok(()),
            admission = self.session_admission(&session, &agent_id) => admission,
        };
        let config = self.0.config.snapshot().await;
        let mut execution = session.data.lock().await;
        if execution.closing
            || execution.idle.handing_off()
            || execution.launching
            || (execution.consuming && execution.cli.is_none())
            || session.mutable().is_err()
            || session.record().status != record::Status::Open
            || execution.cleanup_failed
            || session.record().native_cleanup_failed
            || execution.storage_fault.is_some()
            || execution.active.is_some()
            || execution.cancel_in_flight
            || execution.native.busy
            || execution.queue.is_empty()
            || self.0.shutdown.load(Ordering::Acquire)
        {
            return Ok(());
        }
        let mut pending = execution
            .queue
            .front()
            .expect("nonempty session queue")
            .clone();
        if pending.run.world_investigation.as_ref().is_some_and(|world| rpc::now_ms() >= world.deadline_ms) {
            pending.finish(run::Status::Failed, "investigation_deadline_before_dispatch", None);
            self.save_run_locked(&mut execution, &pending).await?;
            execution.queue.pop_front();
            session.changed.notify_waiters();
            session.wake.notify_one();
            return Ok(());
        }
        pending.run.status = run::Status::Starting;
        pending.run.started_at_ms = Some(rpc::now_ms());
        self.save_run_locked(&mut execution, &pending).await?;
        execution.queue.pop_front();
        let run_id = pending.run.run_id.clone();
        let deadline = if let Some(world) = &pending.run.world_investigation {
            Some(tokio::time::Instant::now() + std::time::Duration::from_millis(
                world.deadline_ms.saturating_sub(rpc::now_ms()),
            ))
        } else {
            pending.run.budget.as_ref().and_then(|budget| budget.max_wall_time_ms)
                .map(|milliseconds| tokio::time::Instant::now() + std::time::Duration::from_millis(milliseconds))
        };
        execution.active = Some(run::Active {
            record: pending,
            acknowledged: false,
            input_started: false,
            native_cycle_observed: false,
            acknowledged_input_ids: Default::default(),
            tool_use_ids: Default::default(),
            task_sources: Default::default(),
            idle_observed: false,
            interrupt_observed: false,
            ownership_ambiguous: execution
                .cli
                .as_ref()
                .is_some_and(Cli::has_autonomous_inputs)
                || matches!(
                    execution.native.proactive,
                    native::Proactive::Enabled | native::Proactive::OutcomeUnknown
                ),
            result_count: 0,
            result: None,
            deadline,
            budget_expired: false,
            auxiliary_pending: 0,
        });
        execution.sending = true;
        session.changed.notify_waiters();
        let existing = execution.cli.clone();
        let launch = if existing.is_none() {
            execution.launching = true;
            execution.launch_error = None;
            match self.launch_spec(config, &session.record()) {
                Ok(spec) => Some(spec),
                Err(error) => {
                    drop(execution);
                    drop(admission);
                    self.fail_before_send(&session, "native_launch_selection_failed", &error)
                        .await?;
                    return Ok(());
                }
            }
        } else {
            None
        };
        drop(execution);
        drop(operation);
        drop(admission);
        let cli = match launch {
            Some(spec) => match self.start_instance(&session, spec).await {
                Ok(cli) => {
                    session.data.lock().await.launching = false;
                    session.changed.notify_waiters();
                    cli
                }
                Err(error) => {
                    self.fail_before_send(&session, "native_start_failed", &error)
                        .await?;
                    return Ok(());
                }
            },
            None => existing.expect("existing CLI or launch specification"),
        };
        let mut execution = session.data.lock().await;
        if let Some(active) = execution.active.as_ref().filter(|active| active.record.run.run_id == run_id
            && active.record.run.world_investigation.is_some())
        {
            let mut prepared = active.record.clone();
            let world = prepared.run.world_investigation.as_mut().expect("World Run checked");
            world.native_attempt_id = Some(uuid::Uuid::new_v4().to_string());
            world.native_instance_id = Some(cli.instance_id().to_owned());
            self.save_run_locked(&mut execution, &prepared).await?;
            execution.active.as_mut().expect("locked active Run").record = prepared;
            session.changed.notify_waiters();
            loop {
                let changed = session.changed.notified();
                tokio::pin!(changed);
                changed.as_mut().enable();
                let Some(active) = execution.active.as_ref().filter(|active| active.record.run.run_id == run_id) else { break; };
                if active.record.run.cancel_requested_at_ms.is_some() || execution.closing
                    || self.0.shutdown.load(Ordering::Acquire)
                    || active.record.run.world_investigation.as_ref().is_some_and(|world|
                        world.dispatch_state == "released" || rpc::now_ms() >= world.deadline_ms)
                {
                    break;
                }
                let deadline = active.deadline;
                drop(execution);
                tokio::select! {
                    _ = changed => {},
                    _ = async { match deadline {
                        Some(deadline) => tokio::time::sleep_until(deadline).await,
                        None => std::future::pending::<()>().await,
                    }} => {},
                }
                execution = session.data.lock().await;
            }
        }
        if execution.closing
            || self.0.shutdown.load(Ordering::Acquire)
            || execution
                .active
                .as_ref()
                .is_none_or(|active| active.record.run.run_id != run_id)
        {
            execution.sending = false;
            session.changed.notify_waiters();
            return Ok(());
        }
        let message_id = execution
            .active
            .as_ref()
            .expect("active run checked")
            .record
            .run
            .message_id
            .clone();
        drop(execution);
        // Main cleanup may need the consumer and cancellation paths; never hold the execution lock here.
        let browser_admission = cli.begin_iab_run(&run_id, &message_id).await;
        let mut execution = session.data.lock().await;
        if execution.closing
            || self.0.shutdown.load(Ordering::Acquire)
            || execution.cli.as_ref().is_none_or(|current| current.instance_id() != cli.instance_id())
            || execution.active.as_ref().is_none_or(|active| active.record.run.run_id != run_id)
        {
            if execution.active.as_ref().is_none_or(|active| active.record.run.run_id != run_id) {
                // Active is cleared only after its terminal commit; replay it if begin raced that commit.
                self.0.iab.finish_run(&session.record().session_id, &run_id);
            }
            execution.sending = false;
            session.changed.notify_waiters();
            return Ok(());
        }
        if let Err(error) = browser_admission {
            drop(execution);
            self.fail_before_send(&session, "native_browser_run_admission_failed", &error)
                .await?;
            return Ok(());
        }
        let active = execution.active.as_mut().expect("active run checked");
        if active.record.run.cancel_requested_at_ms.is_some() {
            self.finish_locked(
                &mut execution,
                run::Status::Cancelled,
                "cancelled_before_send",
                None,
            )
            .await?;
            execution.sending = false;
            session.changed.notify_waiters();
            session.wake.notify_one();
            return Ok(());
        }
        if active.record.run.world_investigation.as_ref().is_some_and(|world| rpc::now_ms() >= world.deadline_ms) {
            self.finish_locked(&mut execution, run::Status::Failed, "investigation_deadline_before_send", None).await?;
            execution.sending = false;
            session.changed.notify_waiters();
            session.wake.notify_one();
            return Ok(());
        }
        let mut running = active.record.clone();
        running.run.status = run::Status::Running;
        if let Some(world) = running.run.world_investigation.as_mut() {
            world.input_delivery = "may_have_sent".into();
        }
        self.save_run_locked(&mut execution, &running).await?;
        let active = execution.active.as_mut().expect("active run checked");
        active.record = running;
        active.input_started = true;
        let message_id = active.record.run.message_id.clone();
        let max_turns = active
            .record
            .run
            .budget
            .as_ref()
            .and_then(|budget| budget.max_turns);
        let content = active
            .record
            .content
            .clone()
            .expect("nonterminal run retains submitted content");
        let native_execution = active.record.run.world_investigation.as_ref()
            .map(|world| world.frame(&active.record.run)).transpose()?;
        let session_record = session.record();
        let session_id = session_record.session_id.clone();
        let team_input = active.record.run.team_tool_binding.clone().map(|binding| {
            crate::cli::protocol::TeamInput {
                binding,
                session_key: format!("matcha-agent:{}:{}", session_record.agent_id, session_id),
                native_run_id: active.record.run.run_id.clone(),
            }
        });
        let system_provenance_receipt = active.record.run.system_provenance_receipt.clone();
        drop(execution);
        let sent = cli
            .send_user(&session_id, &message_id, content, max_turns, native_execution, team_input, system_provenance_receipt)
            .await;
        let mut execution = session.data.lock().await;
        execution.sending = false;
        session.changed.notify_waiters();
        match sent {
            Ok(()) => {
                if let Some(active) = execution
                    .active
                    .as_ref()
                    .filter(|active| active.record.run.run_id == run_id)
                {
                    let mut delivered = active.record.clone();
                    delivered.content = None;
                    self.save_run_locked(&mut execution, &delivered).await?;
                    execution
                        .active
                        .as_mut()
                        .expect("active run checked")
                        .record = delivered;
                }
            }
            Err(error) => {
                if execution.active.as_ref().is_some_and(|active| {
                    active.record.run.run_id == run_id && !active.budget_expired
                }) {
                    let status = if error
                        .data
                        .as_ref()
                        .and_then(|data| data.get("delivery"))
                        .and_then(Value::as_str)
                        == Some("notSent")
                    {
                        run::Status::Failed
                    } else {
                        run::Status::OutcomeUnknown
                    };
                    self.finish_locked(&mut execution, status, "native_prompt_send_failed", None)
                        .await?;
                }
                drop(execution);
                let closed = cli.close().await;
                self.cleanup_result(&session, cli.instance_id(), &closed)
                    .await;
                let failure = match closed {
                    Ok(()) => error,
                    Err(cleanup) => error.with_data(json!({ "cleanupFailure": cleanup })),
                };
                let context = failure_context(&session.record(), &failure);
                if self
                    .0
                    .diagnostics
                    .record("session", "execute", "native_prompt_send_failed", context)
                    .await
                    .is_err()
                {
                    eprintln!("session send diagnostic could not be persisted");
                }
                return Ok(());
            }
        }
        Ok(())
    }

    async fn expire_budget(
        &self,
        session: &Arc<Session>,
        stopping: &tokio_util::sync::CancellationToken,
    ) -> rpc::Result<()> {
        if stopping.is_cancelled() || session.stopped.is_cancelled() {
            return Ok(());
        }
        let mut execution = session.data.lock().await;
        let now = rpc::now_ms();
        let mut index = 0;
        while let Some(queued) = execution.queue.get(index) {
            if queued.run.world_investigation.as_ref().is_some_and(|world| now >= world.deadline_ms) {
                let mut terminal = queued.clone();
                terminal.finish(run::Status::Failed, "investigation_deadline_before_dispatch", None);
                self.save_run_locked(&mut execution, &terminal).await?;
                execution.queue.remove(index);
                session.changed.notify_waiters();
            } else { index += 1; }
        }
        let Some(active) = execution.active.as_ref().filter(|active| {
            !execution.closing
                && !active.budget_expired
                && active
                    .deadline
                    .is_some_and(|deadline| deadline <= tokio::time::Instant::now())
        }) else {
            return Ok(());
        };
        let run_id = active.record.run.run_id.clone();
        let mut requested = active.record.clone();
        requested.run.status = run::Status::CancelRequested;
        requested
            .run
            .cancel_requested_at_ms
            .get_or_insert_with(rpc::now_ms);
        self.save_run_locked(&mut execution, &requested).await?;
        let active = execution.active.as_mut().expect("budget run checked");
        active.record = requested;
        active.budget_expired = true;
        execution.closing = true;
        if let Some(cli) = &execution.cli {
            cli.revoke_iab();
        }
        session.changed.notify_waiters();
        drop(execution);
        let Some(_closing) = self.close_admission(session, Some((&run_id, stopping))).await else {
            return Ok(());
        };
        let mut interrupted = false;
        let mut failures = Vec::new();
        loop {
            let changed = session.changed.notified();
            tokio::pin!(changed);
            changed.as_mut().enable();
            let execution = session.data.lock().await;
            let cli = execution.cli.clone();
            let pending = execution.sending || execution.launching;
            drop(execution);
            if let Some(cli) = cli {
                if !interrupted {
                    interrupted = true;
                    // The interrupt is advisory; checked process close enforces the deadline.
                    let _ = tokio::time::timeout(
                        std::time::Duration::from_millis(250),
                        cli.request(json!({"subtype":"interrupt"})),
                    )
                    .await;
                }
                let closed = cli.close().await;
                self.cleanup_result(session, cli.instance_id(), &closed)
                    .await;
                if let Err(error) = closed {
                    failures.push(error);
                }
            }
            if !pending {
                break;
            }
            changed.await;
        }
        if let Some(consumer) = session.consumer.lock().await.take() {
            if let Err(error) = consumer.await {
                failures.push(rpc::Error::internal("session_consumer_task").with_source(error));
            }
        }
        let mut execution = session.data.lock().await;
        if let Some(active) = execution
            .active
            .as_ref()
            .filter(|active| active.record.run.run_id == run_id)
        {
            let result = active.owned_result();
            let status =
                if failures.is_empty() && execution.storage_fault.is_none() && result.is_some() {
                    run::Status::Failed
                } else {
                    run::Status::OutcomeUnknown
                };
            self.finish_locked(&mut execution, status, "native_wall_time_exceeded", result)
                .await?;
        }
        execution.cli = None;
        execution.native.busy = false;
        execution.native.proactive = native::Proactive::Unobserved;
        execution.consuming = false;
        execution.closing = false;
        execution.idle = super::idle::Idle::Dormant;
        drop(execution);
        session.changed.notify_waiters();
        session.wake.notify_one();
        combined(failures)
    }

    async fn fail_before_send(
        &self,
        session: &Session,
        reason: &str,
        error: &rpc::Error,
    ) -> rpc::Result<()> {
        let mut execution = session.data.lock().await;
        execution.launching = false;
        execution.launch_error = Some(error.clone());
        execution.sending = false;
        if execution
            .active
            .as_ref()
            .is_none_or(|active| !active.budget_expired)
        {
            self.finish_locked(&mut execution, run::Status::Failed, reason, None)
                .await?;
        }
        session.changed.notify_waiters();
        session.wake.notify_one();
        let context = failure_context(&session.record(), error);
        drop(execution);
        if self
            .0
            .diagnostics
            .record("session", "execute", reason, context)
            .await
            .is_err()
        {
            eprintln!("session diagnostic could not be persisted");
        }
        Ok(())
    }

    pub(super) async fn save_run_locked(
        &self,
        execution: &mut super::Execution,
        record: &run::Record,
    ) -> rpc::Result<()> {
        if let Some(error) = &execution.run_storage_unknown {
            return Err(error.clone());
        }
        if let Err(error) = record::save_run(&self.0.events, record).await {
            let error = error.with_data(json!({ "runId": record.run.run_id }));
            if error.code == -32006
                || error
                    .data
                    .as_ref()
                    .and_then(|data| data.get("storageOutcome"))
                    .and_then(Value::as_str)
                    == Some("unknown")
            {
                execution.run_storage_unknown = Some(error.clone());
            }
            execution.fault(error.clone());
            return Err(error);
        }
        if record.run.status.terminal() {
            self.0.iab.finish_run(&record.run.session_id, &record.run.run_id);
        }
        Ok(())
    }

    pub(super) async fn finish_locked(
        &self,
        execution: &mut super::Execution,
        status: run::Status,
        reason: &str,
        result: Option<Value>,
    ) -> rpc::Result<()> {
        let Some(active) = execution.active.as_ref() else {
            return Ok(());
        };
        let mut terminal = active.record.clone();
        let ownership_confirmed = active.owned_result().is_some();
        let children_joined = active.auxiliary_pending == 0;
        let native_stopped = active.idle_observed && ownership_confirmed && children_joined;
        terminal.finish(status, reason, result);
        let correlation = terminal.run.world_investigation.as_ref().and_then(|world| world.correlation(&terminal.run));
        let elapsed = terminal.run.finished_at_ms.and_then(|finished| finished.checked_sub(terminal.run.created_at_ms));
        if let Some(world) = terminal.run.world_investigation.as_mut() {
            if let Some(receipt) = world.receipt.as_mut() {
                let not_started = world.input_delivery == "not_started" && world.io.is_empty() && !active.input_started;
                receipt["ownershipConfirmed"] = json!(ownership_confirmed || not_started);
                receipt["nativeStopped"] = json!(native_stopped || not_started);
                receipt["childrenJoined"] = json!(children_joined && receipt["childrenJoined"] == true);
            }
            let actual = elapsed.filter(|_| active.input_started && matches!(status,
                run::Status::Succeeded | run::Status::Failed | run::Status::Cancelled))
                .and_then(|elapsed| world.free_usage(correlation.as_ref(), terminal.run.result.as_ref(), elapsed));
            if let Some(receipt) = world.receipt.as_mut() {
                if let Some(actual) = actual {
                    receipt["usage"] = json!({"coverage":"complete","actual":actual});
                }
                receipt.as_object_mut().expect("native receipt object").remove("receiptDigest");
                let receipt_digest = super::investigation::digest(receipt)?;
                receipt["receiptDigest"] = json!(receipt_digest);
            }
        }
        self.save_run_locked(execution, &terminal).await?;
        execution.active = None;
        // Prepared-submit and held-dispatch waiters observe only committed facts.

        Ok(())
    }

    async fn execution_fault(&self, session: &Session, error: rpc::Error) {
        let mut execution = session.data.lock().await;
        execution.sending = false;
        execution.launching = false;
        execution.fault(error.clone());
        let context = failure_context(&session.record(), &error);
        let cli = execution.cli.clone();
        drop(execution);
        session.changed.notify_waiters();
        if self
            .0
            .diagnostics
            .record("session", "execute", "execution_storage_failed", context)
            .await
            .is_err()
        {
            eprintln!("session diagnostic could not be persisted");
        }
        if let Some(cli) = cli {
            let result = cli.close().await;
            self.cleanup_result(session, cli.instance_id(), &result)
                .await;
        }
    }

    pub(super) async fn cleanup_result(
        &self,
        session: &Session,
        instance_id: &str,
        result: &rpc::Result<()>,
    ) {
        if let Err(error) = result {
            let mut execution = session.data.lock().await;
            let session_id = session.record().session_id.clone();
            execution.cleanup_failed = true;
            execution.fault(error.clone());
            let mut failed = (*session.record()).clone();
            failed.native_cleanup_failed = true;
            if let Err(storage) = session.commit(&self.0.database, &mut execution, failed).await {
                execution.fault(storage.with_data(json!({ "stage": "native_cleanup_write" })));
            }
            drop(execution);
            if self.0.diagnostics.record("session", "close", "native_cleanup_failed", json!({ "sessionId": session_id, "instanceId": instance_id, "causeCode": error.code })).await.is_err() { eprintln!("session cleanup diagnostic could not be persisted"); }
        }
    }

    pub(super) async fn close_execution(
        &self,
        session: Arc<Session>,
        permanent: bool,
    ) -> rpc::Result<()> {
        let mut failures = Vec::new();
        let mut closing = None;
        // Persist intent before native close, then recheck the latest record and queue under the Session guard.
        loop {
            let mut execution = session.data.lock().await;
            if session.deleting.load(Ordering::Acquire) {
                if permanent {
                    session.mutable()?;
                }
                session.stopped.cancel();
                session.wake.notify_one();
                drop(execution);
                if let Some(task) = session.executor.lock().await.take() {
                    task.await.map_err(|error| {
                        rpc::Error::internal("session_executor_task").with_source(error)
                    })?;
                }
                return Ok(());
            }
            if execution.cleanup_failed || session.record().native_cleanup_failed {
                failures.push(
                    execution
                        .storage_fault
                        .clone()
                        .unwrap_or_else(|| {
                            rpc::Error::conflict(
                                "native_cleanup_unconfirmed",
                                "The previous CLI instance cleanup was not confirmed",
                            )
                        })
                        .with_data(json!({ "cleanupComplete": false })),
                );
            }
            execution.closing = true;
            if let Some(cli) = &execution.cli {
                cli.revoke_iab();
            }
            session.changed.notify_waiters();
            if permanent && (closing.is_none() || session.record().status != record::Status::Closed) {
                let mut closed = (*session.record()).clone();
                closed.status = record::Status::Closed;
                closed.updated_at_ms = rpc::now_ms();
                match session.commit(&self.0.database, &mut execution, closed).await {
                    Ok(()) => {}
                    Err(error) => {
                        execution.fault(error.clone());
                        failures.push(error.with_data(json!({ "stage": "session_close_write" })));
                    }
                }
            }
            let mut index = 0;
            while let Some(queued) = execution.queue.get(index) {
                let mut terminal = queued.clone();
                terminal.finish(
                    run::Status::Cancelled,
                    if permanent {
                        "session_closed_before_send"
                    } else {
                        "server_shutdown_before_send"
                    },
                    None,
                );
                match self.save_run_locked(&mut execution, &terminal).await {
                    Ok(()) => {
                        execution.queue.remove(index);
                    }
                    Err(error) => {
                        failures.push(error.with_data(json!({ "stage": "queued_terminal_write" })));
                        if execution.run_storage_unknown.is_some() {
                            break;
                        }
                        index += 1;
                    }
                }
            }
            drop(execution);
            if closing.is_some() {
                break;
            }
            closing = self.close_admission(&session, None).await;
        }
        let _closing = closing.expect("Session close admission");
        // Keep the consumer live while close joins the bounded CLI reader.
        loop {
            let changed = session.changed.notified();
            tokio::pin!(changed);
            changed.as_mut().enable();
            let execution = session.data.lock().await;
            let cli = execution.cli.clone();
            let pending = execution.sending || execution.launching;
            drop(execution);
            if let Some(cli) = cli {
                let closed = cli.close().await;
                self.cleanup_result(&session, cli.instance_id(), &closed)
                    .await;
                if let Err(error) = closed {
                    failures.push(error.with_data(json!({ "stage": "native_close" })));
                }
            }
            if !pending {
                break;
            }
            changed.await;
        }
        if let Err(error) = self.join_consumer(&session).await {
            failures.push(error);
        }
        {
            let mut execution = session.data.lock().await;
            if execution.active.is_some()
                && let Err(error) = self
                    .finish_locked(
                        &mut execution,
                        run::Status::OutcomeUnknown,
                        "native_closed_without_terminal",
                        None,
                    )
                    .await
            {
                execution.fault(error.clone());
                failures.push(error.with_data(json!({ "stage": "active_terminal_write" })));
            }
            execution.cli = None;
            execution.native.busy = false;
            execution.native.proactive = native::Proactive::Unobserved;
            execution.consuming = false;
            execution.closing = false;
            execution.idle = super::idle::Idle::Dormant;
            if (execution.cleanup_failed || session.record().native_cleanup_failed) && failures.is_empty() {
                failures.push(
                    execution
                        .storage_fault
                        .clone()
                        .unwrap_or_else(|| {
                            rpc::Error::conflict(
                                "native_cleanup_unconfirmed",
                                "The previous CLI instance cleanup was not confirmed",
                            )
                        })
                        .with_data(json!({ "cleanupComplete": false })),
                );
            }
        }
        drop(_closing);
        session.changed.notify_waiters();
        session.wake.notify_one();
        if self.0.shutdown.load(Ordering::Acquire)
            && let Some(task) = session.executor.lock().await.take()
            && let Err(error) = task.await
        {
            failures.push(rpc::Error::internal("session_executor_task").with_source(error));
        }
        combined(failures)
    }
}

pub(super) fn failure_context(record: &record::Record, error: &rpc::Error) -> Value {
    let mut context = json!({
        "sessionId": record.session_id, "agentId": record.agent_id,
        "causeCode": error.code,
    });
    if let Some(data) = error.data.as_ref().and_then(Value::as_object) {
        if let Some(kind) = data.get("kind").filter(|value| value.is_string()) {
            context["causeKind"] = kind.clone();
        }
        for key in [
            "instanceId",
            "nativeRequestId",
            "stage",
            "phase",
            "ioKind",
            "osCode",
            "delivery",
            "cleanupComplete",
        ] {
            if let Some(value) = data.get(key) {
                context[key] = value.clone();
            }
        }
        if !data.contains_key("stage")
            && let Some(reason) = data.get("reason").and_then(Value::as_str)
            && matches!(
                reason,
                "closing" | "stdout_eof" | "exit" | "output_fault" | "output_closed"
            )
        {
            context["stage"] = reason.into();
        }
    }
    context
}

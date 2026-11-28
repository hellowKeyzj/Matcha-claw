mod history;
mod observer;
mod projection;

pub use observer::observe_receipts;

use std::time::Duration;

use ::cron::{ports::CronFuture, *};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio_util::sync::CancellationToken;

use crate::{
    client::{Client, Delivery, Error},
    driver::MatchaRuntimeDriver,
    session::model::{RunStatus, SessionId, valid_uuid},
};
use projection::Receipt;

impl CronOps for MatchaRuntimeDriver {
    fn list_cron_jobs<'a>(&'a self) -> CronFuture<'a, CronListOutcome> {
        Box::pin(async move {
            match self.native_client().call("schedules.list", json!({})).await {
                Ok(value) => {
                    let Some(schedules) = value.get("schedules").and_then(Value::as_array) else {
                        return CronListOutcome::Protocol;
                    };
                    let mut jobs = Vec::with_capacity(schedules.len());
                    for schedule in schedules {
                        match projection::job(schedule) {
                            Ok(Some(job)) => jobs.push(job),
                            Ok(None) => {}
                            Err(()) => return CronListOutcome::Protocol,
                        }
                    }
                    CronListOutcome::Listed(CronListView { jobs })
                }
                Err(error) if (error.code(), error.kind()) == (None, "protocol") => {
                    CronListOutcome::Protocol
                }
                Err(error) if rejected(&error) => CronListOutcome::Rejected,
                Err(_) => CronListOutcome::Unavailable,
            }
        })
    }

    fn load_cron_history<'a>(
        &'a self,
        command: &'a CronHistoryCommand,
    ) -> CronFuture<'a, Option<Result<CronHistoryView, CronRunHistoryFailure>>> {
        Box::pin(async move { Some(history::load(self.native_client(), command).await) })
    }

    fn cron_run_history<'a>(
        &'a self,
        job_id: String,
        limit: u64,
    ) -> CronFuture<'a, Result<Vec<CronRunHistoryReceipt>, CronRunHistoryFailure>> {
        Box::pin(async move {
            let receipts = history::receipts(&self.native_client(), &job_id, limit).await?;
            Ok(receipts
                .into_iter()
                .map(|receipt| {
                    CronRunHistoryReceipt::new(receipt.schedule_id, receipt.session_id, None)
                })
                .collect())
        })
    }

    fn admit_cron_execution<'a>(
        &'a self,
        job_id: String,
    ) -> CronFuture<'a, Result<Result<CronExecutionAdmission, CronTriggerResult>, ()>> {
        Box::pin(async move {
            let client = self.native_client();
            let value = match client.call("schedules.run", json!({"id":job_id})).await {
                Ok(value) => value,
                Err(error) => return Ok(Err(trigger_failure(&error))),
            };
            if value.get("trigger").and_then(Value::as_str) != Some("manual")
                || value.get("dueAtMs").and_then(Value::as_u64).is_none()
            {
                return Ok(Err(CronTriggerResult::OutcomeUnknown));
            }
            let receipt: Receipt = serde_json::from_value(value).map_err(|_| ())?;
            if receipt.schedule_id != job_id || !valid_uuid(&receipt.receipt_id) {
                return Ok(Err(CronTriggerResult::OutcomeUnknown));
            }
            match receipt.status.as_str() {
                "submitted" if receipt.completed_at_ms.is_none() && receipt.reason.is_none() => {
                    let run_id = receipt.run_id.filter(|id| valid_uuid(id)).ok_or(())?;
                    let session_id = receipt
                        .session_id
                        .filter(|id| SessionId::is_valid(id))
                        .ok_or(())?;
                    CronExecutionAdmission::new(
                        run_id.clone(),
                        Waiter {
                            client,
                            run_id,
                            session_id,
                        },
                    )
                    .map(Ok)
                    .map_err(|_| ())
                }
                "rejected"
                    if receipt.run_id.is_none()
                        && receipt.completed_at_ms.is_some()
                        && receipt
                            .reason
                            .as_deref()
                            .is_some_and(|reason| !reason.is_empty())
                        && receipt
                            .session_id
                            .as_deref()
                            .is_some_and(|id| !id.is_empty()) =>
                {
                    Ok(Err(CronTriggerResult::Rejected))
                }
                _ => Ok(Err(CronTriggerResult::OutcomeUnknown)),
            }
        })
    }

    fn add_cron_job<'a>(
        &'a self,
        command: CronCreateCommand,
    ) -> CronFuture<'a, CronJobMutationOutcome> {
        Box::pin(async move {
            let enabled = command.enabled;
            mutation(
                self.native_client()
                    .call("schedules.create", projection::create(command))
                    .await,
                Some(enabled),
            )
        })
    }

    fn update_cron_job<'a>(
        &'a self,
        command: CronUpdateCommand,
    ) -> CronFuture<'a, CronJobMutationOutcome> {
        Box::pin(async move {
            let client = self.native_client();
            let mut current = match client
                .call("schedules.get", json!({"id":command.job_id,"limit":0}))
                .await
            {
                Ok(current) => current,
                Err(error) => {
                    return if rejected(&error) {
                        CronJobMutationOutcome::Rejected
                    } else {
                        CronJobMutationOutcome::Unavailable
                    };
                }
            };
            let Ok(revision) = projection::target_revision(&current, &command.job_id) else {
                return CronJobMutationOutcome::Unavailable;
            };
            if command
                .expected_config_revision
                .as_deref()
                .is_some_and(|expected| expected != revision)
            {
                return CronJobMutationOutcome::Rejected;
            }
            let revision = revision.to_owned();
            let Some(Value::Object(definition)) = current
                .as_object_mut()
                .and_then(|view| view.remove("definition"))
            else {
                return CronJobMutationOutcome::Unavailable;
            };
            let enabled = command.enabled;
            let params = projection::update(definition, revision, command);
            mutation(client.call("schedules.update", params).await, enabled)
        })
    }

    fn delete_cron_job<'a>(
        &'a self,
        command: CronDeleteCommand,
    ) -> CronFuture<'a, CronDeleteOutcome> {
        Box::pin(async move {
            let client = self.native_client();
            let current = match client
                .call("schedules.get", json!({"id":command.job_id,"limit":0}))
                .await
            {
                Ok(current) => current,
                Err(error) => {
                    return if rejected(&error) {
                        CronDeleteOutcome::Rejected
                    } else {
                        CronDeleteOutcome::Unavailable
                    };
                }
            };
            let Ok(revision) = projection::target_revision(&current, &command.job_id) else {
                return CronDeleteOutcome::Unavailable;
            };
            match client
                .call(
                    "schedules.delete",
                    json!({"id":command.job_id,"expectedRevision":revision}),
                )
                .await
            {
                Ok(value)
                    if value.get("id").and_then(Value::as_str) == Some(&command.job_id)
                        && value.get("deleted").and_then(Value::as_bool) == Some(true)
                        && value.get("submittedRunsCancelled").and_then(Value::as_bool)
                            == Some(false)
                        && value.get("receiptsRetained").and_then(Value::as_bool) == Some(true) =>
                {
                    CronDeleteOutcome::Applied(CronRemovedView { removed: true })
                }
                Ok(_) => CronDeleteOutcome::OutcomeUnknown,
                Err(error) if mutation_unknown(&error) => CronDeleteOutcome::OutcomeUnknown,
                Err(error) if rejected(&error) => CronDeleteOutcome::Rejected,
                Err(_) => CronDeleteOutcome::Unavailable,
            }
        })
    }
}

fn mutation(result: Result<Value, Error>, enabled: Option<bool>) -> CronJobMutationOutcome {
    match result {
        Ok(value) => match projection::job(&value) {
            Ok(Some(job))
                if job.config_revision.is_some()
                    && enabled.is_none_or(|expected| job.enabled == expected) =>
            {
                CronJobMutationOutcome::Applied(Box::new(job))
            }
            _ => CronJobMutationOutcome::OutcomeUnknown,
        },
        Err(error) if mutation_unknown(&error) => CronJobMutationOutcome::OutcomeUnknown,
        Err(error) if error.kind() == "schedule_delivery_unsupported" => {
            CronJobMutationOutcome::UnsupportedDelivery
        }
        Err(error) if rejected(&error) => CronJobMutationOutcome::Rejected,
        Err(_) => CronJobMutationOutcome::Unavailable,
    }
}

fn trigger_failure(error: &Error) -> CronTriggerResult {
    match error.delivery() {
        Delivery::NotSent => CronTriggerResult::Unavailable,
        Delivery::Unknown => CronTriggerResult::OutcomeUnknown,
        Delivery::ResponseReceived => match (error.code(), error.kind()) {
            (Some(-32602 | -32001 | -32002), _)
            | (Some(-32003), "schedule_delivery_unsupported") => CronTriggerResult::Rejected,
            (Some(-32003 | -32005 | -32601 | -32007), _) => CronTriggerResult::Unavailable,
            (
                Some(-32603),
                "schedule_state_missing" | "schedule_session_missing" | "schedule_encode",
            ) => CronTriggerResult::Unavailable,
            _ => CronTriggerResult::OutcomeUnknown,
        },
    }
}

fn rejected(error: &Error) -> bool {
    matches!(error.code(), Some(-32602 | -32001 | -32002))
        || matches!(
            error.kind(),
            "schedule_delivery_unsupported" | "schedule_session_model"
        )
}

fn mutation_unknown(error: &Error) -> bool {
    error.delivery() == Delivery::Unknown
        || (error.code() == Some(-32006) && error.kind() != "config_commit_unresolved")
        || error
            .data()
            .and_then(|data| data.get("configurationCommitted"))
            .and_then(Value::as_bool)
            == Some(true)
}

struct Waiter {
    client: Client,
    run_id: String,
    session_id: String,
}

impl Waiter {
    async fn read_terminal(&self, cancellation: &CancellationToken) -> CronExecutionTerminalStatus {
        use CronExecutionTerminalStatus::{Cancelled, Failed, OutcomeUnknown, Succeeded};

        let mut retry = true;
        loop {
            match self
                .client
                .call_cancellable("runs.get", json!({"runId":self.run_id}), cancellation)
                .await
            {
                Ok(run) => {
                    retry = true;
                    if run.get("runId").and_then(Value::as_str) != Some(&self.run_id)
                        || run.get("sessionId").and_then(Value::as_str) != Some(&self.session_id)
                    {
                        return OutcomeUnknown;
                    }
                    match run
                        .get("status")
                        .and_then(|status| RunStatus::deserialize(status).ok())
                    {
                        Some(RunStatus::Succeeded) => return Succeeded,
                        Some(RunStatus::Failed) => return Failed,
                        Some(RunStatus::Cancelled) => return Cancelled,
                        Some(
                            RunStatus::Queued
                            | RunStatus::Starting
                            | RunStatus::Running
                            | RunStatus::CancelRequested,
                        ) => {}
                        Some(RunStatus::OutcomeUnknown) | None => return OutcomeUnknown,
                    }
                }
                Err(error)
                    if retry
                        && matches!(
                            (error.code(), error.kind()),
                            (None, "connection_closed" | "deadline")
                        ) =>
                {
                    retry = false;
                }
                Err(error) if error.is_cancelled() => return OutcomeUnknown,
                Err(error) => {
                    platform::trace::runtime_trace("matcha.cron.run.read.failed", || {
                        json!({
                            "runHash": platform::trace::identifier_hash(&self.run_id),
                            "failure": format!("{error:?}"),
                        })
                    });
                    return OutcomeUnknown;
                }
            }
            tokio::select! {
                _ = cancellation.cancelled() => return OutcomeUnknown,
                _ = tokio::time::sleep(Duration::from_secs(1)) => {}
            }
        }
    }
}

impl CronExecutionWaiter for Waiter {
    fn await_terminal(
        self: Box<Self>,
        cancellation: CancellationToken,
    ) -> std::pin::Pin<Box<dyn std::future::Future<Output = CronExecutionTerminalStatus> + Send>>
    {
        // Cancelling the Host read never cancels the already submitted native Run.
        Box::pin(async move { self.read_terminal(&cancellation).await })
    }
}

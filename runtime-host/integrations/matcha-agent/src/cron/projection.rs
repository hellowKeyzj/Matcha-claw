use serde::Deserialize;
use serde_json::{Map, Value, json};

use ::cron::{
    CronCreateCommand, CronDeliveryCommand, CronDeliveryView, CronJobStateView, CronJobView,
    CronRunStatusView, CronScheduleCommand, CronScheduleView, CronUpdateCommand,
};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Receipt {
    pub receipt_id: String,
    pub schedule_id: String,
    pub session_id: Option<String>,
    pub run_id: Option<String>,
    pub observed_at_ms: u64,
    pub completed_at_ms: Option<u64>,
    pub status: String,
    pub reason: Option<String>,
}

pub(super) fn schedule(command: &CronScheduleCommand) -> Value {
    match command {
        CronScheduleCommand::Cron { expr, tz } => json!({"kind":"cron","expr":expr,"tz":tz}),
        CronScheduleCommand::At { at } => json!({"kind":"at","at":at}),
        CronScheduleCommand::Every {
            every_ms,
            anchor_ms,
        } => json!({"kind":"every","everyMs":every_ms,"anchorMs":anchor_ms}),
    }
}

fn delivery(command: &CronDeliveryCommand) -> Value {
    match command {
        CronDeliveryCommand::None => json!({"mode":"none"}),
        CronDeliveryCommand::Announce {
            channel,
            to,
            account_id,
        } => json!({"mode":"announce","channel":channel,"to":to,"accountId":account_id}),
    }
}

pub(super) fn create(command: CronCreateCommand) -> Value {
    json!({
        "name":command.name,"agentId":command.agent_id,"prompt":command.message,"model":command.model,
        "schedule":schedule(&command.schedule),"delivery":delivery(&command.delivery),
        "enabled":command.enabled,"recurring":!matches!(command.schedule, CronScheduleCommand::At { .. }),
    })
}

pub(super) fn target_revision<'a>(current: &'a Value, job_id: &str) -> Result<&'a str, ()> {
    if text(current, "id")? != job_id {
        return Err(());
    }
    text(current, "revision")
}

pub(super) fn update(
    mut definition: Map<String, Value>,
    revision: String,
    command: CronUpdateCommand,
) -> Value {
    definition.remove("createdAtMs");
    definition.remove("updatedAtMs");
    definition.insert("id".into(), Value::String(command.job_id));
    definition.insert("expectedRevision".into(), Value::String(revision));
    if let Some(value) = command.name {
        definition.insert("name".into(), value.into());
    }
    if let Some(value) = command.agent_id {
        definition.insert("agentId".into(), value.into());
    }
    if let Some(value) = command.message {
        definition.insert("prompt".into(), value.into());
    }
    if let Some(value) = command.model {
        definition.insert("model".into(), json!(value));
    }
    if let Some(value) = command.enabled {
        definition.insert("enabled".into(), value.into());
    }
    if let Some(value) = command.delivery {
        definition.insert("delivery".into(), delivery(&value));
    }
    if let Some(value) = command.schedule {
        let replacement = schedule(&value);
        let previous_kind = definition
            .get("schedule")
            .and_then(|schedule| schedule.get("kind"))
            .and_then(Value::as_str)
            .or_else(|| {
                definition
                    .get("cron")
                    .and_then(Value::as_str)
                    .map(|_| "cron")
            });
        if previous_kind != replacement["kind"].as_str() {
            definition.insert(
                "recurring".into(),
                (!matches!(value, CronScheduleCommand::At { .. })).into(),
            );
        }
        definition.remove("cron");
        definition.insert("schedule".into(), replacement);
    }
    Value::Object(definition)
}

pub(super) fn job(value: &Value) -> Result<Option<CronJobView>, ()> {
    let id = text(value, "id")?;
    let definition = value.get("definition").ok_or(())?;
    let state = value
        .get("state")
        .filter(|state| state.is_object() || state.is_null())
        .ok_or(())?;
    let legacy_cron = optional_text(definition, "cron")?;
    let form_read_only = legacy_cron.is_some();
    let schedule = match (definition.get("schedule"), legacy_cron) {
        (Some(schedule), None) => match text(schedule, "kind")? {
            "at" => CronScheduleView::At {
                at: text(schedule, "at")?.into(),
            },
            "every" => CronScheduleView::Every {
                every_ms: schedule.get("everyMs").and_then(Value::as_u64).ok_or(())?,
                anchor_ms: optional_u64(schedule, "anchorMs")?,
            },
            "cron" => CronScheduleView::Cron {
                expr: text(schedule, "expr")?.into(),
                tz: optional_text(schedule, "tz")?,
            },
            _ => return Err(()),
        },
        (None, Some(expr)) => CronScheduleView::Cron {
            expr,
            tz: Some("UTC".into()),
        },
        _ => return Err(()),
    };
    let delivery = match definition
        .get("delivery")
        .and_then(|value| value.get("mode"))
        .and_then(Value::as_str)
    {
        Some("none") => CronDeliveryView::None,
        Some("announce") => {
            let delivery = &definition["delivery"];
            CronDeliveryView::Announce {
                channel: Some(text(delivery, "channel")?.into()),
                to: Some(text(delivery, "to")?.into()),
                account_id: Some(text(delivery, "accountId")?.into()),
            }
        }
        _ => return Err(()),
    };
    let read_receipt = |field| {
        value
            .get(field)
            .filter(|receipt| !receipt.is_null())
            .map(|receipt| {
                let receipt = Receipt::deserialize(receipt).map_err(|_| ())?;
                if receipt.schedule_id != id {
                    return Err(());
                }
                Ok(receipt)
            })
            .transpose()
    };
    let terminal = read_receipt("lastFinishedReceipt")?;
    let running = read_receipt("runningReceipt")?;
    if running
        .as_ref()
        .is_some_and(|receipt| !matches!(receipt.status.as_str(), "dispatching" | "submitted"))
    {
        return Err(());
    }
    let last_status = terminal
        .as_ref()
        .map(|receipt| match receipt.status.as_str() {
            "succeeded" => Ok(CronRunStatusView::Ok),
            "failed" | "rejected" | "cancelled" | "outcomeUnknown" => Ok(CronRunStatusView::Error),
            "missed" => Ok(CronRunStatusView::Skipped),
            _ => Err(()),
        })
        .transpose()?;
    let agent_id = text(definition, "agentId")?;
    let message = text(definition, "prompt")?;
    let enabled = definition
        .get("enabled")
        .and_then(Value::as_bool)
        .ok_or(())?;
    let config_revision = optional_text(value, "revision")?;
    let session_bound = optional_text(definition, "sessionId")?.is_some();
    let model = optional_text(definition, "model")?;
    let next_run_at_ms = optional_u64(state, "nextFireMs")?;
    // Native definitions may omit product metadata; the public view requires it.
    let (Some(name), Some(created_at_ms), Some(updated_at_ms)) = (
        optional_text(definition, "name")?,
        optional_u64(definition, "createdAtMs")?,
        optional_u64(definition, "updatedAtMs")?,
    ) else {
        return Ok(None);
    };
    Ok(Some(CronJobView {
        id: id.into(),
        name,
        agent_id: Some(agent_id.into()),
        effective_agent_id: None,
        config_revision,
        session_bound,
        form_read_only,
        message: Some(message.into()),
        model,
        schedule,
        delivery,
        enabled,
        system_managed: false,
        created_at_ms,
        updated_at_ms,
        state: CronJobStateView {
            next_run_at_ms,
            running_at_ms: running.as_ref().map(|receipt| receipt.observed_at_ms),
            last_run_at_ms: terminal.as_ref().map(|receipt| receipt.observed_at_ms),
            last_run_status: last_status,
            last_error: terminal
                .as_ref()
                .filter(|receipt| receipt.status != "succeeded")
                .map(|receipt| safe_reason(receipt.reason.as_deref(), &receipt.status)),
            last_duration_ms: terminal.and_then(|receipt| {
                receipt
                    .completed_at_ms
                    .map(|at| at.saturating_sub(receipt.observed_at_ms))
            }),
        },
    }))
}

fn safe_reason(reason: Option<&str>, status: &str) -> String {
    match reason {
        Some("server_was_offline") => "The scheduler was offline; this occurrence was not sent",
        Some("restart_during_submission") => {
            "The server restarted during submission; do not automatically retry"
        }
        Some("run_not_found") => "The submitted run could not be found",
        _ => match status {
            "outcomeUnknown" => "The scheduled run outcome is unknown",
            "cancelled" => "The scheduled run was cancelled",
            "missed" => "The scheduled occurrence was missed",
            _ => "The scheduled run failed or was rejected",
        },
    }
    .into()
}

pub(super) fn text<'a>(value: &'a Value, field: &str) -> Result<&'a str, ()> {
    value
        .get(field)
        .and_then(Value::as_str)
        .filter(|value| !value.is_empty())
        .ok_or(())
}

fn optional_text(value: &Value, field: &str) -> Result<Option<String>, ()> {
    match value.get(field) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(value)) if !value.is_empty() => Ok(Some(value.clone())),
        _ => Err(()),
    }
}

fn optional_u64(value: &Value, field: &str) -> Result<Option<u64>, ()> {
    match value.get(field) {
        None | Some(Value::Null) => Ok(None),
        Some(value) => value.as_u64().map(Some).ok_or(()),
    }
}

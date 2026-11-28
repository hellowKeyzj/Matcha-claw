use platform::endpoint::runtime_address::RuntimeEndpoint;
use runtime_directory::RuntimeDriverIdentity;
use serde_json::{Map, Value};

use crate::model::{
    CronDeliveryView, CronJobView, CronListOutcome, CronRunStatusView, CronScheduleView,
};

const MAX_PUBLIC_TEXT_BYTES: usize = 4 * 1024;
const MAX_SAFE_INTEGER: u64 = 9_007_199_254_740_991;
const MAX_ISO_TIMESTAMP_MS: u64 = 253_402_300_799_999;

pub(crate) enum ListResult {
    Listed(Vec<JobResponse>),
    Rejected,
    Protocol,
    Unavailable,
}

impl ListResult {
    pub(crate) fn project(outcome: CronListOutcome, endpoint: &RuntimeEndpoint) -> Self {
        let view = match outcome {
            CronListOutcome::Listed(view) => view,
            CronListOutcome::Rejected => return Self::Rejected,
            CronListOutcome::Protocol => return Self::Protocol,
            CronListOutcome::Unavailable => return Self::Unavailable,
        };
        let jobs = view
            .jobs
            .into_iter()
            .filter(|job| !job.system_managed || job.enabled)
            .map(JobResponse::try_from);
        let matcha = RuntimeDriverIdentity::matcha_agent();
        if endpoint.runtime_adapter_id() == matcha.runtime_adapter_id() {
            match jobs.collect::<Result<Vec<_>, _>>() {
                Ok(jobs) => Self::Listed(jobs),
                Err(_) => Self::Protocol,
            }
        } else {
            Self::Listed(jobs.filter_map(Result::ok).collect())
        }
    }
}

#[derive(Clone)]
pub(crate) struct JobResponse {
    id: String,
    name: String,
    agent_id: Option<String>,
    effective_agent_id: Option<String>,
    config_revision: Option<String>,
    session_bound: bool,
    form_read_only: bool,
    message: Option<String>,
    model: Option<String>,
    schedule: CronScheduleView,
    delivery: CronDeliveryView,
    target: Option<TargetResponse>,
    enabled: bool,
    system_managed: bool,
    created_at: String,
    updated_at: String,
    last_run: Option<LastRunResponse>,
    next_run: Option<String>,
    running_at: Option<String>,
}

#[derive(Clone)]
struct TargetResponse {
    channel_type: String,
    channel_id: String,
    channel_name: String,
    recipient: Option<String>,
}

#[derive(Clone)]
struct LastRunResponse {
    time: String,
    success: bool,
    error: Option<String>,
    duration: Option<u64>,
}

impl TryFrom<CronJobView> for JobResponse {
    type Error = &'static str;

    fn try_from(job: CronJobView) -> Result<Self, Self::Error> {
        if !is_non_empty_public_text(&job.id) {
            return Err("id.invalid");
        }
        if !is_non_empty_public_text(&job.name) {
            return Err("name.invalid");
        }
        if job
            .model
            .as_deref()
            .is_some_and(|value| !is_non_empty_public_text(value))
        {
            return Err("model.invalid");
        }
        if !is_valid_public_schedule(&job.schedule) {
            return Err("schedule.invalid");
        }
        if !is_valid_public_delivery(&job.delivery) {
            return Err("delivery.invalid");
        }
        let state = job.state;
        let last_run = state
            .last_run_at_ms
            .filter(|time| *time > 0)
            .map(|time| -> Result<LastRunResponse, &'static str> {
                if state
                    .last_duration_ms
                    .is_some_and(|duration| duration > MAX_SAFE_INTEGER)
                {
                    return Err("lastRun.duration.invalid");
                }
                Ok(LastRunResponse {
                    time: iso_timestamp(time).map_err(|_| "lastRun.time.invalid")?,
                    success: matches!(state.last_run_status, Some(CronRunStatusView::Ok)),
                    error: state.last_error.clone(),
                    duration: state.last_duration_ms,
                })
            })
            .transpose()?;
        let next_run = state
            .next_run_at_ms
            .filter(|time| *time > 0)
            .map(|time| iso_timestamp(time).map_err(|_| "nextRun.invalid"))
            .transpose()?;
        let running_at = state
            .running_at_ms
            .filter(|time| *time > 0)
            .map(|time| iso_timestamp(time).map_err(|_| "runningAt.invalid"))
            .transpose()?;
        let target = match &job.delivery {
            CronDeliveryView::Announce {
                channel: Some(channel),
                to,
                account_id: Some(account_id),
            } => Some(TargetResponse {
                channel_type: channel.clone(),
                channel_id: account_id.clone(),
                channel_name: channel.clone(),
                recipient: to.clone(),
            }),
            _ => None,
        };
        Ok(Self {
            id: job.id,
            name: job.name,
            agent_id: job.agent_id.filter(|value| is_non_empty_public_text(value)),
            effective_agent_id: job
                .effective_agent_id
                .filter(|value| is_non_empty_public_text(value)),
            config_revision: job
                .config_revision
                .filter(|value| is_non_empty_public_text(value)),
            session_bound: job.session_bound,
            form_read_only: job.form_read_only,
            message: job.message,
            model: job.model,
            schedule: job.schedule,
            delivery: job.delivery,
            target,
            enabled: job.enabled,
            system_managed: job.system_managed,
            created_at: iso_timestamp(job.created_at_ms).map_err(|_| "createdAt.invalid")?,
            updated_at: iso_timestamp(job.updated_at_ms).map_err(|_| "updatedAt.invalid")?,
            last_run,
            next_run,
            running_at,
        })
    }
}

pub(crate) fn project_job_response(job: JobResponse) -> Value {
    let mut value = Map::new();
    value.insert("id".to_owned(), Value::String(job.id));
    value.insert("name".to_owned(), Value::String(job.name));
    for (key, text) in [
        ("agentId", job.agent_id),
        ("effectiveAgentId", job.effective_agent_id),
        ("configRevision", job.config_revision),
        ("message", job.message),
        ("model", job.model),
    ] {
        if let Some(text) = text {
            value.insert(key.to_owned(), Value::String(text));
        }
    }
    if job.session_bound {
        value.insert("sessionBound".to_owned(), Value::Bool(true));
    }
    if job.form_read_only {
        value.insert("formReadOnly".to_owned(), Value::Bool(true));
    }
    value.insert(
        "schedule".to_owned(),
        project_schedule_response(job.schedule),
    );
    value.insert(
        "delivery".to_owned(),
        project_delivery_response(job.delivery),
    );
    if let Some(target) = job.target {
        value.insert("target".to_owned(), project_target_response(target));
    }
    value.insert("enabled".to_owned(), Value::Bool(job.enabled));
    value.insert("systemManaged".to_owned(), Value::Bool(job.system_managed));
    value.insert("createdAt".to_owned(), Value::String(job.created_at));
    value.insert("updatedAt".to_owned(), Value::String(job.updated_at));
    if let Some(last_run) = job.last_run {
        value.insert("lastRun".to_owned(), project_last_run_response(last_run));
    }
    if let Some(next_run) = job.next_run {
        value.insert("nextRun".to_owned(), Value::String(next_run));
    }
    if let Some(running_at) = job.running_at {
        value.insert("runningAt".to_owned(), Value::String(running_at));
    }
    Value::Object(value)
}

fn project_schedule_response(schedule: CronScheduleView) -> Value {
    match schedule {
        CronScheduleView::At { at } => serde_json::json!({ "kind": "at", "at": at }),
        CronScheduleView::Every {
            every_ms,
            anchor_ms,
        } => {
            let mut value = Map::new();
            value.insert("kind".to_owned(), Value::String("every".to_owned()));
            value.insert("everyMs".to_owned(), Value::from(every_ms));
            if let Some(anchor_ms) = anchor_ms {
                value.insert("anchorMs".to_owned(), Value::from(anchor_ms));
            }
            Value::Object(value)
        }
        CronScheduleView::Cron { expr, tz } => {
            let mut value = Map::new();
            value.insert("kind".to_owned(), Value::String("cron".to_owned()));
            value.insert("expr".to_owned(), Value::String(expr));
            if let Some(tz) = tz {
                value.insert("tz".to_owned(), Value::String(tz));
            }
            Value::Object(value)
        }
        CronScheduleView::OnExit => serde_json::json!({ "kind": "on-exit" }),
        CronScheduleView::Stream => serde_json::json!({ "kind": "stream" }),
    }
}

fn project_delivery_response(delivery: CronDeliveryView) -> Value {
    match delivery {
        CronDeliveryView::Default => serde_json::json!({ "mode": "default" }),
        CronDeliveryView::None => serde_json::json!({ "mode": "none" }),
        CronDeliveryView::Announce {
            channel,
            to,
            account_id,
        } => {
            let mut value = Map::new();
            value.insert("mode".to_owned(), Value::String("announce".to_owned()));
            if let Some(channel) = channel {
                value.insert("channel".to_owned(), Value::String(channel));
            }
            if let Some(to) = to {
                value.insert("to".to_owned(), Value::String(to));
            }
            if let Some(account_id) = account_id {
                value.insert("accountId".to_owned(), Value::String(account_id));
            }
            Value::Object(value)
        }
        CronDeliveryView::Webhook => serde_json::json!({ "mode": "webhook" }),
    }
}

fn project_target_response(target: TargetResponse) -> Value {
    let mut value = Map::new();
    value.insert("channelType".to_owned(), Value::String(target.channel_type));
    value.insert("channelId".to_owned(), Value::String(target.channel_id));
    value.insert("channelName".to_owned(), Value::String(target.channel_name));
    if let Some(recipient) = target.recipient {
        value.insert("recipient".to_owned(), Value::String(recipient));
    }
    Value::Object(value)
}

fn project_last_run_response(last_run: LastRunResponse) -> Value {
    let mut value = Map::new();
    value.insert("time".to_owned(), Value::String(last_run.time));
    value.insert("success".to_owned(), Value::Bool(last_run.success));
    if let Some(error) = last_run.error {
        value.insert("error".to_owned(), Value::String(error));
    }
    if let Some(duration) = last_run.duration {
        value.insert("duration".to_owned(), Value::from(duration));
    }
    Value::Object(value)
}

fn iso_timestamp(milliseconds: u64) -> Result<String, ()> {
    if milliseconds > MAX_ISO_TIMESTAMP_MS {
        return Err(());
    }
    let milliseconds = i64::try_from(milliseconds).map_err(|_| ())?;
    chrono::DateTime::from_timestamp_millis(milliseconds)
        .map(|value| value.to_rfc3339_opts(chrono::SecondsFormat::Millis, true))
        .ok_or(())
}

fn is_valid_public_schedule(schedule: &CronScheduleView) -> bool {
    match schedule {
        CronScheduleView::At { at } => is_non_empty_public_text(at),
        CronScheduleView::Every {
            every_ms,
            anchor_ms,
        } => {
            *every_ms <= MAX_SAFE_INTEGER
                && anchor_ms.is_none_or(|anchor| anchor <= MAX_SAFE_INTEGER)
        }
        CronScheduleView::Cron { expr, tz } => {
            is_non_empty_public_text(expr) && tz.as_deref().is_none_or(is_non_empty_public_text)
        }
        CronScheduleView::OnExit | CronScheduleView::Stream => true,
    }
}

fn is_valid_public_delivery(delivery: &CronDeliveryView) -> bool {
    match delivery {
        CronDeliveryView::Default | CronDeliveryView::None | CronDeliveryView::Webhook => true,
        CronDeliveryView::Announce {
            channel,
            to,
            account_id,
        } => {
            channel.as_deref().is_none_or(is_non_empty_public_text)
                && to.as_deref().is_none_or(is_non_empty_public_text)
                && account_id.as_deref().is_none_or(is_non_empty_public_text)
        }
    }
}

fn is_non_empty_public_text(value: &str) -> bool {
    !value.is_empty() && value.len() <= MAX_PUBLIC_TEXT_BYTES && !value.contains('\0')
}

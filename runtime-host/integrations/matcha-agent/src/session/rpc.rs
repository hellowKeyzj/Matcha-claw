use crate::client::{Client, Delivery, Error};
use platform::exchange::InvocationOutcome;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};
use tokio_util::sync::CancellationToken;

pub enum Failure {
    Native(Error),
    InvalidInput,
    InvalidReadback,
    HistoryChanged(Option<Error>),
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum FailureKind {
    Rejected,
    Unavailable,
    Unknown,
    Cancelled,
}

impl Failure {
    pub fn kind(&self) -> FailureKind {
        match self {
            Self::InvalidInput => FailureKind::Rejected,
            Self::InvalidReadback => FailureKind::Unknown,
            Self::HistoryChanged(_) => FailureKind::Unavailable,
            Self::Native(error) => {
                if error.is_cancelled() && error.delivery() == Delivery::NotSent {
                    return FailureKind::Cancelled;
                }
                match error.delivery() {
                    Delivery::NotSent => FailureKind::Unavailable,
                    Delivery::Unknown => FailureKind::Unknown,
                    Delivery::ResponseReceived => match error.code() {
                        Some(-32006) => FailureKind::Unknown,
                        Some(-32003 | -32005 | -32603) => FailureKind::Unavailable,
                        Some(_) => FailureKind::Rejected,
                        None => FailureKind::Unknown,
                    },
                }
            }
        }
    }
    fn native(&self) -> Option<&Error> {
        match self {
            Self::Native(error) | Self::HistoryChanged(Some(error)) => Some(error),
            _ => None,
        }
    }
    pub fn code(&self) -> Option<i64> {
        self.native().and_then(Error::code)
    }
    pub fn native_kind(&self) -> Option<&str> {
        self.native().map(Error::kind)
    }
    pub fn delivery(&self) -> Option<Delivery> {
        self.native().map(Error::delivery)
    }
    pub fn is_not_found(&self) -> bool {
        self.code() == Some(-32001)
    }
    pub fn data(&self) -> Option<&Value> {
        self.native().and_then(Error::data)
    }
    pub(crate) fn trace_summary(&self) -> Value {
        json!({
            "failureKind": match self {
                Self::Native(_) => "native",
                Self::InvalidInput => "invalidInput",
                Self::InvalidReadback => "invalidReadback",
                Self::HistoryChanged(_) => "historyChanged",
            },
            "outcome": match self.kind() {
                FailureKind::Rejected => "rejected",
                FailureKind::Unavailable => "unavailable",
                FailureKind::Unknown => "unknown",
                FailureKind::Cancelled => "cancelled",
            },
            "code": self.code(),
            "nativeKind": self.native_kind().map(|kind| match kind {
                "history_locate_task" | "history_read_task"
                | "history_projects_read" | "history_project_entry"
                | "history_project_metadata" | "history_source_metadata"
                | "history_source_ambiguous" | "history_chain_absent"
                | "history_home_resolve" | "history_path_metadata"
                | "history_path_resolve" | "history_workspace_resolve"
                | "history_session_mismatch" | "history_source_open"
                | "history_source_timestamp" | "history_source_read"
                | "history_timestamp" | "history_source_changed"
                | "history_jsonl_invalid" | "history_path_escape"
                | "history_workspace_mismatch" | "history_native_schema"
                | "history_parent_cycle"
                | "cancelled" | "deadline" | "connect_failed" | "upgrade_failed"
                | "protocol" | "events_sequence_gap" | "client_shutdown"
                | "unsupported_protocol" | "connection_closed" | "transport"
                | "connection_task_failed" | "http_rejected"
                | "invalid_params" | "invalid_endpoint" | "invalid_token"
                | "request_id_exhausted" => kind,
                _ => "other",
            }),
            "delivery": self.delivery().map(|delivery| match delivery {
                Delivery::NotSent => "notSent",
                Delivery::Unknown => "unknown",
                Delivery::ResponseReceived => "responseReceived",
            }),
        })
    }
    pub(crate) fn trace(&self, step: &'static str, method: Option<&'static str>, id: &str) {
        platform::trace::runtime_trace("matcha.session.read.failed", || {
            json!({
                "step": step,
                "method": method,
                "sessionHash": platform::trace::identifier_hash(id),
                "failure": self.trace_summary(),
            })
        });
    }
}
impl std::fmt::Debug for Failure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("SessionFailure")
            .field("kind", &self.kind())
            .field("code", &self.code())
            .finish()
    }
}
impl std::fmt::Display for Failure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Native session operation failed")
    }
}
impl std::error::Error for Failure {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        self.native().map(|error| error as &dyn std::error::Error)
    }
}

pub(crate) fn decode<T: DeserializeOwned>(value: Value) -> Result<T, Failure> {
    serde_json::from_value(value).map_err(|_| Failure::InvalidReadback)
}
pub(crate) async fn call(client: &Client, method: &str, params: Value) -> Result<Value, Failure> {
    client.call(method, params).await.map_err(Failure::Native)
}
pub(crate) async fn call_cancellable(
    client: &Client,
    method: &str,
    params: Value,
    cancel: &CancellationToken,
) -> Result<Value, Failure> {
    client
        .call_cancellable(method, params, cancel)
        .await
        .map_err(Failure::Native)
}
pub(crate) fn outcome<T>(result: Result<T, Failure>) -> InvocationOutcome<T, Failure> {
    match result {
        Ok(value) => InvocationOutcome::Succeeded(value),
        Err(error) => match error.kind() {
            FailureKind::Unknown => InvocationOutcome::Unknown,
            FailureKind::Cancelled => InvocationOutcome::Cancelled,
            _ => InvocationOutcome::TargetRejected(error),
        },
    }
}
pub(crate) async fn bound(
    client: &Client,
    identity: &sessions_module::state::SessionIdentity,
    id: Option<&str>,
) -> Result<super::model::SessionRecord, Failure> {
    let (agent, native) =
        super::projection::parse_session_key(&identity.session_key).ok_or(Failure::InvalidInput)?;
    if identity.validate().is_err()
        || identity.provider() != sessions_module::state::SessionProvider::MatchaAgent
        || identity.endpoint.runtime_instance_id != "local"
        || identity.endpoint.kind != "native-runtime"
        || identity.agent_id != agent
        || id.is_some_and(|id| id != native)
    {
        return Err(Failure::InvalidInput);
    }
    get(client, native, Some(agent)).await
}

pub async fn get(
    client: &Client,
    id: &str,
    agent: Option<&str>,
) -> Result<super::model::SessionRecord, Failure> {
    if !super::model::SessionId::is_valid(id) {
        return Err(Failure::InvalidInput);
    }
    let record: super::model::SessionRecord = decode(
        call(client, "sessions.get", json!({"sessionId":id}))
            .await
            .inspect_err(|error| error.trace("session.rpc", Some("sessions.get"), id))?,
    )
    .inspect_err(|error| error.trace("session.record_decode", Some("sessions.get"), id))?;
    if !record.validate(id, agent) {
        Failure::InvalidReadback.trace("session.record_identity", Some("sessions.get"), id);
        return Err(Failure::InvalidReadback);
    }
    Ok(record)
}

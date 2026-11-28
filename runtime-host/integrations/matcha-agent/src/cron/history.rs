use std::collections::{HashSet, VecDeque};

use ::cron::{
    CronHistoryCommand, CronHistoryMessageView, CronHistoryRole, CronHistoryView,
    CronRunHistoryFailure,
};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::{
    client::{Client, Error},
    session::model::{SessionId, valid_agent_id},
};

use super::{projection::Receipt, rejected};

pub(super) async fn receipts(
    client: &Client,
    id: &str,
    limit: u64,
) -> Result<Vec<Receipt>, CronRunHistoryFailure> {
    let mut value = client
        .call("schedules.history", json!({"id":id,"limit":limit}))
        .await
        .map_err(read_failure)?;
    if value.get("id").and_then(Value::as_str) != Some(id) {
        return Err(CronRunHistoryFailure::Protocol);
    }
    let receipts: Vec<Receipt> = serde_json::from_value(
        value
            .get_mut("receipts")
            .map(Value::take)
            .ok_or(CronRunHistoryFailure::Protocol)?,
    )
    .map_err(|_| CronRunHistoryFailure::Protocol)?;
    if receipts.len() as u64 > limit
        || receipts
            .iter()
            .any(|receipt| receipt.schedule_id != id || receipt.receipt_id.is_empty())
    {
        return Err(CronRunHistoryFailure::Protocol);
    }
    Ok(receipts)
}

fn read_failure(error: Error) -> CronRunHistoryFailure {
    match (error.code(), error.kind()) {
        (None, "protocol") => CronRunHistoryFailure::Protocol,
        (None, "deadline") => CronRunHistoryFailure::Deadline,
        _ if rejected(&error) => CronRunHistoryFailure::Rejected,
        _ => CronRunHistoryFailure::Unavailable,
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SessionHistory {
    session_id: SessionId,
    agent_id: String,
    history: Page,
}

#[derive(Deserialize)]
struct Page {
    total: usize,
    messages: Vec<Value>,
}

async fn page(
    client: &Client,
    session_id: &str,
    agent_id: &str,
    offset: usize,
    limit: usize,
) -> Result<Page, CronRunHistoryFailure> {
    let value = client
        .call(
            "sessions.get",
            json!({"sessionId":session_id,"history":true,"offset":offset,"limit":limit}),
        )
        .await
        .map_err(read_failure)?;
    let session: SessionHistory =
        serde_json::from_value(value).map_err(|_| CronRunHistoryFailure::Protocol)?;
    if !valid_agent_id(&session.agent_id)
        || session.history.messages.len() != limit.min(session.history.total.saturating_sub(offset))
    {
        return Err(CronRunHistoryFailure::Protocol);
    }
    if session.session_id.as_str() != session_id || session.agent_id != agent_id {
        return Err(CronRunHistoryFailure::Rejected);
    }
    Ok(session.history)
}

pub(super) async fn load(
    client: Client,
    command: &CronHistoryCommand,
) -> Result<CronHistoryView, CronRunHistoryFailure> {
    let receipts = receipts(&client, command.job_id(), command.limit()).await?;
    let limit = usize::try_from(command.limit()).map_err(|_| CronRunHistoryFailure::Protocol)?;
    let mut seen = HashSet::new();
    // Pick each session's latest eligible receipt before reversing into display order.
    let sessions: Vec<_> = receipts
        .iter()
        .filter(|receipt| !matches!(receipt.status.as_str(), "missed" | "rejected"))
        .filter_map(|receipt| receipt.session_id.as_deref())
        .filter(|&id| {
            command
                .run_session_id()
                .is_none_or(|expected| expected == id)
                && seen.insert(id)
        })
        .collect();
    if command.run_session_id().is_some() && sessions.is_empty() {
        return Err(CronRunHistoryFailure::Rejected);
    }

    let mut messages = VecDeque::new();
    for session_id in sessions.into_iter().rev() {
        let first = page(&client, session_id, command.agent_id(), 0, limit).await?;
        let latest = if first.total > limit {
            let offset = first.total - limit;
            drop(first);
            page(&client, session_id, command.agent_id(), offset, limit).await?
        } else {
            first
        };
        for item in latest.messages {
            let Some(message) = item.get("message") else {
                continue;
            };
            let role = match message.get("role").and_then(Value::as_str) {
                Some("user") => CronHistoryRole::User,
                Some("assistant") => CronHistoryRole::Assistant,
                _ => continue,
            };
            let text = match message.get("content") {
                Some(Value::String(text)) => text.clone(),
                Some(Value::Array(blocks)) => blocks
                    .iter()
                    .filter(|block| block.get("type").and_then(Value::as_str) == Some("text"))
                    .filter_map(|block| block.get("text").and_then(Value::as_str))
                    .collect::<Vec<_>>()
                    .join("\n"),
                _ => return Err(CronRunHistoryFailure::Protocol),
            };
            if !text.is_empty() {
                if messages.len() == limit {
                    messages.pop_front();
                }
                messages.push_back(CronHistoryMessageView { role, text });
            }
        }
    }
    Ok(CronHistoryView {
        messages: messages.into(),
    })
}

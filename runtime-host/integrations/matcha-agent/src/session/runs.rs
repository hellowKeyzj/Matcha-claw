use std::collections::HashSet;

use serde::Deserialize;
use serde_json::json;
use tokio_util::sync::CancellationToken;

use super::{
    model::{RunRecord, RunStatus},
    rpc::{self, Failure},
};
use crate::client::Client;

const PAGE_LIMIT: usize = 100;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Page {
    pub(crate) runs: Vec<RunRecord>,
    pub(crate) current_run: Option<RunRecord>,
    pub(crate) latest_seq: u64,
    next_before_run_id: Option<String>,
}

pub(crate) async fn page(
    client: &Client,
    session_id: &str,
    before: Option<&str>,
    cancellation: &CancellationToken,
) -> Result<Page, Failure> {
    let page = read_page(client, session_id, before, cancellation).await?;
    let mut ids = HashSet::with_capacity(page.runs.len().min(PAGE_LIMIT));
    validate_page(&page, session_id, before, |id| ids.insert(id))?;
    Ok(page)
}

async fn read_page(
    client: &Client,
    session_id: &str,
    before: Option<&str>,
    cancellation: &CancellationToken,
) -> Result<Page, Failure> {
    let mut params = json!({"sessionId":session_id,"limit":PAGE_LIMIT});
    if let Some(before) = before {
        params["beforeRunId"] = json!(before);
    }
    let value = rpc::call_cancellable(client, "runs.list", params, cancellation).await?;
    if value.get("currentRun").is_none() || value.get("nextBeforeRunId").is_none() {
        return Err(Failure::InvalidReadback);
    }
    rpc::decode(value)
}

fn validate_page<'a>(
    page: &'a Page,
    session_id: &str,
    before: Option<&str>,
    mut insert_run_id: impl FnMut(&'a str) -> bool,
) -> Result<(), Failure> {
    if page.latest_seq > sessions_module::state::MAX_SAFE_INTEGER
        || page.runs.len() > PAGE_LIMIT
        || page
            .current_run
            .as_ref()
            .is_some_and(|run| !run.validate(session_id))
        || page.runs.iter().any(|run| {
            !run.validate(session_id)
                || Some(run.run_id.as_str()) == before
                || !insert_run_id(run.run_id.as_str())
        })
        || page
            .next_before_run_id
            .as_deref()
            .is_some_and(|next| page.runs.last().map(|run| run.run_id.as_str()) != Some(next))
    {
        return Err(Failure::InvalidReadback);
    }
    Ok(())
}

pub(crate) struct Pending {
    pub(crate) runs: Vec<RunRecord>,
    pub(crate) has_unknown_outcome: bool,
}

pub(crate) async fn pending(
    client: &Client,
    session_id: &str,
    cancellation: &CancellationToken,
) -> Result<Pending, Failure> {
    let mut pending = Pending {
        runs: Vec::new(),
        has_unknown_outcome: false,
    };
    let mut ids = HashSet::new();
    let mut before = None;
    // Validate the whole listing before the caller cancels any collected run.
    loop {
        let page = read_page(client, session_id, before.as_deref(), cancellation).await?;
        validate_page(&page, session_id, before.as_deref(), |id| {
            ids.insert(id.to_owned())
        })?;
        for run in page.runs {
            if !run.status.terminal() {
                pending.runs.push(run);
            } else if run.status == RunStatus::OutcomeUnknown {
                pending.has_unknown_outcome = true;
            }
        }
        before = page.next_before_run_id;
        if before.is_none() {
            return Ok(pending);
        }
    }
}

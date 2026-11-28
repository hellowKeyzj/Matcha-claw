use std::collections::HashSet;

use runtime_directory::RuntimeDriverIdentity;
use serde::Deserialize;
use serde_json::json;
use sessions_module::{
    session_catalog::{SessionCatalog, SessionCatalogEntry},
    state::SessionModelState,
};

use crate::{
    client::Client,
    session::{
        model::{SessionId, SessionRecord},
        projection::session_key,
        rpc::{self, Failure},
    },
};

const PAGE_SIZE: usize = 100;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Page {
    sessions: Vec<SessionRecord>,
    // An explicit null ends traversal; an omitted cursor is not a complete reply.
    #[serde(deserialize_with = "Deserialize::deserialize")]
    next_before_session_id: Option<SessionId>,
}

pub(super) async fn load(
    client: &Client,
    identity: &RuntimeDriverIdentity,
) -> Result<SessionCatalog, Failure> {
    Ok(SessionCatalog {
        sessions: records(client)
            .await?
            .into_iter()
            .map(|record| project(record, identity))
            .collect(),
    })
}

async fn records(client: &Client) -> Result<Vec<SessionRecord>, Failure> {
    let mut records = Vec::new();
    let mut prior_page_ids = HashSet::new();
    let mut before = None::<SessionId>;
    let mut restarted = false;
    loop {
        let mut params = json!({"limit": PAGE_SIZE});
        if let Some(id) = &before {
            params["beforeSessionId"] = json!(id);
        }
        let value = match rpc::call(client, "sessions.list", params).await {
            // The native anchor can be deleted between pages. Discard that traversal.
            Err(error) if before.is_some() && error.is_not_found() => {
                if restarted {
                    return Err(Failure::InvalidReadback);
                }
                records.clear();
                prior_page_ids.clear();
                before = None;
                restarted = true;
                continue;
            }
            result => result?,
        };
        let page: Page = rpc::decode(value)?;
        if page
            .sessions
            .iter()
            .any(|record| !record.valid_fields() || prior_page_ids.contains(&record.session_id))
            || page.next_before_session_id.as_ref().is_some_and(|next| {
                page.sessions.last().map(|record| &record.session_id) != Some(next)
            })
        {
            return Err(Failure::InvalidReadback);
        }
        // Only earlier pages participate in duplicate checks.
        prior_page_ids.extend(page.sessions.iter().map(|record| record.session_id.clone()));
        records.extend(page.sessions);
        before = page.next_before_session_id;
        if before.is_none() {
            return Ok(records);
        }
    }
}

fn project(record: SessionRecord, identity: &RuntimeDriverIdentity) -> SessionCatalogEntry {
    let id = record.session_id.as_str();
    let model_state = record
        .model
        .as_deref()
        .and_then(|model| SessionModelState::selected_from_ref(model).ok())
        .map(|mut model| {
            model.selection_id = record.model_selection_id;
            model
        });
    SessionCatalogEntry {
        endpoint: identity.endpoint(),
        key: session_key(&record.agent_id, id),
        agent_id: record.agent_id,
        endpoint_session_id: id.to_owned(),
        ownership: None,
        label: record.title,
        display_name: record.display_name,
        model_state,
        updated_at: Some(record.updated_at_ms),
        preferred: Some(false),
        protocol_id: Some(identity.protocol_id().to_owned()),
        runtime_endpoint_id: Some(identity.endpoint_id()),
    }
}

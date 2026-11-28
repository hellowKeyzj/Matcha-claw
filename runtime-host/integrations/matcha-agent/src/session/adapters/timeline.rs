use crate::{
    client::Client,
    session::{
        history, normalization, projection,
        rpc::{self, Failure, FailureKind},
        runs,
    },
};
use std::{collections::HashSet, time::Instant};

use serde_json::{Value, json};
use sessions_module::{
    session_history::{
        SessionHistoryCommand, SessionHistoryFailure, SessionHistoryMessage, SessionHistoryOutcome,
        SessionHistoryRole, SessionHistoryView,
    },
    state::{
        ItemStatus, MAX_ITEMS, MAX_TOOLS, MissingFact, SessionCompleteness, SessionFact,
        SessionItem, SessionView, ToolView,
    },
    timeline::{self, UnavailableReason},
};

pub(super) async fn read(
    client: &Client,
    command: &timeline::Command,
    epoch: u64,
) -> Result<SessionView, Failure> {
    let context = platform::trace::enabled().then(|| json!({
        "sessionHash": command.endpoint_session_id().map(platform::trace::identifier_hash),
        "publicSessionHash": platform::trace::identifier_hash(&command.identity().session_key),
        "epoch": epoch, "limit": command.limit(), "offset": command.offset(),
        "direction": match command.direction() {
            timeline::Direction::Latest => "latest", timeline::Direction::Older => "older", timeline::Direction::Newer => "newer",
        },
        "inputIdCount": command.input_ids().len(),
    }));
    if let Some(context) = &context {
        platform::trace::runtime_trace("matcha.session.timeline.read.begin", || context.clone());
    }
    let started = context.as_ref().map(|_| Instant::now());
    let result = read_view(client, command, epoch).await;
    if let Some(started) = started {
        let elapsed_ms = started.elapsed().as_secs_f64() * 1000.0;
        platform::trace::runtime_trace("matcha.session.timeline.read.end", || {
            json!({
                "read": context, "succeeded": result.is_ok(), "readElapsedMs": elapsed_ms,
                "itemCount": result.as_ref().ok().map(|view| match &view.items {
                    SessionFact::Complete(items) | SessionFact::Incomplete { facts: items, .. } => items.len(), _ => 0,
                }),
                "inputReceiptCount": result.as_ref().ok().and_then(|view| view.input_receipts.as_ref()).map(Vec::len),
            })
        });
    }
    result
}
async fn read_view(
    client: &Client,
    command: &timeline::Command,
    epoch: u64,
) -> Result<SessionView, Failure> {
    let record = rpc::bound(client, command.identity(), command.endpoint_session_id())
        .await
        .inspect_err(|error| {
            if let Some((_, id)) = projection::parse_session_key(&command.identity().session_key) {
                error.trace("timeline.bound", Some("sessions.get"), id);
            }
        })?;
    let (page, mut window) = history::window(
        client,
        record.session_id.as_str(),
        &record.agent_id,
        command.direction(),
        command.limit(),
        command.offset(),
        (!command.input_ids().is_empty()).then_some(command.input_ids()),
    )
    .await?;
    let mut groups = Vec::new();
    let mut item_count = 0;
    let mut tool_ids = HashSet::new();
    let reverse = !matches!(command.direction(), timeline::Direction::Newer);
    for position in 0..page.messages.len() {
        let index = if reverse {
            page.messages.len() - 1 - position
        } else {
            position
        };
        let raw = &page.messages[index];
        let managed_input = raw.get("uuid").and_then(Value::as_str).is_some_and(|uuid| {
            page.managed_input_message_ids
                .iter()
                .any(|input| input == uuid)
        });
        let mut group = Vec::new();
        for message in normalization::messages(raw, managed_input).inspect_err(|error| {
            error.trace("timeline.normalize", None, record.session_id.as_str());
        })? {
            if let Some(projected) =
                projection::message(&message.row, ItemStatus::Final, record.session_id.as_str())
                    .inspect_err(|error| {
                        error.trace(
                            "timeline.message_projection",
                            None,
                            record.session_id.as_str(),
                        );
                    })?
            {
                group.push(projected);
            }
        }
        let next_item_count =
            item_count + group.iter().filter(|message| message.retain_item).count();
        // Never split a raw row at the display budget: native offsets cannot
        // resume in the middle of its normalized SDK messages.
        if next_item_count > MAX_ITEMS
            || group.iter().flat_map(|message| &message.tools).any(|tool| {
                tool_ids.insert(tool.tool_call_id.clone()) && tool_ids.len() > MAX_TOOLS
            })
        {
            if reverse {
                window.window_start_offset += index as u64 + 1;
                window.has_more = true;
            } else {
                window.window_end_offset = window.window_start_offset + index as u64;
                window.has_newer = window.window_end_offset < window.total_item_count;
                window.is_at_latest = !window.has_newer;
            }
            break;
        }
        item_count = next_item_count;
        groups.push(group);
    }
    if reverse {
        groups.reverse();
    }
    let mut items = Vec::with_capacity(item_count);
    let mut tools = Vec::<ToolView>::new();
    for message in groups.into_iter().flatten() {
        if items
            .iter()
            .any(|item: &SessionItem| item.item_id() == message.item.item_id())
        {
            Failure::InvalidReadback.trace(
                "timeline.duplicate_item",
                None,
                record.session_id.as_str(),
            );
            return Err(Failure::InvalidReadback);
        }
        let mut item = message.item;
        if let SessionItem::UserMessage {
            message_id: Some(message_id),
            input_ids,
            ..
        } = &mut item
        {
            if let Some(input) = page
                .input_messages
                .iter()
                .find(|input| input.message_id == *message_id)
            {
                if sessions_module::state::valid_input_ids(std::slice::from_ref(&input.request_id))
                {
                    input_ids.push(input.request_id.clone());
                }
            }
        }
        if message.retain_item {
            items.push(item);
        }
        for tool in message.tools {
            projection::merge_tool(&mut tools, tool).inspect_err(|error| {
                error.trace("timeline.merge_tool", None, record.session_id.as_str());
            })?;
        }
    }
    let mut view = sessions_module::state::SessionState::new(command.identity().clone(), epoch)
        .map_err(|_| Failure::InvalidInput)
        .inspect_err(|error| error.trace("timeline.state", None, record.session_id.as_str()))?
        .view();
    view.endpoint_session_id = Some(record.session_id.as_str().to_owned());
    view.input_receipts = page.input_receipts;
    view.goal = sessions_module::goal::SessionGoalView::Unsupported;
    view.model_state = record
        .model
        .as_deref()
        .and_then(|model| sessions_module::state::SessionModelState::selected_from_ref(model).ok());
    if let Some(model) = &mut view.model_state {
        model.selection_id = record.model_selection_id;
    }
    view.items = SessionFact::Incomplete {
        facts: items,
        gaps: vec![MissingFact::BoundedHistory],
    };
    view.tools = SessionFact::Incomplete {
        facts: tools,
        gaps: vec![MissingFact::EventOnly],
    };
    view.window = SessionFact::Complete(window);
    view.completeness = SessionCompleteness::Incomplete {
        missing: vec![
            MissingFact::Catalog,
            MissingFact::Usage,
            MissingFact::Artifacts,
            MissingFact::ContextTokens,
            MissingFact::Tasks,
            MissingFact::ReplayCursor,
            MissingFact::PartialRuntime,
            MissingFact::EventOnly,
        ],
    };
    view.validate()
        .map_err(|_| Failure::InvalidReadback)
        .inspect_err(|error| {
            error.trace("timeline.view_validate", None, record.session_id.as_str())
        })?;
    Ok(view)
}
pub(super) async fn load(
    client: &Client,
    command: timeline::Command,
    epoch: u64,
) -> timeline::Outcome {
    let result = async {
        let mut view = read(client, &command, epoch).await?;
        let id = view
            .endpoint_session_id
            .as_deref()
            .ok_or(Failure::InvalidReadback)?;
        let runs = runs::page(client, id, None, &tokio_util::sync::CancellationToken::new())
            .await
            .inspect_err(|error| error.trace("timeline.runs", Some("runs.list"), id))?;
        for run in runs.runs.iter().chain(runs.current_run.iter()) {
            run.update_timing(&mut view);
        }
        view.validate().map_err(|_| Failure::InvalidReadback)?;
        Ok::<_, Failure>(view)
    }
    .await;
    match result {
        Ok(view) => timeline::Outcome::Incomplete(view),
        Err(error) => timeline::Outcome::unavailable(reason(&error)),
    }
}
fn reason(error: &Failure) -> UnavailableReason {
    if error.is_not_found() {
        return UnavailableReason::MatchaReadNotFound;
    }
    match error.kind() {
        FailureKind::Rejected => UnavailableReason::RuntimeTargetRejected,
        FailureKind::Unknown => UnavailableReason::MatchaReadUnknown,
        _ => UnavailableReason::MatchaReadUnavailable,
    }
}
pub(super) async fn history(
    client: &Client,
    command: SessionHistoryCommand,
) -> SessionHistoryOutcome {
    let result = async {
        let (agent, id) =
            projection::parse_session_key(command.session_key()).ok_or(Failure::InvalidInput)?;
        if command.endpoint()
            != &runtime_directory::RuntimeDriverIdentity::matcha_agent().endpoint()
            || command
                .endpoint_session_id()
                .is_some_and(|native_id| native_id != id)
        {
            return Err(Failure::InvalidInput);
        }
        rpc::get(client, id, Some(agent)).await?;
        let limit = command
            .limit()
            .and_then(|limit| usize::try_from(limit).ok())
            .unwrap_or(200)
            .min(200);
        let (page, _) = history::window(
            client,
            id,
            agent,
            timeline::Direction::Latest,
            limit,
            None,
            None,
        )
        .await?;
        let mut messages = Vec::new();
        for row in page.messages {
            let role = match row.get("type").and_then(Value::as_str) {
                Some("user") => SessionHistoryRole::User,
                Some("assistant") => SessionHistoryRole::Assistant,
                _ => continue,
            };
            // Plain history has no preview/completeness field. Never return the
            // bounded timeline aggregate as if it were the full native text.
            let text = match row
                .pointer("/message/content")
                .or_else(|| row.get("content"))
            {
                Some(Value::String(text)) => text.clone(),
                Some(Value::Array(blocks)) => blocks
                    .iter()
                    .filter(|block| block.get("type").and_then(Value::as_str) == Some("text"))
                    .map(|block| {
                        block
                            .get("text")
                            .and_then(Value::as_str)
                            .ok_or(Failure::InvalidReadback)
                    })
                    .collect::<Result<Vec<_>, _>>()?
                    .concat(),
                None | Some(Value::Null) => String::new(),
                _ => return Err(Failure::InvalidReadback),
            };
            messages.push(SessionHistoryMessage { role, text });
        }
        Ok(SessionHistoryView { messages })
    }
    .await;
    match result {
        Ok(view) => SessionHistoryOutcome::Loaded(view),
        Err(error) => SessionHistoryOutcome::Failed(match error.kind() {
            FailureKind::Rejected => SessionHistoryFailure::Rejected,
            FailureKind::Unknown => SessionHistoryFailure::Protocol,
            _ => SessionHistoryFailure::Unavailable,
        }),
    }
}
pub(super) async fn content(
    client: &Client,
    command: timeline::ContentCommand,
) -> timeline::ContentOutcome {
    match tokio::time::timeout(
        crate::client::REQUEST_DEADLINE,
        crate::session::content::load(client, &command),
    )
    .await
    {
        Ok(Ok(chunk)) => timeline::ContentOutcome::Complete(chunk),
        Ok(Err(error)) => timeline::ContentOutcome::unavailable(reason(&error)),
        Err(_) => timeline::ContentOutcome::unavailable(UnavailableReason::MatchaReadUnavailable),
    }
}

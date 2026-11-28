use sessions_module::{
    state::{ItemStatus, MAX_SEGMENTS, SessionContent, SessionItem},
    timeline::{ContentChunk, ContentCommand},
};
use sha2::{Digest, Sha256};

use super::{
    history,
    model::SessionId,
    normalization, projection,
    rpc::{self, Failure},
};
use crate::client::Client;

const PREFIX: &str = "ma-text:1:";

pub(super) fn text_digest(text: &str, thinking: bool) -> Sha256 {
    let mut digest = Sha256::new();
    digest.update([u8::from(thinking)]);
    digest.update(text.as_bytes());
    digest
}

pub(super) fn reference(
    session_id: &str,
    uuid: &str,
    index: usize,
    text: &str,
    thinking: bool,
) -> String {
    format!(
        "{PREFIX}{session_id}:{uuid}:{index}:{:x}",
        text_digest(text, thinking).finalize()
    )
}

pub(super) fn matches_digest(content_ref: &str, digest: &Sha256) -> bool {
    content_ref
        .strip_prefix(PREFIX)
        .and_then(|body| body.rsplit_once(':'))
        .is_some_and(|(_, expected)| expected == format!("{:x}", digest.clone().finalize()))
}

pub(super) async fn load(
    client: &Client,
    command: &ContentCommand,
) -> Result<ContentChunk, Failure> {
    let content_ref = command.content_ref();
    let (session_id, body) = content_ref
        .strip_prefix(PREFIX)
        .and_then(|body| body.split_once(':'))
        .ok_or(Failure::InvalidInput)?;
    let (location, digest) = body.rsplit_once(':').ok_or(Failure::InvalidInput)?;
    let (message_id, index) = location.rsplit_once(':').ok_or(Failure::InvalidInput)?;
    let index = index.parse::<usize>().map_err(|_| Failure::InvalidInput)?;
    if !SessionId::is_valid(session_id)
        || index >= MAX_SEGMENTS
        || digest.len() != 64
        || !digest
            .bytes()
            .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
        || projection::parse_session_key(command.session_key()).map(|(_, id)| id)
            != Some(session_id)
    {
        return Err(Failure::InvalidInput);
    }
    projection::id(message_id).map_err(|_| Failure::InvalidInput)?;
    let record = rpc::bound(client, command.identity(), command.endpoint_session_id()).await?;
    let start = usize::try_from(command.offset()).map_err(|_| Failure::InvalidInput)?;
    let mut offset = 0;
    loop {
        let page = history::page(client, session_id, &record.agent_id, offset, 200, None).await?;
        for raw in &page.messages {
            let Some(uuid) = raw["uuid"].as_str() else {
                continue;
            };
            if uuid != message_id && !message_id.starts_with(normalization::split_uuid_base(uuid)) {
                continue;
            }
            let managed = page
                .managed_input_message_ids
                .iter()
                .any(|input| input == uuid);
            for message in normalization::messages(raw, managed)
                .inspect_err(|error| error.trace("content.normalize", None, session_id))?
            {
                if message.row["uuid"].as_str() != Some(message_id) {
                    continue;
                }
                let Some(projected) =
                    projection::message(&message.row, ItemStatus::Final, session_id)?
                else {
                    continue;
                };
                let segments = match &projected.item {
                    SessionItem::AssistantTurn { segments, .. } => segments,
                    SessionItem::UserMessage { content, .. } => content,
                    SessionItem::System { .. } => continue,
                };
                // The native chain must still project the exact reference, not merely
                // contain a row with the same SDK UUID or a block with the same length.
                if !segments.iter().any(|segment| matches!(segment,
                    SessionContent::LargeText { content_ref: candidate, .. } if candidate == content_ref
                )) {
                    continue;
                }
                let block = message.source.block(index)?;
                let text = block
                    .as_str()
                    .or_else(|| normalization::text_block(block))
                    .ok_or(Failure::InvalidReadback)?;
                let tail = text.get(start..).ok_or(Failure::InvalidInput)?;
                let chunk = projection::prefix(tail, command.limit());
                if chunk.is_empty() && !tail.is_empty() {
                    return Err(Failure::InvalidInput);
                }
                let next = start + chunk.len();
                return Ok(ContentChunk {
                    content_ref: content_ref.to_owned(),
                    offset: command.offset(),
                    text: chunk.to_owned(),
                    next_offset: next as u64,
                    total_bytes: text.len() as u64,
                    complete: next == text.len(),
                });
            }
        }
        match page.next_offset {
            Some(next) => offset = next,
            None => {
                let error = Failure::HistoryChanged(None);
                error.trace(
                    "content.source_missing_or_changed",
                    Some("sessions.get"),
                    session_id,
                );
                return Err(error);
            }
        }
    }
}

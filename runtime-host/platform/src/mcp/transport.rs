use std::io;

use serde_json::Value;
use tokio::io::{AsyncWrite, AsyncWriteExt};

use super::{
    DecodeError, Framing, RequestId,
    protocol::{MAX_BODY_BYTES, framing_start},
};

#[derive(Default)]
pub(super) struct FrameDecoder {
    buffer: Vec<u8>,
    consumed: usize,
    state: Option<FrameState>,
}

#[derive(Clone, Copy)]
enum FrameState {
    JsonLine {
        scanned: usize,
    },
    Body {
        header_bytes: usize,
        body_bytes: usize,
    },
}

pub(super) struct Frame<'a> {
    pub framing: Framing,
    pub payload: &'a [u8],
}

impl FrameDecoder {
    pub(super) fn extend(&mut self, bytes: &[u8]) {
        if self.consumed != 0 {
            self.buffer.drain(..self.consumed);
            self.consumed = 0;
        }
        self.buffer.extend_from_slice(bytes);
    }

    pub(super) fn next(&mut self, eof: bool) -> Result<Option<Frame<'_>>, (Framing, DecodeError)> {
        let buffer = &self.buffer[self.consumed..];
        if buffer.is_empty() {
            return Ok(None);
        }
        let state = match self.state {
            Some(state) => state,
            None => match framing_start(buffer).map_err(|error| (Framing::JsonLines, error))? {
                Some((Framing::JsonLines, scanned)) => FrameState::JsonLine { scanned },
                Some((Framing::ContentLength { body_bytes }, header_bytes)) => FrameState::Body {
                    header_bytes,
                    body_bytes,
                },
                None if eof => return Err((Framing::JsonLines, DecodeError::MalformedHeader)),
                None => return Ok(None),
            },
        };
        let (framing, payload, consumed) = match state {
            FrameState::JsonLine { scanned } => {
                let newline = buffer[scanned..]
                    .iter()
                    .position(|byte| *byte == b'\n')
                    .map(|offset| scanned + offset);
                let line = &buffer[..newline.unwrap_or(buffer.len())];
                let payload = line.strip_suffix(b"\r").unwrap_or(line);
                if payload.len() > MAX_BODY_BYTES {
                    return Err((Framing::JsonLines, DecodeError::BodyTooLarge));
                }
                let consumed = match newline {
                    Some(end) => end + 1,
                    None if eof => buffer.len(),
                    None => {
                        self.state = Some(FrameState::JsonLine {
                            scanned: buffer.len(),
                        });
                        return Ok(None);
                    }
                };
                (Framing::JsonLines, payload, consumed)
            }
            FrameState::Body {
                header_bytes,
                body_bytes,
            } => {
                let framing = Framing::ContentLength { body_bytes };
                let total = header_bytes + body_bytes;
                if buffer.len() < total {
                    if eof {
                        return Err((framing, DecodeError::MalformedJson));
                    }
                    self.state = Some(state);
                    return Ok(None);
                }
                (framing, &buffer[header_bytes..total], total)
            }
        };
        self.consumed += consumed;
        self.state = None;
        Ok(Some(Frame { framing, payload }))
    }
}

pub(super) fn extract_request_id(payload: &[u8]) -> Option<RequestId> {
    let value = serde_json::from_slice::<Value>(payload).ok()?;
    match value.as_object()?.get("id")? {
        Value::Null => Some(RequestId::Null),
        Value::String(value) => Some(RequestId::String(value.clone())),
        Value::Number(value) => Some(RequestId::Number(value.clone())),
        _ => None,
    }
}

pub(super) async fn write_message<W: AsyncWrite + Unpin>(
    output: &mut W,
    framing: Framing,
    response: &[u8],
) -> io::Result<()> {
    match framing {
        Framing::JsonLines => {
            output.write_all(response).await?;
            output.write_all(b"\n").await?;
        }
        Framing::ContentLength { .. } => {
            let header = format!("Content-Length: {}\r\n\r\n", response.len());
            output.write_all(header.as_bytes()).await?;
            output.write_all(response).await?;
        }
    }
    output.flush().await
}

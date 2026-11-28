use std::io;

use platform::loopback::{BodyPolicy, Request, RequestHead, Response};
use tokio::{io::AsyncReadExt, net::TcpStream};

const MAX_HEADER_BYTES: usize = 8 * 1024;
const MAX_HEADERS: usize = 32;

pub(super) struct RequestParts {
    pub(super) head: RequestHead,
    buffered_body: Vec<u8>,
}

pub(super) async fn read_head(
    stream: &mut TcpStream,
) -> io::Result<Result<RequestParts, Response>> {
    let mut bytes = [0_u8; MAX_HEADER_BYTES];
    let mut filled = 0;
    let header_end = loop {
        if filled == bytes.len() {
            return Ok(Err(Response::bad_request()));
        }
        let read = stream.read(&mut bytes[filled..]).await?;
        if read == 0 {
            return Ok(Err(Response::bad_request()));
        }
        let scan_from = filled.saturating_sub(3);
        filled += read;
        if let Some(end) = bytes[scan_from..filled]
            .windows(4)
            .position(|value| value == b"\r\n\r\n")
        {
            break scan_from + end + 4;
        }
    };
    let header = match std::str::from_utf8(&bytes[..header_end]) {
        Ok(value) => value,
        Err(_) => return Ok(Err(Response::bad_request())),
    };
    let mut lines = header.split("\r\n");
    let Some(start) = lines.next() else {
        return Ok(Err(Response::bad_request()));
    };
    let mut start = start.split(' ');
    let (Some(method), Some(path), Some("HTTP/1.1"), None) =
        (start.next(), start.next(), start.next(), start.next())
    else {
        return Ok(Err(Response::bad_request()));
    };
    if !is_token(method)
        || path.is_empty()
        || path
            .chars()
            .any(|ch| ch.is_ascii_control() || ch.is_whitespace())
    {
        return Ok(Err(Response::bad_request()));
    }
    let mut headers = Vec::new();
    let mut content_length = None;
    for line in lines.take_while(|line| !line.is_empty()) {
        let Some((name, value)) = line.split_once(':') else {
            return Ok(Err(Response::bad_request()));
        };
        if !is_token(name)
            || headers.len() == MAX_HEADERS
            || value
                .bytes()
                .any(|byte| byte.is_ascii_control() && byte != b'\t')
        {
            return Ok(Err(Response::bad_request()));
        }
        let name = name.to_ascii_lowercase();
        if headers.iter().any(|(existing, _)| existing == &name) {
            return Ok(Err(Response::bad_request()));
        }
        let value = value.trim_matches([' ', '\t']);
        match name.as_str() {
            "content-length" if value.bytes().all(|byte| byte.is_ascii_digit()) => {
                let Ok(length) = value.parse() else {
                    return Ok(Err(Response::bad_request()));
                };
                content_length = Some(length);
            }
            "content-length" | "transfer-encoding" => return Ok(Err(Response::bad_request())),
            _ => {}
        }
        headers.push((name, value.to_owned()));
    }
    let websocket = has_websocket_upgrade(&headers);
    let websocket_key = headers
        .iter()
        .find(|(name, _)| name == "sec-websocket-key")
        .map(|(_, value)| value.clone());
    Ok(Ok(RequestParts {
        head: RequestHead::new(
            method.to_owned(),
            path.to_owned(),
            headers,
            websocket,
            websocket_key,
            content_length,
        ),
        buffered_body: bytes[header_end..filled].to_vec(),
    }))
}

pub(super) async fn finish_request(
    stream: &mut TcpStream,
    mut parts: RequestParts,
    policy: BodyPolicy,
) -> io::Result<Result<Request, Response>> {
    let content_length = match (policy, parts.head.content_length()) {
        (BodyPolicy::Empty, Some(0) | None) => 0,
        (BodyPolicy::Empty, Some(_)) => return Ok(Err(Response::bad_request())),
        (BodyPolicy::Optional { max_bytes }, Some(length)) if length <= max_bytes => length,
        (BodyPolicy::Optional { .. }, Some(_)) => return Ok(Err(Response::bad_request())),
        (BodyPolicy::Optional { .. }, None) => 0,
        (BodyPolicy::Required { max_bytes }, Some(length)) if length <= max_bytes => length,
        (BodyPolicy::Required { .. }, Some(_)) => return Ok(Err(Response::bad_request())),
        (BodyPolicy::Required { .. }, None) => return Ok(Err(Response::bad_request())),
    };
    if parts.buffered_body.len() > content_length {
        return Ok(Err(Response::bad_request()));
    }
    let mut buffer = [0_u8; 8192];
    while parts.buffered_body.len() < content_length {
        let read = stream.read(&mut buffer).await?;
        if read == 0 || parts.buffered_body.len() + read > content_length {
            return Ok(Err(Response::bad_request()));
        }
        parts.buffered_body.extend_from_slice(&buffer[..read]);
    }
    Ok(Ok(Request {
        head: parts.head,
        body: parts.buffered_body,
    }))
}

fn is_token(value: &str) -> bool {
    !value.is_empty()
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"!#$%&'*+-.^_`|~".contains(&byte))
}

fn has_websocket_upgrade(headers: &[(String, String)]) -> bool {
    let has_upgrade = headers
        .iter()
        .any(|(name, value)| name == "upgrade" && value.eq_ignore_ascii_case("websocket"));
    let has_connection_upgrade = headers.iter().any(|(name, value)| {
        name == "connection"
            && value
                .split(',')
                .any(|token| token.trim().eq_ignore_ascii_case("upgrade"))
    });
    let has_websocket_version = headers
        .iter()
        .any(|(name, value)| name == "sec-websocket-version" && value.trim() == "13");
    has_upgrade && has_connection_upgrade && has_websocket_version
}

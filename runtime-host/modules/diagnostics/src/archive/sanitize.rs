//! Bounded tail projection and redaction for diagnostic log files.
//!
//! Disk logs are read from the tail and sanitized line-by-line so diagnostic bundles retain recent
//! operational context without leaking credentials, private payloads, URLs or local paths.

use std::collections::VecDeque;

use serde_json::Value;

pub(super) const MAX_LOG_LINE_BYTES: usize = 2048;
const HEADER_RESERVE_BYTES: usize = 192;
pub(super) const MIN_ENTRY_BUDGET: usize = HEADER_RESERVE_BYTES;
const REDACTED: &str = "[redacted]";

const SECRET_MARKERS: [&str; 26] = [
    "token",
    "secret",
    "password",
    "passwd",
    "apikey",
    "accesskey",
    "privatekey",
    "secretkey",
    "licensekey",
    "authorization",
    "credential",
    "credentials",
    "bearer",
    "cookie",
    "setcookie",
    "jwt",
    "oauth",
    "transcript",
    "passphrase",
    "content",
    "messages",
    "pid",
    "argv",
    "payload",
    "headers",
    "env",
];

const WHITESPACE_SECRET_MARKERS: [&str; 12] = [
    "token",
    "secret",
    "password",
    "passwd",
    "apikey",
    "authorization",
    "credential",
    "credentials",
    "bearer",
    "passphrase",
    "pid",
    "argv",
];

pub(super) enum ProjectionOutcome<T> {
    Emitted(T),
    Skipped,
    Cancelled,
}

#[cfg(test)]
pub(super) fn project_log_tail(
    raw: &[u8],
    original_bytes: u64,
    raw_truncated: bool,
    entry_limit: usize,
) -> Option<Vec<u8>> {
    match project_log_tail_with(
        raw,
        original_bytes,
        raw_truncated,
        entry_limit,
        &crate::DiagnosticsArchiveCancellation::new(),
        |parts| {
            let total: usize = parts.iter().map(|part| part.len()).sum();
            let mut out = Vec::with_capacity(total);
            for part in parts {
                out.extend_from_slice(part);
            }
            out
        },
    ) {
        ProjectionOutcome::Emitted(bytes) => Some(bytes),
        ProjectionOutcome::Skipped | ProjectionOutcome::Cancelled => None,
    }
}

/// Projects and sanitizes a bounded log tail, emitting header and body slices directly to `emit`
/// without allocating a second full-file output copy.
pub(super) fn project_log_tail_with<T>(
    raw: &[u8],
    original_bytes: u64,
    raw_truncated: bool,
    entry_limit: usize,
    cancellation: &crate::DiagnosticsArchiveCancellation,
    emit: impl FnOnce(&[&[u8]]) -> T,
) -> ProjectionOutcome<T> {
    if cancellation.is_cancelled() {
        return ProjectionOutcome::Cancelled;
    }
    if entry_limit < MIN_ENTRY_BUDGET {
        return ProjectionOutcome::Skipped;
    }

    let aligned = if raw_truncated {
        let Some(newline) = raw.iter().position(|byte| *byte == b'\n') else {
            // Seeking into the middle of a single giant line cannot verify whether a secret key
            // preceded the seek offset, so fail closed to metadata only.
            let utf8 = std::str::from_utf8(skip_leading_utf8_continuations(raw)).is_ok();
            return emit_metadata_only(original_bytes, true, utf8, entry_limit, emit);
        };
        &raw[newline + 1..]
    } else {
        raw
    };

    let Ok(text) = std::str::from_utf8(aligned) else {
        return emit_metadata_only(original_bytes, raw_truncated, false, entry_limit, emit);
    };

    let body_budget = entry_limit.saturating_sub(HEADER_RESERVE_BYTES);
    let mut sanitizer = LogLineSanitizer::new();
    let mut body = String::with_capacity(aligned.len().min(body_budget));
    let mut line_ends: VecDeque<usize> = VecDeque::new();
    let mut body_start = 0_usize;
    let mut truncated = raw_truncated;
    for (line_index, raw_line) in text.lines().enumerate() {
        if (line_index & 0xff) == 0 && cancellation.is_cancelled() {
            return ProjectionOutcome::Cancelled;
        }
        let line_start = body.len();
        sanitizer.sanitize_line_into(raw_line, MAX_LOG_LINE_BYTES, &mut body);
        body.push('\n');
        let line_bytes = body.len() - line_start;
        if line_bytes > body_budget {
            body.clear();
            line_ends.clear();
            body_start = 0;
            truncated = true;
            continue;
        }
        line_ends.push_back(body.len());
        while body.len() - body_start > body_budget {
            if let Some(next_start) = line_ends.pop_front() {
                body_start = next_start;
                truncated = true;
            } else {
                break;
            }
        }
        // Compact if a caller supplies raw input much larger than entry_limit.
        if body_start > body_budget && body.len() > body_budget.saturating_mul(2) {
            body.drain(..body_start);
            for end in &mut line_ends {
                *end -= body_start;
            }
            body_start = 0;
        }
    }
    if cancellation.is_cancelled() {
        return ProjectionOutcome::Cancelled;
    }

    let retained_body = &body[body_start..];
    let mut header = format!(
        "redacted=true\nkind=diagnosticLog\ncoverage=sanitizedTail\nbytes={original_bytes}\nlines={}\ntruncated={truncated}\nutf8=true\n",
        line_ends.len(),
    );
    if !line_ends.is_empty() {
        header.push('\n');
    }
    let total_len = header.len() + if line_ends.is_empty() { 0 } else { retained_body.len() };
    if total_len > entry_limit {
        return ProjectionOutcome::Skipped;
    }
    let result = if line_ends.is_empty() {
        emit(&[header.as_bytes()])
    } else {
        emit(&[header.as_bytes(), retained_body.as_bytes()])
    };
    ProjectionOutcome::Emitted(result)
}

fn emit_metadata_only<T>(
    original_bytes: u64,
    truncated: bool,
    utf8: bool,
    entry_limit: usize,
    emit: impl FnOnce(&[&[u8]]) -> T,
) -> ProjectionOutcome<T> {
    let output = format!(
        "redacted=true\nkind=diagnosticLog\ncoverage=metadataOnly\nbytes={original_bytes}\nlines=0\ntruncated={truncated}\nutf8={utf8}\n",
    );
    if output.len() <= entry_limit {
        ProjectionOutcome::Emitted(emit(&[output.as_bytes()]))
    } else {
        ProjectionOutcome::Skipped
    }
}

fn skip_leading_utf8_continuations(bytes: &[u8]) -> &[u8] {
    let mut index = 0;
    while index < bytes.len() && index < 3 && (bytes[index] & 0b1100_0000) == 0b1000_0000 {
        index += 1;
    }
    &bytes[index..]
}

/// Stateful per-stream log line sanitizer.
///
/// Tracks multi-line PEM blocks across consecutive lines from the same stream while bounding
/// every output line to UTF-8 single-line text without credentials, URLs or local paths.
#[derive(Clone, Debug, Default)]
pub struct LogLineSanitizer {
    in_pem_block: bool,
    scratch: SanitizeScratch,
}

#[derive(Clone, Debug, Default)]
struct SanitizeScratch {
    pass1: String,
    json_field: String,
}

impl LogLineSanitizer {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn sanitize_line(&mut self, source: &str, max_bytes: usize) -> String {
        let limit = max_bytes.min(MAX_LOG_LINE_BYTES);
        if limit == 0 {
            return String::new();
        }
        let mut out = String::with_capacity(source.len().min(limit));
        self.sanitize_line_into(source, limit, &mut out);
        out
    }

    fn sanitize_line_into(&mut self, source: &str, max_bytes: usize, out: &mut String) {
        let limit = max_bytes.min(MAX_LOG_LINE_BYTES);
        if limit == 0 {
            return;
        }
        sanitize_log_line_bounded_into(
            source,
            &mut self.in_pem_block,
            limit,
            &mut self.scratch,
            out,
        );
    }

    pub fn sanitize_bytes(&mut self, bytes: &[u8], max_bytes: usize) -> String {
        self.sanitize_line(&String::from_utf8_lossy(bytes), max_bytes)
    }
}

pub fn sanitize_diagnostic_log_line(source: &str, max_bytes: usize) -> String {
    LogLineSanitizer::new().sanitize_line(source, max_bytes)
}

/// Sanitizes and bounds a structured JSON value while preserving safe sibling fields.
pub fn sanitize_diagnostic_json_value(mut value: Value, max_bytes: usize) -> String {
    let limit = max_bytes.min(MAX_LOG_LINE_BYTES);
    if limit == 0 {
        return String::new();
    }
    let mut scratch = SanitizeScratch::default();
    sanitize_json_value(&mut value, &mut scratch);
    bound_json_value(&mut value, limit);
    let serialized = serde_json::to_string(&value).unwrap_or_else(|_| bounded_redacted(limit));
    let mut out = String::with_capacity(serialized.len().min(limit));
    neutralize_line_breaks_into(&serialized, limit, &mut out);
    out
}

fn bounded_redacted(limit: usize) -> String {
    REDACTED[..limit.min(REDACTED.len())].to_owned()
}

fn sanitize_log_line_bounded_into(
    source: &str,
    in_pem_block: &mut bool,
    limit: usize,
    scratch: &mut SanitizeScratch,
    out: &mut String,
) {
    if is_pem_begin_line(source) {
        if !is_pem_end_line(source) {
            *in_pem_block = true;
        }
        out.push_str(&REDACTED[..limit.min(REDACTED.len())]);
        return;
    }
    if *in_pem_block {
        if is_pem_end_line(source) {
            *in_pem_block = false;
        }
        out.push_str(&REDACTED[..limit.min(REDACTED.len())]);
        return;
    }

    let trimmed = source.trim();
    if looks_like_json_container(trimmed)
        && let Ok(mut value) = serde_json::from_str::<Value>(trimmed)
        && matches!(value, Value::Object(_) | Value::Array(_))
    {
        sanitize_json_value(&mut value, scratch);
        bound_json_value(&mut value, limit);
        match serde_json::to_string(&value) {
            Ok(serialized) => neutralize_line_breaks_into(&serialized, limit, out),
            Err(_) => out.push_str(&REDACTED[..limit.min(REDACTED.len())]),
        }
        return;
    }

    sanitize_log_text_into(source, limit, &mut scratch.pass1, out);
}

/// RFC 8259 structural pre-check so plain log lines (e.g. `[2026-...] ... [tag]` or `[INFO] ...`)
/// skip `serde_json` parsing without ever skipping a valid JSON object or array.
fn looks_like_json_container(trimmed: &str) -> bool {
    let bytes = trimmed.as_bytes();
    if bytes.len() < 2 {
        return false;
    }
    match (bytes[0], bytes[bytes.len() - 1]) {
        (b'{', b'}') => {
            let rest = trim_leading_json_ws(&bytes[1..]);
            matches!(rest.first(), Some(b'"' | b'}'))
        }
        (b'[', b']') => {
            let rest = trim_leading_json_ws(&bytes[1..]);
            match rest.first() {
                Some(b']' | b'{' | b'[' | b'"' | b't' | b'f' | b'n' | b'-') => true,
                Some(b'0'..=b'9') => !starts_with_iso_year_hyphen(rest),
                _ => false,
            }
        }
        _ => false,
    }
}

fn trim_leading_json_ws(mut bytes: &[u8]) -> &[u8] {
    while let Some((&first, rest)) = bytes.split_first() {
        if matches!(first, b' ' | b'\t' | b'\r' | b'\n') {
            bytes = rest;
        } else {
            break;
        }
    }
    bytes
}

fn starts_with_iso_year_hyphen(bytes: &[u8]) -> bool {
    bytes.len() >= 5
        && bytes[0].is_ascii_digit()
        && bytes[1].is_ascii_digit()
        && bytes[2].is_ascii_digit()
        && bytes[3].is_ascii_digit()
        && bytes[4] == b'-'
}

fn is_pem_begin_line(source: &str) -> bool {
    source.contains("-----")
        && contains_ascii_ignore_case(source, b"-----begin ")
        && (contains_ascii_ignore_case(source, b"key-----")
            || contains_ascii_ignore_case(source, b"certificate-----"))
}

fn is_pem_end_line(source: &str) -> bool {
    source.contains("-----")
        && contains_ascii_ignore_case(source, b"-----end ")
        && (contains_ascii_ignore_case(source, b"key-----")
            || contains_ascii_ignore_case(source, b"certificate-----"))
}

fn contains_ascii_ignore_case(haystack: &str, needle_lower: &[u8]) -> bool {
    let bytes = haystack.as_bytes();
    if bytes.len() < needle_lower.len() {
        return false;
    }
    bytes
        .windows(needle_lower.len())
        .any(|window| window.eq_ignore_ascii_case(needle_lower))
}

fn sanitize_json_value(value: &mut Value, scratch: &mut SanitizeScratch) {
    match value {
        Value::Object(fields) => {
            for (key, entry) in fields {
                if is_secret_log_key(key) {
                    *entry = Value::String(REDACTED.to_owned());
                } else {
                    sanitize_json_value(entry, scratch);
                }
            }
        }
        Value::Array(values) => {
            for entry in values {
                sanitize_json_value(entry, scratch);
            }
        }
        Value::String(text) => {
            if is_pem_begin_line(text) || is_pem_end_line(text) {
                text.clear();
                text.push_str(REDACTED);
            } else {
                scratch.json_field.clear();
                sanitize_log_text_into(
                    text,
                    MAX_LOG_LINE_BYTES,
                    &mut scratch.pass1,
                    &mut scratch.json_field,
                );
                if scratch.json_field.as_str() != text.as_str() {
                    text.clear();
                    text.push_str(&scratch.json_field);
                }
            }
        }
        _ => {}
    }
}

const fn json_ascii_encoded_len(byte: u8) -> usize {
    match byte {
        b'"' | b'\\' | 0x08 | 0x0c | b'\n' | b'\r' | b'\t' => 2,
        0x00..=0x1f => 6,
        _ => 1,
    }
}

fn json_string_encoded_len(text: &str) -> usize {
    2 + text.bytes().map(json_ascii_encoded_len).sum::<usize>()
}

fn json_primitive_encoded_len(value: &Value) -> usize {
    match value {
        Value::Null => 4,
        Value::Bool(true) => 4,
        Value::Bool(false) => 5,
        Value::Number(number) => {
            if let Some(unsigned) = number.as_u64() {
                unsigned
                    .checked_ilog10()
                    .map_or(1, |value| value as usize + 1)
            } else if let Some(signed) = number.as_i64() {
                let digits = signed
                    .unsigned_abs()
                    .checked_ilog10()
                    .map_or(1, |value| value as usize + 1);
                digits + usize::from(signed < 0)
            } else {
                number.to_string().len()
            }
        }
        Value::String(text) => json_string_encoded_len(text),
        Value::Array(_) | Value::Object(_) => {
            serde_json::to_string(value).map_or(usize::MAX, |serialized| serialized.len())
        }
    }
}

fn bound_json_value(value: &mut Value, limit: usize) -> usize {
    match value {
        Value::String(text) => {
            let mut length = json_string_encoded_len(text);
            while length > limit {
                let Some(character) = text.pop() else {
                    break;
                };
                length -= if character.is_ascii() {
                    json_ascii_encoded_len(character as u8)
                } else {
                    character.len_utf8()
                };
            }
            length
        }
        Value::Object(fields) => {
            let mut length = 2;
            fields.retain(|key, entry| {
                let overhead = json_string_encoded_len(key) + 1 + usize::from(length > 2);
                if length + overhead + 4 > limit {
                    return false;
                }
                length += overhead + bound_json_value(entry, limit - length - overhead);
                true
            });
            length
        }
        Value::Array(values) => {
            let mut length = 2;
            let mut retained = 0;
            for entry in values.iter_mut() {
                let comma = usize::from(retained > 0);
                if length + comma + 4 > limit {
                    break;
                }
                length += comma + bound_json_value(entry, limit - length - comma);
                retained += 1;
            }
            values.truncate(retained);
            length
        }
        _ => {
            let length = json_primitive_encoded_len(value);
            if length > limit {
                *value = Value::Null;
                4
            } else {
                length
            }
        }
    }
}

fn sanitize_log_text_into(source: &str, limit: usize, pass1: &mut String, out: &mut String) {
    let bytes = source.as_bytes();
    let mut has_redacted = false;
    let mut copied = 0;
    let mut cursor = 0;
    while cursor < bytes.len() {
        let byte = bytes[cursor];
        if byte >= 0x80 || !is_log_key_byte(byte) {
            cursor += 1;
            continue;
        }
        let start = cursor;
        cursor += 1;
        while cursor < bytes.len() && is_log_key_byte(bytes[cursor]) {
            cursor += 1;
        }
        if cursor - start == 3 && source[start..cursor].eq_ignore_ascii_case("api") {
            let rest = &source[cursor..];
            let next = cursor + (rest.len() - rest.trim_start().len());
            if source[next..]
                .get(..3)
                .is_some_and(|key| key.eq_ignore_ascii_case("key"))
                && bytes
                    .get(next + 3)
                    .is_none_or(|byte| !is_log_key_byte(*byte))
            {
                cursor = next + 3;
            }
        }
        if cursor >= bytes.len() {
            break;
        }
        let next_byte = bytes[cursor];
        if next_byte < 0x80
            && !matches!(next_byte, b'=' | b':' | b'\'' | b'"' | b'\x0b')
            && !next_byte.is_ascii_whitespace()
        {
            continue;
        }
        let key = &source[start..cursor];
        let after_key = source[cursor..]
            .trim_start_matches(['\'', '"'])
            .trim_start();
        let (value, consume_to_end) = if after_key.starts_with(['=', ':']) {
            if !is_secret_log_key(key) {
                continue;
            }
            let cookie_header = after_key.starts_with(':')
                && (key.eq_ignore_ascii_case("cookie") || key.eq_ignore_ascii_case("set-cookie"));
            (after_key[1..].trim_start(), cookie_header)
        } else if source[cursor..].starts_with(char::is_whitespace) {
            if !is_whitespace_secret_log_key(key)
                && !(key.starts_with("--") && is_secret_log_key(key))
            {
                continue;
            }
            (source[cursor..].trim_start(), false)
        } else {
            continue;
        };
        if value.is_empty() {
            continue;
        }
        let value_start = source.len() - value.len();
        let mut value_end = if consume_to_end {
            value.len()
        } else {
            log_value_end(value)
        };
        if !consume_to_end
            && (value[..value_end].eq_ignore_ascii_case("bearer")
                || value[..value_end].eq_ignore_ascii_case("basic"))
        {
            let credential = value[value_end..].trim_start();
            if !credential.is_empty() {
                value_end = value.len() - credential.len() + log_value_end(credential);
            }
        }
        if !has_redacted {
            pass1.clear();
            has_redacted = true;
        }
        pass1.push_str(&source[copied..value_start]);
        if value.starts_with(['\'', '"']) {
            let quote = value.as_bytes()[0] as char;
            pass1.push(quote);
            pass1.push_str(REDACTED);
            pass1.push(quote);
        } else {
            pass1.push_str(REDACTED);
        }
        cursor = value_start + value_end;
        copied = cursor;
    }

    let text_for_pass2: &str = if has_redacted {
        pass1.push_str(&source[copied..]);
        pass1.as_str()
    } else {
        source
    };

    let start_len = out.len();
    let mut remaining = text_for_pass2.trim();
    while !remaining.is_empty() {
        let end = next_token_end(remaining);
        let token = &remaining[..end];
        let rendered = if token.as_bytes().iter().any(|&b| b == b'/' || b == b'\\') {
            if token.contains("://") {
                "[url redacted]"
            } else {
                "[path redacted]"
            }
        } else if is_standalone_secret_token(token) {
            REDACTED
        } else {
            token
        };
        if !push_sanitized_bounded(out, start_len, limit, out.len() > start_len, rendered) {
            return;
        }
        remaining = remaining[end..].trim_start();
    }
}

fn next_token_end(remaining: &str) -> usize {
    let bytes = remaining.as_bytes();
    if bytes.first() == Some(&b'(')
        && let Some(end) = parenthesized_path_or_url_end(remaining)
    {
        return end;
    }

    // Keep quoted paths together so spaces in a user directory cannot expose its suffix.
    let mut quote: Option<u8> = None;
    let mut escaped = false;
    let mut prev_alnum = false;
    let mut index = 0;
    while index < bytes.len() {
        let byte = bytes[index];
        if byte < 0x80 {
            if escaped {
                escaped = false;
            } else if byte == b'\\' && quote.is_some() {
                escaped = true;
            } else if quote == Some(byte) {
                quote = None;
            } else if quote.is_none() && (byte == b'"' || (byte == b'\'' && !prev_alnum)) {
                quote = Some(byte);
            } else if quote.is_none() && (byte.is_ascii_whitespace() || byte == b'\x0b') {
                return index;
            }
            prev_alnum = byte.is_ascii_alphanumeric();
            index += 1;
        } else {
            let character = remaining[index..].chars().next().unwrap();
            if escaped {
                escaped = false;
            } else if quote.is_none() && character.is_whitespace() {
                return index;
            }
            prev_alnum = false;
            index += character.len_utf8();
        }
    }
    bytes.len()
}

fn parenthesized_path_or_url_end(remaining: &str) -> Option<usize> {
    let inner = remaining.strip_prefix('(')?;
    let bytes = inner.as_bytes();
    let is_windows_drive =
        bytes.len() >= 3 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' && matches!(bytes[2], b'\\' | b'/');
    let is_unc = inner.starts_with("\\\\");
    let is_unix_path = inner.starts_with('/') || inner.starts_with("~/");
    let is_url = inner
        .split_once("://")
        .is_some_and(|(scheme, _)| {
            !scheme.is_empty()
                && scheme
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'+' | b'-' | b'.'))
        });
    if !(is_windows_drive || is_unc || is_unix_path || is_url) {
        return None;
    }
    Some(
        inner
            .find(')')
            .map_or(remaining.len(), |close| 1 + close + 1),
    )
}

fn is_standalone_secret_token(token: &str) -> bool {
    if !token.bytes().any(|b| b <= b' ' || b >= 0x80) {
        return has_secret_token_in_part(token);
    }
    token.split_whitespace().any(has_secret_token_in_part)
}

fn has_secret_token_in_part(part: &str) -> bool {
    let trimmed = part.trim_matches(|character: char| {
        matches!(
            character,
            '"' | '\'' | ',' | ';' | '(' | ')' | '[' | ']' | '{' | '}' | '<' | '>'
        )
    });
    if trimmed.len() < 4 {
        return false;
    }
    has_secret_token_shape(trimmed)
        || trimmed.rsplit_once(['=', ':']).is_some_and(|(_, value)| {
            let value = value.trim_matches(|character: char| matches!(character, '"' | '\''));
            value.len() >= 4 && has_secret_token_shape(value)
        })
}

fn has_secret_token_shape(value: &str) -> bool {
    match value.as_bytes().first() {
        Some(b's') => (value.starts_with("sk-") && value.len() >= 12) || value.starts_with("sk_live_"),
        Some(b'p') => value.starts_with("pk-live-"),
        Some(b'r') => value.starts_with("rk-live-") || value.starts_with("rk_live_"),
        Some(b'g') => {
            value.starts_with("ghp_")
                || value.starts_with("gho_")
                || value.starts_with("ghu_")
                || value.starts_with("ghs_")
                || value.starts_with("ghr_")
                || value.starts_with("github_pat_")
        }
        Some(b'x') => {
            value.starts_with("xoxb-")
                || value.starts_with("xoxp-")
                || value.starts_with("xoxa-")
                || value.starts_with("xoxr-")
                || value.starts_with("xoxs-")
        }
        Some(b'A') => {
            (value.starts_with("AIza") && value.len() >= 24)
                || (value.starts_with("AKIA")
                    && value.len() == 20
                    && value.bytes().all(|byte| byte.is_ascii_alphanumeric()))
        }
        Some(b'e') if value.starts_with("eyJ") && value.len() >= 24 => {
            let mut parts = value.split('.');
            matches!(
                (parts.next(), parts.next(), parts.next(), parts.next()),
                (Some(a), Some(b), Some(c), None)
                    if !a.is_empty()
                        && !b.is_empty()
                        && !c.is_empty()
                        && [a, b, c].into_iter().all(|part| {
                            part.bytes().all(|byte| {
                                byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'=')
                            })
                        })
            )
        }
        _ => false,
    }
}

fn neutralize_line_breaks_into(text: &str, limit: usize, out: &mut String) {
    let start_len = out.len();
    let _ = push_sanitized_bounded(out, start_len, limit, false, text);
}

/// Appends `text` (optionally preceded by a single ASCII space) into `out` without exceeding
/// `start_len + limit`, neutralizing control/line-break characters to `' '`.
/// Returns `false` when the byte budget is exhausted before all of `text` fits.
fn push_sanitized_bounded(
    out: &mut String,
    start_len: usize,
    limit: usize,
    prepend_space: bool,
    text: &str,
) -> bool {
    let bytes = text.as_bytes();
    if bytes.is_empty() {
        return true;
    }
    let separator = usize::from(prepend_space);
    let first_len = if bytes[0] < 0x80 {
        1
    } else {
        let first = text.chars().next().unwrap();
        if is_disallowed_line_char(first) {
            1
        } else {
            first.len_utf8()
        }
    };
    if (out.len() - start_len) + separator + first_len > limit {
        return false;
    }
    if separator > 0 {
        out.push(' ');
    }

    let mut index = 0;
    while index < bytes.len() {
        let remaining_budget = limit.saturating_sub(out.len() - start_len);
        if remaining_budget == 0 {
            return false;
        }
        let mut run_end = index;
        while run_end < bytes.len() && (0x20..0x7f).contains(&bytes[run_end]) {
            run_end += 1;
        }
        if run_end > index {
            let run_len = run_end - index;
            let take = run_len.min(remaining_budget);
            out.push_str(&text[index..index + take]);
            if take < run_len {
                return false;
            }
            index = run_end;
            continue;
        }
        if bytes[index] < 0x80 {
            out.push(' ');
            index += 1;
        } else {
            let character = text[index..].chars().next().unwrap();
            let sanitized = if is_disallowed_line_char(character) {
                ' '
            } else {
                character
            };
            if sanitized.len_utf8() > remaining_budget {
                return false;
            }
            out.push(sanitized);
            index += character.len_utf8();
        }
    }
    true
}

fn is_disallowed_line_char(character: char) -> bool {
    character.is_control() || matches!(character, '\u{0085}' | '\u{2028}' | '\u{2029}')
}

fn is_log_key_byte(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-' | b'.')
}

const fn marker_end_mask(markers: &[&str]) -> u32 {
    let mut mask = 0_u32;
    let mut index = 0;
    while index < markers.len() {
        let bytes = markers[index].as_bytes();
        let last = bytes[bytes.len() - 1];
        if last >= b'a' && last <= b'z' {
            mask |= 1_u32 << (last - b'a');
        }
        index += 1;
    }
    mask
}

const SECRET_MARKER_END_MASK: u32 = marker_end_mask(&SECRET_MARKERS);
const WHITESPACE_SECRET_MARKER_END_MASK: u32 = marker_end_mask(&WHITESPACE_SECRET_MARKERS);

fn is_secret_log_key(key: &str) -> bool {
    matches_key_markers(key, &SECRET_MARKERS, SECRET_MARKER_END_MASK)
}

fn is_whitespace_secret_log_key(key: &str) -> bool {
    matches_key_markers(key, &WHITESPACE_SECRET_MARKERS, WHITESPACE_SECRET_MARKER_END_MASK)
}

fn matches_key_markers(key: &str, markers: &[&str], end_mask: u32) -> bool {
    let bytes = key.as_bytes();
    let Some(last) = bytes.iter().rev().copied().find(u8::is_ascii_alphanumeric) else {
        return false;
    };
    let last_lower = last.to_ascii_lowercase();
    if last_lower.is_ascii_lowercase() && (end_mask & (1_u32 << (last_lower - b'a'))) != 0 {
        for &marker in markers {
            let marker_bytes = marker.as_bytes();
            if marker_bytes[marker_bytes.len() - 1] == last_lower
                && ends_with_normalized_ascii(bytes, marker_bytes)
            {
                return true;
            }
        }
    }
    if bytes.iter().any(|&b| matches!(b, b'.' | b'_' | b'-')) {
        for part in key.split(['.', '_', '-']) {
            let Some(&part_last) = part.as_bytes().last() else {
                continue;
            };
            let part_last_lower = part_last.to_ascii_lowercase();
            if part_last_lower.is_ascii_lowercase()
                && (end_mask & (1_u32 << (part_last_lower - b'a'))) != 0
                && markers.iter().any(|marker| part.eq_ignore_ascii_case(marker))
            {
                return true;
            }
        }
    }
    false
}

fn ends_with_normalized_ascii(bytes: &[u8], marker_lower: &[u8]) -> bool {
    let mut iter = bytes
        .iter()
        .rev()
        .copied()
        .filter(u8::is_ascii_alphanumeric);
    for &expected in marker_lower.iter().rev() {
        match iter.next() {
            Some(actual) if actual.to_ascii_lowercase() == expected => {}
            _ => return false,
        }
    }
    true
}

fn log_value_end(value: &str) -> usize {
    let mut quote = None;
    let mut escaped = false;
    let mut depth = 0_usize;
    for (index, character) in value.char_indices() {
        if escaped {
            escaped = false;
        } else if character == '\\' && quote.is_some() {
            escaped = true;
        } else if quote == Some(character) {
            quote = None;
            if depth == 0 {
                return index + character.len_utf8();
            }
        } else if quote.is_some() {
            continue;
        } else if matches!(character, '\'' | '"') {
            if index > 0 && depth == 0 {
                return index;
            }
            quote = Some(character);
        } else if matches!(character, '{' | '[') {
            depth += 1;
        } else if matches!(character, '}' | ']') {
            if depth == 0 {
                return index;
            }
            depth -= 1;
            if depth == 0 {
                return index + character.len_utf8();
            }
        } else if depth == 0 && (character.is_whitespace() || matches!(character, ',' | ';')) {
            return index;
        }
    }
    value.len()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn json_value_sanitization_redacts_secrets_and_bounds_serialized_output() {
        let value = json!({
            "event": "request_failed",
            "token": "secret-token-canary",
            "nested": {
                "apiKey": "nested-api-key-canary",
                "detail": "failed at C:\\Users\\Alice\\app.log https://user:pass@example.com/a",
            },
            "status": 502,
        });

        let sanitized = sanitize_diagnostic_json_value(value, MAX_LOG_LINE_BYTES);
        assert!(!sanitized.contains('\n'));
        for forbidden in [
            "secret-token-canary",
            "nested-api-key-canary",
            "Alice",
            "example.com",
        ] {
            assert!(!sanitized.contains(forbidden), "leaked {forbidden}");
        }
        let parsed: Value = serde_json::from_str(&sanitized).unwrap();
        assert_eq!(parsed["event"], "request_failed");
        assert_eq!(parsed["token"], REDACTED);
        assert_eq!(parsed["nested"]["apiKey"], REDACTED);
        assert_eq!(
            parsed["nested"]["detail"],
            "failed at [path redacted] [url redacted]"
        );
        assert_eq!(parsed["status"], 502);

        let oversized = json!({
            "event": "oversized_utf8",
            "note": "中文日志内容".repeat(40),
            "trailing": "dropped-by-budget",
        });
        let bounded = sanitize_diagnostic_json_value(oversized, 120);
        assert!(bounded.len() <= 120);
        let parsed_bounded: Value = serde_json::from_str(&bounded).unwrap();
        assert_eq!(parsed_bounded["event"], "oversized_utf8");
        assert!(parsed_bounded["note"].as_str().is_some());
    }

    #[test]
    fn looks_like_json_container_skips_timestamped_and_tagged_log_lines_without_skipping_json() {
        assert!(looks_like_json_container("{\"ok\":true}"));
        assert!(looks_like_json_container("{ }"));
        assert!(looks_like_json_container("[1, 2, 3]"));
        assert!(looks_like_json_container("[{\"a\":1}]"));
        assert!(looks_like_json_container("[]"));

        assert!(!looks_like_json_container(
            "[2026-11-26T15:00:00Z] [INFO] boot complete [ok]"
        ));
        assert!(!looks_like_json_container("[INFO] plain bracketed [tag]"));
        assert!(!looks_like_json_container("plain log line"));
    }

    #[test]
    fn sanitizer_reuses_state_across_json_unicode_quoted_paths_and_pem_blocks() {
        let mut sanitizer = LogLineSanitizer::new();

        let json_line = sanitizer.sanitize_line(
            "{\"level\":\"warn\",\"authorization\":\"Bearer top-secret\",\"msg\":\"open \\\"C:\\\\Users\\\\Alice Smith\\\\secret.txt\\\"\\u2028done\"}",
            MAX_LOG_LINE_BYTES,
        );
        assert!(!json_line.contains("top-secret"));
        assert!(!json_line.contains("Alice Smith"));
        assert!(!json_line.contains('\u{2028}'));
        assert!(json_line.contains("[path redacted]"));

        let unicode_line = sanitizer.sanitize_line(
            "日志\u{3000}\"C:\\Users\\Alice Smith\\doc.txt\"\u{3000}sk-ant-api03-1234567890abcdef\u{2029}ok",
            64,
        );
        assert!(unicode_line.len() <= 64);
        assert!(unicode_line.is_char_boundary(unicode_line.len()));
        assert!(!unicode_line.contains("Alice Smith"));
        assert!(!unicode_line.contains("sk-ant-api03"));
        assert!(!unicode_line.contains('\u{2029}'));

        assert_eq!(
            sanitizer.sanitize_line("-----BEGIN PRIVATE KEY-----", MAX_LOG_LINE_BYTES),
            REDACTED
        );
        assert_eq!(
            sanitizer.sanitize_line("MIIEsecretBodyLine", MAX_LOG_LINE_BYTES),
            REDACTED
        );
        assert_eq!(
            sanitizer.sanitize_line("-----END PRIVATE KEY-----", MAX_LOG_LINE_BYTES),
            REDACTED
        );
        assert_eq!(
            sanitizer.sanitize_line("after pem ok", MAX_LOG_LINE_BYTES),
            "after pem ok"
        );
    }

    #[test]
    fn project_log_tail_compacts_large_input_and_honors_cancellation() {
        let mut raw = String::new();
        for index in 0..400 {
            raw.push_str(&format!("[INFO] line-{index:04} status=ok\n"));
        }

        let cancelled = crate::DiagnosticsArchiveCancellation::new();
        cancelled.cancel();
        let mut emitted = false;
        let outcome = project_log_tail_with(
            raw.as_bytes(),
            raw.len() as u64,
            false,
            512,
            &cancelled,
            |_| {
                emitted = true;
            },
        );
        assert!(matches!(outcome, ProjectionOutcome::Cancelled));
        assert!(!emitted);

        let retained = String::from_utf8(
            project_log_tail(raw.as_bytes(), raw.len() as u64, false, 512).unwrap(),
        )
        .unwrap();
        assert!(retained.len() <= 512);
        assert!(retained.contains("truncated=true"));
        assert!(retained.contains("line-0399"));
        assert!(!retained.contains("line-0000"));
    }
}


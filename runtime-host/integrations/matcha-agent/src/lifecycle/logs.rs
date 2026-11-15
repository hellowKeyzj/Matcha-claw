use std::{
    collections::VecDeque,
    sync::{Arc, Mutex},
};

use chrono::{DateTime, SecondsFormat, Utc};
use diagnostics_module::LogLineSanitizer;

use super::output::OutputStream;

pub const MAX_TAIL_LINES: usize = 4096;
pub const MAX_TAIL_BYTES: usize = 2 * 1024 * 1024;
pub const MAX_TAIL_ENTRY_BYTES: usize = 2048;
const MAX_LINE_ACCUMULATION_BYTES: usize = 8 * 1024;

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MatchaLifecycleLogEntry {
    stream: OutputStream,
    line: String,
}

impl MatchaLifecycleLogEntry {
    pub const fn stream(&self) -> OutputStream {
        self.stream
    }

    pub fn line(&self) -> &str {
        &self.line
    }
}

#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct MatchaLifecycleLogSnapshot {
    pub entries: Vec<MatchaLifecycleLogEntry>,
    pub tail_evicted: bool,
}

#[derive(Clone)]
struct RawEntry {
    stream: OutputStream,
    at: DateTime<Utc>,
    bytes: Box<[u8]>,
}

#[derive(Default)]
struct BufferState {
    entries: VecDeque<RawEntry>,
    total_bytes: usize,
    tail_evicted: bool,
}

/// Bounded in-memory ring buffer for Matcha Agent process stdio output.
///
/// Lines are kept raw in process memory and sanitized only when a snapshot is taken, so the
/// stdio hot path pays a copy rather than redaction for logs that are rarely exported.
#[derive(Clone, Default)]
pub struct MatchaLifecycleLogBuffer {
    state: Arc<Mutex<BufferState>>,
}

impl MatchaLifecycleLogBuffer {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn push_raw_line(&self, stream: OutputStream, bytes: &[u8]) {
        let trimmed = bytes.trim_ascii();
        if trimmed.is_empty() {
            return;
        }
        let entry = RawEntry {
            stream,
            at: Utc::now(),
            bytes: trimmed.into(),
        };
        let mut state = self
            .state
            .lock()
            .expect("Matcha lifecycle log buffer mutex poisoned");
        let entry_bytes = entry.bytes.len();
        while state.entries.len() >= MAX_TAIL_LINES
            || (state.total_bytes.saturating_add(entry_bytes) > MAX_TAIL_BYTES
                && !state.entries.is_empty())
        {
            if let Some(removed) = state.entries.pop_front() {
                state.total_bytes = state.total_bytes.saturating_sub(removed.bytes.len());
                state.tail_evicted = true;
            }
        }
        state.total_bytes = state.total_bytes.saturating_add(entry_bytes);
        state.entries.push_back(entry);
    }

    /// Sanitized projection of the retained lines; redaction runs outside the buffer lock with
    /// independent per-stream state so interleaved stdout/stderr preserves multi-line PEM tracking.
    pub fn snapshot_with_coverage(&self) -> MatchaLifecycleLogSnapshot {
        let (raw, tail_evicted) = {
            let state = self
                .state
                .lock()
                .expect("Matcha lifecycle log buffer mutex poisoned");
            (state.entries.iter().cloned().collect::<Vec<_>>(), state.tail_evicted)
        };
        let mut stdout_sanitizer = LogLineSanitizer::new();
        let mut stderr_sanitizer = LogLineSanitizer::new();
        let entries = raw
            .into_iter()
            .filter_map(|entry| {
                let prefix = format!("{} ", entry.at.to_rfc3339_opts(SecondsFormat::Millis, true));
                let payload_limit = MAX_TAIL_ENTRY_BYTES.saturating_sub(prefix.len());
                let sanitizer = match entry.stream {
                    OutputStream::Stdout => &mut stdout_sanitizer,
                    OutputStream::Stderr => &mut stderr_sanitizer,
                };
                let sanitized = sanitizer.sanitize_bytes(&entry.bytes, payload_limit);
                (!sanitized.is_empty()).then(|| MatchaLifecycleLogEntry {
                    stream: entry.stream,
                    line: format!("{prefix}{sanitized}"),
                })
            })
            .collect();
        MatchaLifecycleLogSnapshot {
            entries,
            tail_evicted,
        }
    }
}

pub(super) struct LineRecorder {
    stream: OutputStream,
    buffer: MatchaLifecycleLogBuffer,
    pending: Vec<u8>,
    discarding: bool,
}

impl LineRecorder {
    pub(super) fn new(stream: OutputStream, buffer: MatchaLifecycleLogBuffer) -> Self {
        Self {
            stream,
            buffer,
            pending: Vec::new(),
            discarding: false,
        }
    }

    pub(super) fn push(&mut self, bytes: &[u8]) {
        let mut remaining = bytes;
        while let Some(newline) = remaining.iter().position(|byte| *byte == b'\n') {
            self.consume(&remaining[..newline], true);
            remaining = &remaining[newline + 1..];
        }
        if !remaining.is_empty() {
            self.consume(remaining, false);
        }
    }

    pub(super) fn finish(&mut self) {
        if !self.discarding && !self.pending.is_empty() {
            let end = self.pending.len() - usize::from(self.pending.last() == Some(&b'\r'));
            self.buffer.push_raw_line(self.stream, &self.pending[..end]);
        }
        self.pending.clear();
        self.discarding = false;
    }

    fn consume(&mut self, bytes: &[u8], terminated: bool) {
        if self.discarding {
            if terminated {
                self.discarding = false;
            }
            return;
        }
        if self.pending.len().saturating_add(bytes.len()) > MAX_LINE_ACCUMULATION_BYTES {
            let take = MAX_LINE_ACCUMULATION_BYTES.saturating_sub(self.pending.len());
            self.pending.extend_from_slice(&bytes[..take]);
            self.buffer.push_raw_line(self.stream, &self.pending);
            self.pending.clear();
            self.discarding = !terminated;
            return;
        }
        self.pending.extend_from_slice(bytes);
        if terminated {
            let end = self.pending.len() - usize::from(self.pending.last() == Some(&b'\r'));
            self.buffer.push_raw_line(self.stream, &self.pending[..end]);
            self.pending.clear();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn records_and_sanitizes_both_stdout_and_stderr_lines() {
        let buffer = MatchaLifecycleLogBuffer::new();
        let mut stdout = LineRecorder::new(OutputStream::Stdout, buffer.clone());
        let mut stderr = LineRecorder::new(OutputStream::Stderr, buffer.clone());

        stdout.push(b"server ready\n");
        stderr.push(b"auth failed token=raw-secret-123 path=C:\\Users\\Alice\\app.log\n");
        stderr.push(b"unterminated tail line");
        stderr.finish();

        let snapshot = buffer.snapshot_with_coverage();
        assert!(!snapshot.tail_evicted);
        assert_eq!(snapshot.entries.len(), 3);
        assert_eq!(snapshot.entries[0].stream(), OutputStream::Stdout);
        assert!(snapshot.entries[0].line().contains("server ready"));
        assert_eq!(snapshot.entries[1].stream(), OutputStream::Stderr);
        assert!(!snapshot.entries[1].line().contains("raw-secret-123"));
        assert!(!snapshot.entries[1].line().contains("C:\\Users\\Alice"));
        assert!(snapshot.entries[1].line().contains("[redacted]"));
        assert!(snapshot.entries[2].line().contains("unterminated tail line"));
    }
}

//! Data collection for the diagnostics archive.
//!
//! The archive carries only sealed host diagnostics and bounded log projections. It deliberately does
//! not copy peer runtime config, transcripts, workspace files, package material or plugin/native
//! manifests: those are private runtime facts, not diagnostic output.

use std::{
    fs::{self, File, Metadata, OpenOptions},
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    time::SystemTime,
};

use super::{
    DiagnosticsArchiveError,
    identity::FileIdentity,
    sanitize::{MIN_ENTRY_BUDGET, ProjectionOutcome, project_log_tail_with},
};
#[cfg(test)]
use super::sanitize::project_log_tail;

pub(super) const HOST_STATE_ENTRY: &str = "diagnostics.json";
pub(super) const ENTRY_LIMIT: usize = 128;
pub(super) const ENTRY_BYTE_LIMIT: u64 = crate::RUNTIME_LOG_SNAPSHOT_BYTE_LIMIT as u64;
pub(super) const TOTAL_CONTENT_LIMIT: u64 = 100 * 1024 * 1024;

const RECENT_WINDOW_MS: u128 = 72 * 60 * 60 * 1000;
const MAX_DIRECTORY_DEPTH: usize = 8;
const MAX_ARCHIVE_PATH_LENGTH: usize = 160;
const RUNTIME_PREFIX: &str = "runtime";
const MATCHA_LOG_PREFIX: &str = "runtime/matcha-agent/logs";
const APP_LOG_PREFIX: &str = "userdata/logs";
const LOG_DIRECTORY: &str = "logs";
const MATCHA_AGENTS_DIRECTORY: &str = "agents";
const MATCHA_AGENT_RUNTIME_DIRECTORY: &str = "runtime";
const MATCHA_AGENT_DEBUG_DIRECTORY: &str = "debug";

#[cfg(test)]
pub(super) struct ArchiveEntry {
    pub(super) name: String,
    pub(super) content: Vec<u8>,
}

pub(super) enum BundleCollectionError {
    Cancelled,
    OutputUnavailable,
}

fn is_allowed_entry_name(name: &str) -> bool {
    if name.len() > MAX_ARCHIVE_PATH_LENGTH || name.starts_with('/') {
        return false;
    }
    let segments = name.split('/').collect::<Vec<_>>();
    let allowed_root = match segments.as_slice() {
        [RUNTIME_PREFIX, ..] => true,
        ["userdata", "logs", ..] => true,
        _ => false,
    };
    allowed_root
        && segments.len() <= MAX_DIRECTORY_DEPTH
        && segments.iter().all(|segment| {
            !segment.is_empty()
                && *segment != "."
                && *segment != ".."
                && !segment.contains(['\\', '\0'])
        })
}

struct ContainedFile {
    file: File,
}

struct ReadTail {
    bytes: Vec<u8>,
    original_bytes: u64,
    truncated: bool,
}

fn read_bounded_tail(collected: ContainedFile, tail_limit: u64) -> Option<ReadTail> {
    let mut file = collected.file;
    let metadata = file.metadata().ok()?;
    if !metadata.is_file() || metadata.file_type().is_symlink() {
        return None;
    }
    let original_bytes = metadata.len();
    let tail_limit = tail_limit.min(ENTRY_BYTE_LIMIT);
    let offset = original_bytes.saturating_sub(tail_limit);
    if offset > 0 {
        file.seek(SeekFrom::Start(offset)).ok()?;
    }
    let limit_usize = tail_limit as usize;
    let mut bytes = Vec::with_capacity(original_bytes.min(tail_limit) as usize);
    file.take(tail_limit.saturating_add(1))
        .read_to_end(&mut bytes)
        .ok()?;
    let mut truncated = offset > 0;
    if bytes.len() > limit_usize {
        let drop_prefix = bytes.len() - limit_usize;
        bytes.drain(..drop_prefix);
        truncated = true;
    }
    Some(ReadTail {
        bytes,
        original_bytes,
        truncated,
    })
}

fn open_collected_file(path: &Path) -> std::io::Result<File> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;

        return OpenOptions::new()
            .read(true)
            .custom_flags(libc::O_CLOEXEC | libc::O_NOFOLLOW)
            .open(path);
    }

    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        use windows_sys::Win32::Storage::FileSystem::FILE_FLAG_OPEN_REPARSE_POINT;

        return OpenOptions::new()
            .read(true)
            .custom_flags(FILE_FLAG_OPEN_REPARSE_POINT)
            .open(path);
    }

    #[cfg(not(any(unix, windows)))]
    OpenOptions::new().read(true).open(path)
}

/// Collects the sealed Host state document plus safe projections of recent diagnostic logs.
#[cfg(test)]
pub(super) fn collect(
    state_root: &Path,
    app_log_root: Option<&Path>,
    host_state: Vec<u8>,
) -> Vec<ArchiveEntry> {
    collect_with_runtime_logs(state_root, None, app_log_root, host_state, None, None)
}

#[cfg(test)]
pub(super) fn collect_with_runtime_logs(
    state_root: &Path,
    matcha_state_root: Option<&Path>,
    app_log_root: Option<&Path>,
    host_state: Vec<u8>,
    runtime_logs: Option<&str>,
    matcha_logs: Option<&str>,
) -> Vec<ArchiveEntry> {
    let mut entries = Vec::new();
    let cancellation = crate::DiagnosticsArchiveCancellation::new();
    let _ = collect_into_with_runtime_logs(
        state_root,
        matcha_state_root,
        app_log_root,
        &host_state,
        runtime_logs,
        matcha_logs,
        &cancellation,
        |name, parts| {
            let total: usize = parts.iter().map(|part| part.len()).sum();
            let mut content = Vec::with_capacity(total);
            for part in parts {
                content.extend_from_slice(part);
            }
            entries.push(ArchiveEntry {
                name: name.to_owned(),
                content,
            });
            Ok(())
        },
    );
    entries
}

/// Streams the sealed Host state document and sanitized log projections directly into `sink`,
/// keeping at most one uncompressed log entry live at a time and stopping cooperatively on
/// cancellation.
pub(super) fn collect_into_with_runtime_logs<S>(
    state_root: &Path,
    matcha_state_root: Option<&Path>,
    app_log_root: Option<&Path>,
    host_state: &[u8],
    runtime_logs: Option<&str>,
    matcha_logs: Option<&str>,
    cancellation: &crate::DiagnosticsArchiveCancellation,
    mut sink: S,
) -> Result<(), BundleCollectionError>
where
    S: FnMut(&str, &[&[u8]]) -> Result<(), DiagnosticsArchiveError>,
{
    let runtime = Source::new(state_root);
    let matcha = matcha_state_root.map(Source::new);
    let app_logs = app_log_root.map(Source::new);
    let mut bundle = Bundle::new(cancellation, &mut sink);
    bundle.emit(HOST_STATE_ENTRY, &[host_state])?;
    if let Some(logs) = runtime_logs {
        bundle.emit_snapshot_text("runtime/openclaw-logs.txt", logs)?;
    }
    if let Some(logs) = matcha_logs {
        bundle.emit_snapshot_text("runtime/matcha-agent-logs.txt", logs)?;
    }
    bundle.collect_logs(&runtime, matcha.as_ref(), app_logs.as_ref())
}

/// A canonical collection root. Every traversal is resolved against the root, so no collected file
/// can escape it; archive entry names are generated and never reuse native path segments.
struct Source<'root> {
    root: &'root Path,
}

impl<'root> Source<'root> {
    fn new(root: &'root Path) -> Self {
        Self { root }
    }

    fn contained_file(&self, path: &Path) -> Option<ContainedFile> {
        let path = fs::canonicalize(path).ok()?;
        let metadata = fs::metadata(&path).ok()?;
        if !path.starts_with(self.root) || !metadata.is_file() || metadata.file_type().is_symlink()
        {
            return None;
        }
        let identity = FileIdentity::from_file_path(&path).ok()?;
        let file = open_collected_file(&path).ok()?;
        let metadata = file.metadata().ok()?;
        if !metadata.is_file()
            || metadata.file_type().is_symlink()
            || !identity.matches_file(&file)
        {
            return None;
        }
        Some(ContainedFile { file })
    }

    fn contained_directory(&self, path: &Path) -> Option<PathBuf> {
        let path = fs::canonicalize(path).ok()?;
        (path.starts_with(self.root) && path.is_dir()).then_some(path)
    }
}

#[derive(Clone, Copy, Eq, Ord, PartialEq, PartialOrd)]
enum LogRootKind {
    Runtime,
    Matcha,
    App,
}

impl LogRootKind {
    const fn archive_prefix(self) -> &'static str {
        match self {
            Self::Runtime => "runtime/logs",
            Self::Matcha => MATCHA_LOG_PREFIX,
            Self::App => APP_LOG_PREFIX,
        }
    }
}

struct LogCandidate {
    path: PathBuf,
    modified_ms: u128,
}

struct Bundle<'a, S> {
    cutoff_ms: u128,
    content_bytes: u64,
    entry_count: usize,
    cancellation: &'a crate::DiagnosticsArchiveCancellation,
    sink: &'a mut S,
}

impl<'a, S> Bundle<'a, S>
where
    S: FnMut(&str, &[&[u8]]) -> Result<(), DiagnosticsArchiveError>,
{
    fn new(cancellation: &'a crate::DiagnosticsArchiveCancellation, sink: &'a mut S) -> Self {
        Self {
            cutoff_ms: unix_millis(SystemTime::now()).saturating_sub(RECENT_WINDOW_MS),
            content_bytes: 0,
            entry_count: 0,
            cancellation,
            sink,
        }
    }

    fn emit_snapshot_text(
        &mut self,
        name: &str,
        logs: &str,
    ) -> Result<bool, BundleCollectionError> {
        let limit = ENTRY_BYTE_LIMIT as usize;
        if logs.len() > limit {
            const MARKER: &str = "\n[archive snapshot truncated]\n";
            let end = logs.floor_char_boundary(limit - MARKER.len());
            self.emit(name, &[logs[..end].as_bytes(), MARKER.as_bytes()])
        } else {
            self.emit(name, &[logs.as_bytes()])
        }
    }

    fn collect_logs(
        &mut self,
        runtime: &Source<'_>,
        matcha: Option<&Source<'_>>,
        app_logs: Option<&Source<'_>>,
    ) -> Result<(), BundleCollectionError> {
        if self.cancellation.is_cancelled() {
            return Err(BundleCollectionError::Cancelled);
        }
        let mut runtime_candidates = Vec::new();
        self.gather_candidates(
            runtime,
            &runtime.root.join(LOG_DIRECTORY),
            &mut runtime_candidates,
        )?;
        let mut matcha_candidates = Vec::new();
        if let Some(matcha) = matcha {
            self.gather_matcha_candidates(matcha, &mut matcha_candidates)?;
        }
        let mut app_candidates = Vec::new();
        if let Some(app_logs) = app_logs {
            // The desktop shell's log directory is itself the root, so it is walked in place.
            self.gather_candidates(app_logs, app_logs.root, &mut app_candidates)?;
        }

        let mut queues = [
            (LogRootKind::Runtime, Some(runtime), runtime_candidates),
            (LogRootKind::Matcha, matcha, matcha_candidates),
            (LogRootKind::App, app_logs, app_candidates),
        ];
        for (_, _, queue) in &mut queues {
            queue.sort_by(|left, right| {
                right
                    .modified_ms
                    .cmp(&left.modified_ms)
                    .then_with(|| left.path.cmp(&right.path))
            });
        }

        // Round-robin newest-first across the three roots so one chatty directory (such as many
        // per-session Matcha Agent debug files) cannot starve OpenClaw or desktop shell logs.
        let mut cursors = [0_usize; 3];
        let mut indices = [0_usize; 3];
        loop {
            if self.cancellation.is_cancelled() {
                return Err(BundleCollectionError::Cancelled);
            }
            if self.is_full() || self.remaining_budget() < MIN_ENTRY_BUDGET as u64 {
                break;
            }
            let mut progressed = false;
            for slot in 0..queues.len() {
                if self.cancellation.is_cancelled() {
                    return Err(BundleCollectionError::Cancelled);
                }
                if self.is_full() || self.remaining_budget() < MIN_ENTRY_BUDGET as u64 {
                    break;
                }
                let (kind, source, ref queue) = queues[slot];
                let Some(source) = source else {
                    continue;
                };
                while cursors[slot] < queue.len() {
                    if self.cancellation.is_cancelled() {
                        return Err(BundleCollectionError::Cancelled);
                    }
                    let candidate = &queue[cursors[slot]];
                    cursors[slot] += 1;
                    if self.push_log_tail(
                        source,
                        &candidate.path,
                        kind.archive_prefix(),
                        indices[slot],
                    )? {
                        indices[slot] += 1;
                        progressed = true;
                        break;
                    }
                }
            }
            if !progressed {
                break;
            }
        }
        Ok(())
    }

    fn gather_matcha_candidates(
        &self,
        matcha: &Source<'_>,
        candidates: &mut Vec<LogCandidate>,
    ) -> Result<(), BundleCollectionError> {
        let matcha_logs_dir = matcha.root.join(LOG_DIRECTORY);
        self.gather_candidates(matcha, &matcha_logs_dir, candidates)?;

        // Matcha Agent CLI sessions write per-session debug logs under
        // `<matcha_root>/agents/<agentId>/runtime/debug`. Never traverse sibling config,
        // session transcript, state or workspace directories.
        let Some(agents_dir) = matcha.contained_directory(&matcha.root.join(MATCHA_AGENTS_DIRECTORY))
        else {
            return Ok(());
        };
        let Ok(children) = fs::read_dir(&agents_dir) else {
            return Ok(());
        };
        for child in children.flatten() {
            if self.cancellation.is_cancelled() {
                return Err(BundleCollectionError::Cancelled);
            }
            let Ok(kind) = child.file_type() else {
                continue;
            };
            if kind.is_symlink() || !kind.is_dir() {
                continue;
            }
            let debug_dir = child
                .path()
                .join(MATCHA_AGENT_RUNTIME_DIRECTORY)
                .join(MATCHA_AGENT_DEBUG_DIRECTORY);
            self.gather_candidates(matcha, &debug_dir, candidates)?;
        }
        Ok(())
    }

    fn gather_candidates(
        &self,
        source: &Source<'_>,
        root: &Path,
        candidates: &mut Vec<LogCandidate>,
    ) -> Result<(), BundleCollectionError> {
        if self.cancellation.is_cancelled() {
            return Err(BundleCollectionError::Cancelled);
        }
        let Some(root) = source.contained_directory(root) else {
            return Ok(());
        };
        let mut pending = vec![(root, 0_usize)];
        while let Some((directory, depth)) = pending.pop() {
            if self.cancellation.is_cancelled() {
                return Err(BundleCollectionError::Cancelled);
            }
            let Ok(children) = fs::read_dir(&directory) else {
                continue;
            };
            for child in children.flatten() {
                if self.cancellation.is_cancelled() {
                    return Err(BundleCollectionError::Cancelled);
                }
                let Ok(kind) = child.file_type() else {
                    continue;
                };
                if kind.is_symlink() {
                    continue;
                }
                if kind.is_dir() {
                    if depth + 1 < MAX_DIRECTORY_DEPTH {
                        pending.push((child.path(), depth + 1));
                    }
                    continue;
                }
                if !kind.is_file() {
                    continue;
                }
                let Ok(metadata) = child.metadata() else {
                    continue;
                };
                if !Recency::Recent.admits(&metadata, self.cutoff_ms) {
                    continue;
                }
                let modified_ms = metadata.modified().map_or(0, unix_millis);
                candidates.push(LogCandidate {
                    path: child.path(),
                    modified_ms,
                });
            }
        }
        Ok(())
    }

    fn push_log_tail(
        &mut self,
        source: &Source<'_>,
        path: &Path,
        archive_prefix: &'static str,
        index: usize,
    ) -> Result<bool, BundleCollectionError> {
        if self.cancellation.is_cancelled() {
            return Err(BundleCollectionError::Cancelled);
        }
        let entry_limit = ENTRY_BYTE_LIMIT.min(self.remaining_budget());
        if self.is_full() || entry_limit < MIN_ENTRY_BUDGET as u64 {
            return Ok(false);
        }
        let Some(file) = source.contained_file(path) else {
            return Ok(false);
        };
        let Some(tail) = read_bounded_tail(file, entry_limit) else {
            return Ok(false);
        };
        let name = format!("{archive_prefix}/log-{index:03}.txt");
        let cancellation = self.cancellation;
        match project_log_tail_with(
            &tail.bytes,
            tail.original_bytes,
            tail.truncated,
            entry_limit as usize,
            cancellation,
            |parts| self.emit(&name, parts),
        ) {
            ProjectionOutcome::Emitted(result) => result,
            ProjectionOutcome::Skipped => Ok(false),
            ProjectionOutcome::Cancelled => Err(BundleCollectionError::Cancelled),
        }
    }

    fn remaining_budget(&self) -> u64 {
        TOTAL_CONTENT_LIMIT.saturating_sub(self.content_bytes)
    }

    fn emit(&mut self, name: &str, parts: &[&[u8]]) -> Result<bool, BundleCollectionError> {
        if self.cancellation.is_cancelled() {
            return Err(BundleCollectionError::Cancelled);
        }
        let total_bytes: u64 = parts.iter().map(|part| part.len() as u64).sum();
        if self.is_full()
            || (name != HOST_STATE_ENTRY && !is_allowed_entry_name(name))
            || total_bytes > ENTRY_BYTE_LIMIT
            || self.content_bytes.saturating_add(total_bytes) > TOTAL_CONTENT_LIMIT
        {
            return Ok(false);
        }
        (self.sink)(name, parts).map_err(|_| BundleCollectionError::OutputUnavailable)?;
        self.content_bytes = self.content_bytes.saturating_add(total_bytes);
        self.entry_count += 1;
        Ok(true)
    }

    fn is_full(&self) -> bool {
        self.entry_count >= ENTRY_LIMIT
    }
}

#[derive(Clone, Copy)]
enum Recency {
    Recent,
}

impl Recency {
    fn admits(self, metadata: &Metadata, cutoff_ms: u128) -> bool {
        match self {
            Self::Recent => metadata
                .modified()
                .is_ok_and(|modified| unix_millis(modified) >= cutoff_ms),
        }
    }
}

fn unix_millis(time: SystemTime) -> u128 {
    time.duration_since(SystemTime::UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_millis())
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use super::*;
    use crate::archive::tests::{fixture_root, write_runtime_fixture};

    #[test]
    fn runtime_bundle_carries_only_host_state_and_log_projections() {
        let state_root = fixture_root();
        write_runtime_fixture(&state_root);
        let state_root = fs::canonicalize(&state_root).unwrap();

        let entries = collected(&state_root, None);

        assert!(entries.contains_key(HOST_STATE_ENTRY));
        assert!(
            entries
                .keys()
                .any(|name| name == "runtime/logs/log-000.txt")
        );
        assert!(
            entries
                .keys()
                .any(|name| name == "runtime/logs/log-001.txt")
        );
        for name in entries.keys() {
            assert!(
                name == HOST_STATE_ENTRY || name.starts_with("runtime/logs/log-"),
                "unexpected diagnostics entry {name}"
            );
        }
        let _ = fs::remove_dir_all(state_root);
    }

    #[test]
    fn runtime_bundle_excludes_private_runtime_sources_and_bounds_oversized_logs_from_tail() {
        let state_root = fixture_root();
        write_runtime_fixture(&state_root);
        let mut oversized = String::new();
        oversized.push_str("older-secret-line token=old-leaked-token\n");
        while oversized.len() <= ENTRY_BYTE_LIMIT as usize {
            oversized.push_str("[2026-11-25T10:00:00Z] [INFO ] filler-diagnostic-line\n");
        }
        oversized.push_str(
            "[2026-11-25T10:59:59Z] [ERROR] latest-tail-marker token=tail-secret-canary path=C:\\Users\\Alice\\secret.log\n",
        );
        let original_len = oversized.len();
        fs::write(state_root.join("logs").join("oversized.log"), &oversized).unwrap();
        let state_root = fs::canonicalize(&state_root).unwrap();

        let entries = collected(&state_root, None);

        for excluded in [
            "openclaw.json",
            "agents",
            "sessions",
            "workspace",
            "workspace-subagents",
            "executions",
            "packages",
            "extensions",
            "private.env",
            "oversized",
        ] {
            assert!(
                !entries.keys().any(|name| name.contains(excluded)),
                "unexpected private entry containing {excluded}"
            );
        }

        let tail_entry = entries
            .values()
            .map(|content| String::from_utf8(content.clone()).unwrap())
            .find(|text| text.contains("latest-tail-marker"))
            .expect("oversized log must contribute a bounded sanitized tail");
        assert!(tail_entry.len() as u64 <= ENTRY_BYTE_LIMIT);
        assert!(tail_entry.contains("coverage=sanitizedTail"));
        assert!(tail_entry.contains(&format!("bytes={original_len}")));
        assert!(tail_entry.contains("truncated=true"));
        assert!(tail_entry.contains("latest-tail-marker"));
        for forbidden in [
            "older-secret-line",
            "old-leaked-token",
            "tail-secret-canary",
            "C:\\Users\\Alice\\secret.log",
        ] {
            assert!(
                !tail_entry.contains(forbidden),
                "tail entry leaked {forbidden}"
            );
        }
        let _ = fs::remove_dir_all(state_root);
    }

    #[test]
    fn runtime_config_credentials_are_not_collected() {
        let state_root = fixture_root();
        write_runtime_fixture(&state_root);
        let state_root = fs::canonicalize(&state_root).unwrap();

        let entries = collected(&state_root, None);
        let rendered = render_entries(&entries);

        assert!(!entries.contains_key("runtime/openclaw.json"));
        assert!(!rendered.contains("config-token-canary"));
        assert!(!rendered.contains("nested-secret-canary"));
        assert!(!rendered.contains("configured"));
        assert!(!rendered.contains("8080"));
        let _ = fs::remove_dir_all(state_root);
    }

    #[test]
    fn log_projection_sanitizes_secrets_paths_and_preserves_safe_tail() {
        let raw = concat!(
            "[2026-11-25T14:20:01Z] [ERROR] gateway reconnect failed: ECONNREFUSED\n",
            "pid=4321 argv=[\"runtime-host\", \"--token=argv-token\"] path=C:\\private\\runtime token=log-token secret=log-secret payload={\"native\":true}\n",
            "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sig1234567890 api_key=sk-ant-api03-1234567890abcdef\n",
            "at handleRequest (C:\\Users\\Alice Smith\\AppData\\Local\\MatchaClaw\\main.js:42:9) https://user:pass@internal.example/hook?key=xyz\n",
            "-----BEGIN RSA PRIVATE KEY-----\n",
            "MIIEowIBAAKCAQEAsecretpembody123456\n",
            "-----END RSA PRIVATE KEY-----\n",
        );

        let safe = String::from_utf8(
            project_log_tail(raw.as_bytes(), raw.len() as u64, false, ENTRY_BYTE_LIMIT as usize)
                .unwrap(),
        )
        .unwrap();

        for forbidden in [
            "4321",
            "runtime-host",
            "argv-token",
            "C:\\private\\runtime",
            "log-token",
            "log-secret",
            "native",
            "eyJhbGciOiJIUzI1NiJ9",
            "sk-ant-api03-1234567890abcdef",
            "Alice Smith",
            "internal.example",
            "MIIEowIBAAKCAQEAsecretpembody123456",
            "PRIVATE KEY-----",
        ] {
            assert!(!safe.contains(forbidden), "sanitized log leaked {forbidden}");
        }
        assert!(safe.contains("redacted=true"));
        assert!(safe.contains("kind=diagnosticLog"));
        assert!(safe.contains("coverage=sanitizedTail"));
        assert!(safe.contains("gateway reconnect failed: ECONNREFUSED"));
        assert!(safe.contains("at handleRequest [path redacted] [url redacted]"));

        // Binary files and truncated single lines without a newline boundary fail closed to metadata.
        let binary = String::from_utf8(
            project_log_tail(&[0xff, 0xfe, 0x00, 0x80], 4, false, ENTRY_BYTE_LIMIT as usize)
                .unwrap(),
        )
        .unwrap();
        assert!(binary.contains("coverage=metadataOnly\nbytes=4\nlines=0\ntruncated=false\nutf8=false\n"));

        let unanchored = String::from_utf8(
            project_log_tail(
                b"leaked-tail-after-token-cut-without-newline",
                ENTRY_BYTE_LIMIT + 64,
                true,
                ENTRY_BYTE_LIMIT as usize,
            )
            .unwrap(),
        )
        .unwrap();
        assert!(unanchored.contains("coverage=metadataOnly"));
        assert!(!unanchored.contains("leaked-tail-after-token-cut-without-newline"));
    }

    /// The desktop log directory lives outside the runtime state root in production, so the two
    /// sources must contribute independently and neither may reuse native file names in the archive.
    #[test]
    fn app_logs_are_collected_under_their_own_anonymous_prefix() {
        let state_root = fixture_root();
        let app_log_root = fixture_root();
        write_runtime_fixture(&state_root);
        write_app_log_fixture(&app_log_root);
        let state_root = fs::canonicalize(&state_root).unwrap();
        let app_log_root = fs::canonicalize(&app_log_root).unwrap();

        let entries = collected(&state_root, Some(&app_log_root));

        assert!(entries.contains_key("userdata/logs/log-000.txt"));
        assert!(entries.contains_key("userdata/logs/log-001.txt"));
        assert!(!entries.keys().any(|name| name.contains("main.log")));
        assert!(!entries.keys().any(|name| name.contains("renderer.log")));
        assert!(!entries.keys().any(|name| name.contains("stale.log")));
        assert!(entries.contains_key("runtime/logs/log-000.txt"));
        assert!(!entries.contains_key("userdata/logs/openclaw.json"));
        let _ = fs::remove_dir_all(state_root);
        let _ = fs::remove_dir_all(app_log_root);
    }

    /// A fresh profile has no desktop log directory yet; that must cost the app log entries only.
    #[test]
    fn a_missing_app_log_root_still_yields_the_runtime_bundle() {
        let state_root = fixture_root();
        write_runtime_fixture(&state_root);
        let state_root = fs::canonicalize(&state_root).unwrap();
        let absent = state_root.join("absent-app-logs");

        let entries = collected(&state_root, Some(&absent));

        assert!(!entries.keys().any(|name| name.starts_with(APP_LOG_PREFIX)));
        assert!(entries.contains_key("runtime/logs/log-000.txt"));
        let _ = fs::remove_dir_all(state_root);
    }

    #[test]
    fn generated_entry_names_reject_native_path_escapes() {
        for rejected in [
            "/runtime/logs/log-000.txt",
            "runtime/../logs/log-000.txt",
            "runtime/logs/native\\path.txt",
            "userdata/logs/\0.txt",
            "elsewhere/logs/log-000.txt",
        ] {
            assert!(
                !is_allowed_entry_name(rejected),
                "{rejected} must be rejected"
            );
        }
        assert!(is_allowed_entry_name("runtime/logs/log-000.txt"));
        assert!(is_allowed_entry_name("runtime/matcha-agent-logs.txt"));
        assert!(is_allowed_entry_name("runtime/matcha-agent/logs/log-000.txt"));
        assert!(is_allowed_entry_name("userdata/logs/log-000.txt"));
    }

    #[test]
    fn matcha_agent_debug_and_logs_are_collected_anonymously_without_private_files() {
        let state_root = fixture_root();
        let matcha_root = fixture_root();
        write_runtime_fixture(&state_root);
        fs::create_dir_all(matcha_root.join("logs")).unwrap();
        fs::write(
            matcha_root.join("logs/server.log"),
            b"matcha server line token=secret-in-server-log\n",
        )
        .unwrap();
        fs::create_dir_all(matcha_root.join("agents/custom-agent/runtime/debug")).unwrap();
        fs::write(
            matcha_root.join("agents/custom-agent/runtime/debug/session-123.txt"),
            b"matcha debug line path=C:\\Users\\Alice\\private.txt\n",
        )
        .unwrap();
        fs::create_dir_all(matcha_root.join("agents/custom-agent/sessions")).unwrap();
        fs::write(
            matcha_root.join("agents/custom-agent/sessions/transcript.jsonl"),
            b"session-transcript-canary\n",
        )
        .unwrap();
        fs::write(
            matcha_root.join("agents/custom-agent/runtime/.claude.json"),
            b"{\"apiKey\":\"claude-json-canary\"}",
        )
        .unwrap();
        let state_root = fs::canonicalize(&state_root).unwrap();
        let matcha_root = fs::canonicalize(&matcha_root).unwrap();

        let entries: BTreeMap<String, Vec<u8>> = collect_with_runtime_logs(
            &state_root,
            Some(&matcha_root),
            None,
            b"{}".to_vec(),
            None,
            Some("source=matcha-agent\ncoverage=boundedSnapshot\ntruncated=false\nlifecycleTailEvicted=false\nreset=false\n\n[stdout] boot ok\n"),
        )
        .into_iter()
        .map(|entry| (entry.name, entry.content))
        .collect();

        assert!(entries.contains_key("runtime/matcha-agent-logs.txt"));
        assert!(entries.contains_key("runtime/matcha-agent/logs/log-000.txt"));
        assert!(entries.contains_key("runtime/matcha-agent/logs/log-001.txt"));
        for name in entries.keys() {
            assert!(!name.contains("custom-agent"), "leaked agent id in {name}");
            assert!(!name.contains("session-123"), "leaked session id in {name}");
            assert!(!name.contains("server.log"), "leaked file name in {name}");
        }
        let rendered = render_entries(&entries);
        assert!(rendered.contains("matcha server line"));
        assert!(rendered.contains("matcha debug line"));
        assert!(rendered.contains("[stdout] boot ok"));
        for forbidden in [
            "secret-in-server-log",
            "C:\\Users\\Alice\\private.txt",
            "session-transcript-canary",
            "claude-json-canary",
        ] {
            assert!(!rendered.contains(forbidden), "leaked {forbidden}");
        }
        let _ = fs::remove_dir_all(matcha_root);
        let _ = fs::remove_dir_all(state_root);
    }

    #[test]
    fn file_identity_survives_active_log_appends_but_rejects_replacement() {
        use std::io::Write;

        let dir = fixture_root();
        let path = dir.join("active.log");
        fs::write(&path, b"line 1\n").unwrap();

        let identity = FileIdentity::from_file_path(&path).unwrap();
        let mut writer = OpenOptions::new().append(true).open(&path).unwrap();
        writer.write_all(b"line 2 appended while reading\n").unwrap();
        writer.flush().unwrap();

        let opened = open_collected_file(&path).unwrap();
        assert!(identity.matches_file(&opened));
        drop(opened);
        drop(writer);

        let replacement = dir.join("replacement.log");
        fs::write(&replacement, b"different file\n").unwrap();
        let replacement_file = open_collected_file(&replacement).unwrap();
        assert!(!identity.matches_file(&replacement_file));
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn collection_stops_cooperatively_when_cancelled_mid_stream() {
        let state_root = fixture_root();
        write_runtime_fixture(&state_root);
        fs::write(state_root.join("logs/extra-a.log"), b"extra log a\n").unwrap();
        fs::write(state_root.join("logs/extra-b.log"), b"extra log b\n").unwrap();
        let state_root = fs::canonicalize(&state_root).unwrap();

        let cancellation = crate::DiagnosticsArchiveCancellation::new();
        let mut emitted = Vec::new();
        let result = collect_into_with_runtime_logs(
            &state_root,
            None,
            None,
            b"{}",
            None,
            None,
            &cancellation,
            |name, _| {
                emitted.push(name.to_owned());
                if emitted.len() == 2 {
                    cancellation.cancel();
                }
                Ok(())
            },
        );

        assert!(matches!(result, Err(BundleCollectionError::Cancelled)));
        assert_eq!(emitted.len(), 2);
        let _ = fs::remove_dir_all(state_root);
    }

    fn collected(state_root: &Path, app_log_root: Option<&Path>) -> BTreeMap<String, Vec<u8>> {
        collect(state_root, app_log_root, b"{}".to_vec())
            .into_iter()
            .map(|entry| (entry.name, entry.content))
            .collect()
    }

    fn render_entries(entries: &BTreeMap<String, Vec<u8>>) -> String {
        entries
            .iter()
            .map(|(name, content)| format!("{name}\n{}", String::from_utf8_lossy(content)))
            .collect::<Vec<_>>()
            .join("\n")
    }

    /// Mirrors the desktop shell log directory, including a log past the recency window.
    fn write_app_log_fixture(app_log_root: &Path) {
        fs::create_dir_all(app_log_root.join("nested")).unwrap();
        fs::write(app_log_root.join("main.log"), b"main log line").unwrap();
        fs::write(
            app_log_root.join("nested/renderer.log"),
            b"renderer log line",
        )
        .unwrap();
        let stale = app_log_root.join("stale.log");
        fs::write(&stale, b"stale log line").unwrap();
        let moment = std::time::SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(1);
        fs::File::options()
            .write(true)
            .open(&stale)
            .unwrap()
            .set_modified(moment)
            .unwrap();
    }
}

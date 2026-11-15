//! Diagnostics archive admission, bounding and terminal receipt projection.
//!
//! An admitted request owns one archive identity for its whole lifetime: the sealed Host state
//! document and the runtime bundle are encoded in memory, bounded, published atomically and then
//! reported through a receipt that carries only the opaque identity, the terminal and the archive
//! size. Runtime facts, filesystem paths and raw errors never reach the receipt.

mod bundle;
mod identity;
mod output;
mod sanitize;
mod zip;

use std::sync::{Arc, Mutex};

use getrandom::fill;
use serde::Serialize;

pub use output::{DiagnosticsArchiveRoot, DiagnosticsArchiveRoots};
pub use sanitize::{
    LogLineSanitizer, sanitize_diagnostic_json_value, sanitize_diagnostic_log_line,
};

use crate::{
    HostLifecycle, HostState, RuntimeFailure, RuntimeFlightRecorder, RuntimeLifecycle,
    RuntimeObservationSnapshot, RuntimeStartupDiagnostic, RuntimeState,
};

pub(crate) const ARCHIVE_BYTE_LIMIT: u64 = 50 * 1024 * 1024;
const ARCHIVE_ID_BYTES: usize = 16;
const HEX_DIGITS: &[u8; 16] = b"0123456789abcdef";

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum DiagnosticsArchiveTerminal {
    Completed,
    Cancelled,
    Failed,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum DiagnosticsArchiveError {
    InvalidRoot,
    OutputUnavailable,
    ArchiveNotFound,
    ArchiveIdUnavailable,
}

impl std::fmt::Display for DiagnosticsArchiveError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(match self {
            Self::InvalidRoot => "diagnostics archive root is invalid",
            Self::OutputUnavailable => "diagnostics archive output is unavailable",
            Self::ArchiveNotFound => "diagnostics archive was not found",
            Self::ArchiveIdUnavailable => "diagnostics archive identifier is unavailable",
        })
    }
}

impl std::error::Error for DiagnosticsArchiveError {}

/// The sealed Host state document carried as the first archive entry.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ArchiveHostState {
    ok: bool,
    lifecycle: HostLifecycle,
    matcha: ArchiveRuntimeState,
    open_claw: ArchiveRuntimeState,
    #[serde(skip_serializing_if = "Option::is_none")]
    observations: Option<RuntimeObservationSnapshot>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ArchiveRuntimeState {
    lifecycle: RuntimeLifecycle,
    #[serde(skip_serializing_if = "Option::is_none")]
    failure: Option<RuntimeFailure>,
    #[serde(skip_serializing_if = "Option::is_none")]
    startup_diagnostic: Option<RuntimeStartupDiagnostic>,
}

impl ArchiveHostState {
    fn new(state: &HostState, observations: Option<RuntimeObservationSnapshot>) -> Self {
        Self {
            ok: state.ok(),
            lifecycle: state.lifecycle(),
            matcha: ArchiveRuntimeState::from(state.matcha()),
            open_claw: ArchiveRuntimeState::from(state.open_claw()),
            observations,
        }
    }
}

impl From<&RuntimeState> for ArchiveRuntimeState {
    fn from(state: &RuntimeState) -> Self {
        Self {
            lifecycle: state.lifecycle(),
            failure: state.failure(),
            startup_diagnostic: state.startup_diagnostic(),
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticsArchiveReceipt {
    archive_id: String,
    terminal: DiagnosticsArchiveTerminalWire,
    entries: usize,
    bytes: u64,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
enum DiagnosticsArchiveTerminalWire {
    Completed,
    Cancelled,
    Failed,
}

impl From<DiagnosticsArchiveTerminal> for DiagnosticsArchiveTerminalWire {
    fn from(value: DiagnosticsArchiveTerminal) -> Self {
        match value {
            DiagnosticsArchiveTerminal::Completed => Self::Completed,
            DiagnosticsArchiveTerminal::Cancelled => Self::Cancelled,
            DiagnosticsArchiveTerminal::Failed => Self::Failed,
        }
    }
}

impl DiagnosticsArchiveReceipt {
    pub fn new(
        archive_id: String,
        terminal: DiagnosticsArchiveTerminal,
        entries: usize,
        bytes: u64,
    ) -> Self {
        Self {
            archive_id,
            terminal: terminal.into(),
            entries,
            bytes,
        }
    }

    /// A terminal without a published archive carries no entry or byte count.
    fn terminated(archive_id: String, terminal: DiagnosticsArchiveTerminal) -> Self {
        Self {
            archive_id,
            terminal: terminal.into(),
            entries: 0,
            bytes: 0,
        }
    }

    fn completed(archive_id: String, entries: usize, bytes: u64) -> Self {
        Self {
            archive_id,
            terminal: DiagnosticsArchiveTerminal::Completed.into(),
            entries,
            bytes,
        }
    }

    pub fn failed() -> Self {
        Self::terminated("unavailable".to_owned(), DiagnosticsArchiveTerminal::Failed)
    }

    pub(crate) fn cancelled() -> Result<Self, DiagnosticsArchiveError> {
        archive_id().map(cancelled)
    }

    pub fn archive_id(&self) -> &str {
        &self.archive_id
    }

    pub fn has_opaque_archive_id(&self) -> bool {
        self.archive_id.len() == ARCHIVE_ID_BYTES * 2
            && self
                .archive_id
                .bytes()
                .all(|byte| byte.is_ascii_digit() || (byte.is_ascii_lowercase() && byte <= b'f'))
    }

    pub fn terminal(&self) -> DiagnosticsArchiveTerminal {
        match self.terminal {
            DiagnosticsArchiveTerminalWire::Completed => DiagnosticsArchiveTerminal::Completed,
            DiagnosticsArchiveTerminalWire::Cancelled => DiagnosticsArchiveTerminal::Cancelled,
            DiagnosticsArchiveTerminalWire::Failed => DiagnosticsArchiveTerminal::Failed,
        }
    }

    pub fn entries(&self) -> usize {
        self.entries
    }

    pub fn bytes(&self) -> u64 {
        self.bytes
    }
}

#[derive(Clone)]
pub struct DiagnosticsArchiveProducer {
    root: Arc<Mutex<ArchiveRoot>>,
    recorder: RuntimeFlightRecorder,
}

enum ArchiveRoot {
    Pending(DiagnosticsArchiveRoots),
    Ready(DiagnosticsArchiveRoot),
}

/// A single admitted archive request bound to the Host state observed at admission time.
pub struct DiagnosticsArchiveAdmission {
    producer: DiagnosticsArchiveProducer,
    state: HostState,
    runtime_logs: Option<String>,
    matcha_logs: Option<String>,
}

impl DiagnosticsArchiveProducer {
    pub fn new(root: DiagnosticsArchiveRoot) -> Result<Self, DiagnosticsArchiveError> {
        Self::new_with_recorder(root, RuntimeFlightRecorder::disabled())
    }

    pub fn new_with_recorder(
        root: DiagnosticsArchiveRoot,
        recorder: RuntimeFlightRecorder,
    ) -> Result<Self, DiagnosticsArchiveError> {
        root.is_available()
            .then_some(Self {
                root: Arc::new(Mutex::new(ArchiveRoot::Ready(root))),
                recorder,
            })
            .ok_or(DiagnosticsArchiveError::InvalidRoot)
    }

    /// Defers filesystem provisioning to the first blocking collection or download effect.
    pub fn from_roots(roots: DiagnosticsArchiveRoots, recorder: RuntimeFlightRecorder) -> Self {
        Self {
            root: Arc::new(Mutex::new(ArchiveRoot::Pending(roots))),
            recorder,
        }
    }

    fn root(&self) -> Result<DiagnosticsArchiveRoot, DiagnosticsArchiveError> {
        let mut root = self
            .root
            .lock()
            .map_err(|_| DiagnosticsArchiveError::OutputUnavailable)?;
        let provisioned = match &*root {
            ArchiveRoot::Ready(root) => return Ok(root.clone()),
            ArchiveRoot::Pending(roots) => DiagnosticsArchiveRoot::provision_roots(roots.clone())?,
        };
        if !provisioned.is_available() {
            return Err(DiagnosticsArchiveError::InvalidRoot);
        }
        *root = ArchiveRoot::Ready(provisioned.clone());
        Ok(provisioned)
    }

    pub fn admit(&self, state: HostState) -> DiagnosticsArchiveAdmission {
        DiagnosticsArchiveAdmission {
            producer: self.clone(),
            state,
            runtime_logs: None,
            matcha_logs: None,
        }
    }

    pub fn download(&self, archive_id: &str) -> Result<Vec<u8>, DiagnosticsArchiveError> {
        if !output::is_archive_id(archive_id) {
            return Err(DiagnosticsArchiveError::ArchiveNotFound);
        }
        self.root()?.read(archive_id)
    }

    fn produce(
        &self,
        state: &HostState,
        runtime_logs: Option<&str>,
        matcha_logs: Option<&str>,
        cancellation: &crate::DiagnosticsArchiveCancellation,
    ) -> Result<DiagnosticsArchiveReceipt, DiagnosticsArchiveError> {
        let archive_id = archive_id()?;
        if cancellation.is_cancelled() {
            return Ok(cancelled(archive_id));
        }
        let root = self.root()?;
        if !root.is_available() {
            return Err(DiagnosticsArchiveError::OutputUnavailable);
        }
        let (entries, image) = match self.encode(
            &root,
            state,
            runtime_logs,
            matcha_logs,
            cancellation,
        ) {
            EncodeOutcome::Completed { entries, image } => (entries, image),
            EncodeOutcome::Cancelled => return Ok(cancelled(archive_id)),
            EncodeOutcome::Failed => return Ok(failed(archive_id)),
        };
        if cancellation.is_cancelled() {
            return Ok(cancelled(archive_id));
        }
        if root.publish(&archive_id, &image).is_err() {
            return Ok(failed(archive_id));
        }
        if !cancellation.is_cancelled() {
            return Ok(DiagnosticsArchiveReceipt::completed(
                archive_id,
                entries,
                image.len() as u64,
            ));
        }
        Ok(match root.discard(&archive_id) {
            Ok(()) => cancelled(archive_id),
            Err(_) => failed(archive_id),
        })
    }

    /// Streams each collected entry straight into the in-memory ZIP encoder so at most one
    /// uncompressed log entry is live at a time and an oversized or cancelled archive never
    /// reaches disk.
    fn encode(
        &self,
        root: &DiagnosticsArchiveRoot,
        state: &HostState,
        runtime_logs: Option<&str>,
        matcha_logs: Option<&str>,
        cancellation: &crate::DiagnosticsArchiveCancellation,
    ) -> EncodeOutcome {
        let Ok(host_state) = serde_json::to_vec_pretty(&ArchiveHostState::new(
            state,
            self.recorder.archive_snapshot(),
        )) else {
            return EncodeOutcome::Failed;
        };
        let matcha_state_root = root.matcha_state_root();
        let app_log_root = root.app_log_root();
        let mut encoder = zip::ArchiveEncoder::new();
        match bundle::collect_into_with_runtime_logs(
            root.state_root(),
            matcha_state_root.as_deref(),
            app_log_root.as_deref(),
            &host_state,
            runtime_logs,
            matcha_logs,
            cancellation,
            |name, parts| encoder.write_entry(name, parts),
        ) {
            Ok(()) => {}
            Err(bundle::BundleCollectionError::Cancelled) => return EncodeOutcome::Cancelled,
            Err(bundle::BundleCollectionError::OutputUnavailable) => return EncodeOutcome::Failed,
        }
        if cancellation.is_cancelled() {
            return EncodeOutcome::Cancelled;
        }
        match encoder.finish() {
            Ok((entries, image)) => EncodeOutcome::Completed { entries, image },
            Err(_) => EncodeOutcome::Failed,
        }
    }
}

enum EncodeOutcome {
    Completed { entries: usize, image: Vec<u8> },
    Cancelled,
    Failed,
}

impl DiagnosticsArchiveAdmission {
    pub(crate) fn with_runtime_logs(
        mut self,
        snapshot: Result<Option<String>, DiagnosticsArchiveError>,
    ) -> Self {
        self.runtime_logs =
            snapshot.unwrap_or_else(|_| Some("source=openclaw\ncoverage=unavailable\n".to_owned()));
        self
    }

    pub(crate) fn with_matcha_logs(
        mut self,
        snapshot: Result<Option<String>, DiagnosticsArchiveError>,
    ) -> Self {
        self.matcha_logs = snapshot
            .unwrap_or_else(|_| Some("source=matcha-agent\ncoverage=unavailable\n".to_owned()));
        self
    }

    pub fn download(self, archive_id: &str) -> Result<Vec<u8>, DiagnosticsArchiveError> {
        self.producer.download(archive_id)
    }

    pub fn collect(
        self,
        cancellation: &crate::DiagnosticsArchiveCancellation,
    ) -> DiagnosticsArchiveReceipt {
        self.producer
            .produce(
                &self.state,
                self.runtime_logs.as_deref(),
                self.matcha_logs.as_deref(),
                cancellation,
            )
            .unwrap_or_else(|_| DiagnosticsArchiveReceipt::failed())
    }
}

fn cancelled(archive_id: String) -> DiagnosticsArchiveReceipt {
    DiagnosticsArchiveReceipt::terminated(archive_id, DiagnosticsArchiveTerminal::Cancelled)
}

fn failed(archive_id: String) -> DiagnosticsArchiveReceipt {
    DiagnosticsArchiveReceipt::terminated(archive_id, DiagnosticsArchiveTerminal::Failed)
}

fn archive_id() -> Result<String, DiagnosticsArchiveError> {
    let mut random = [0_u8; ARCHIVE_ID_BYTES];
    fill(&mut random).map_err(|_| DiagnosticsArchiveError::ArchiveIdUnavailable)?;
    let mut id = String::with_capacity(ARCHIVE_ID_BYTES * 2);
    for byte in random {
        id.push(char::from(HEX_DIGITS[usize::from(byte >> 4)]));
        id.push(char::from(HEX_DIGITS[usize::from(byte & 0x0f)]));
    }
    Ok(id)
}

#[cfg(test)]
pub(super) mod tests {
    use std::{
        collections::BTreeMap,
        fs,
        path::{Path, PathBuf},
        sync::atomic::{AtomicU64, Ordering},
    };

    use foundation::execution::{
        ObservationRecord, OwnerRuntimeItem, OwnerRuntimeObservation, OwnerRuntimeReason,
        OwnerRuntimeRoute, OwnerRuntimeStage, TraceContext,
    };
    use serde_json::{Value, json};

    use super::*;
    use crate::{
        HostLifecycle, RuntimeFailure, RuntimeFlightRecorder, RuntimeLifecycle,
        RuntimeObservationConfig, RuntimeStartupDiagnostic, RuntimeState,
    };

    static NEXT_FIXTURE: AtomicU64 = AtomicU64::new(1);

    #[test]
    fn admission_publishes_both_collection_roots_and_reports_a_bounded_terminal() {
        let state_root = fixture_root();
        write_runtime_fixture(&state_root);
        let app_log_dir = app_log_dir(&state_root);
        fs::create_dir_all(&app_log_dir).unwrap();
        fs::write(app_log_dir.join("main.log"), b"desktop log line").unwrap();
        let root = provision_root(&state_root);
        let producer = DiagnosticsArchiveProducer::new(root.clone()).unwrap();

        let receipt = producer
            .admit(safe_state(HostLifecycle::Ready, true))
            .collect(&crate::DiagnosticsArchiveCancellation::new());

        assert_eq!(receipt.terminal(), DiagnosticsArchiveTerminal::Completed);
        assert!(receipt.has_opaque_archive_id());
        assert!(receipt.bytes() > 0 && receipt.bytes() <= ARCHIVE_BYTE_LIMIT);
        let entries = published_entries(&root, &receipt.archive_id);
        assert_eq!(receipt.entries(), entries.len());
        let document: Value =
            serde_json::from_slice(entries.get(bundle::HOST_STATE_ENTRY).unwrap()).unwrap();
        assert_eq!(document["lifecycle"], "ready");
        for expected in [
            bundle::HOST_STATE_ENTRY,
            "runtime/logs/log-000.txt",
            "runtime/logs/log-001.txt",
            "userdata/logs/log-000.txt",
        ] {
            assert!(entries.contains_key(expected), "missing entry {expected}");
        }
        for name in entries.keys() {
            assert!(
                name == bundle::HOST_STATE_ENTRY
                    || name.starts_with("runtime/logs/log-")
                    || name.starts_with("userdata/logs/log-"),
                "unexpected diagnostics entry {name}"
            );
        }
        let rendered = entries
            .values()
            .map(|content| String::from_utf8_lossy(content))
            .collect::<Vec<_>>()
            .join("\n");
        for forbidden in [
            "config-token-canary",
            "workspace-canary",
            "4321",
            "runtime-host",
            "C:\\private\\runtime",
            "log-token",
            "log-secret",
            "native",
        ] {
            assert!(!rendered.contains(forbidden), "archive leaked {forbidden}");
        }
        assert!(rendered.contains("gateway log line"));
        assert!(rendered.contains("desktop log line"));
        let _ = fs::remove_dir_all(app_log_dir);
        let _ = fs::remove_dir_all(state_root);
    }

    #[test]
    fn a_terminal_receipt_never_carries_runtime_facts_or_output_paths() {
        let state_root = fixture_root();
        write_runtime_fixture(&state_root);
        let root = provision_root(&state_root);
        let producer = DiagnosticsArchiveProducer::new(root.clone()).unwrap();
        let state = HostState::test_only(
            true,
            HostLifecycle::Ready,
            RuntimeState::test_only(
                RuntimeLifecycle::Running,
                Some(42),
                Some(RuntimeFailure::UnexpectedExit),
                None,
            ),
            unavailable_state(),
        );

        let receipt = producer
            .admit(state)
            .collect(&crate::DiagnosticsArchiveCancellation::new());

        let wire = serde_json::to_value(&receipt).unwrap();
        assert_eq!(
            wire.as_object().unwrap().keys().collect::<Vec<_>>(),
            ["archiveId", "bytes", "entries", "terminal"]
        );
        let rendered = format!("{}{receipt:?}", serde_json::to_string(&receipt).unwrap());
        for canary in [
            root.output_root().to_string_lossy().as_ref(),
            "config-token-canary",
            "workspace-canary",
            "pid",
            "unexpectedExit",
        ] {
            assert!(!rendered.contains(canary), "receipt leaked {canary}");
        }
        let _ = fs::remove_dir_all(state_root);
    }

    #[test]
    fn the_host_state_entry_is_a_closed_safe_projection() {
        let state = HostState::test_only(
            true,
            HostLifecycle::Ready,
            RuntimeState::test_only(
                RuntimeLifecycle::Running,
                Some(42),
                Some(RuntimeFailure::UnexpectedExit),
                Some(RuntimeStartupDiagnostic::PortConflict),
            ),
            unavailable_state(),
        );

        assert_eq!(
            serde_json::to_value(ArchiveHostState::new(&state, None)).unwrap(),
            json!({
                "ok": true,
                "lifecycle": "ready",
                "matcha": {
                    "lifecycle": "running",
                    "failure": "unexpectedExit",
                    "startupDiagnostic": "portConflict",
                },
                "openClaw": { "lifecycle": "unavailable" },
            })
        );
    }

    #[test]
    fn observations_are_archived_only_when_explicitly_enabled_and_safe() {
        let state = safe_state(HostLifecycle::Ready, true);
        let record = || {
            ObservationRecord::OwnerRuntime(OwnerRuntimeObservation {
                trace: TraceContext::root(7),
                owner_id: 42,
                owner_kind: "runtimeOwner",
                stage: OwnerRuntimeStage::Enqueue,
                item: OwnerRuntimeItem::Command,
                route: OwnerRuntimeRoute::Keyed,
                key_hash: Some(99),
                queue_depth: Some(3),
                reason: Some(OwnerRuntimeReason::Accepted),
            })
        };

        let off = RuntimeFlightRecorder::new(RuntimeObservationConfig::off());
        off.sink().observe(record());
        let off_archive =
            serde_json::to_value(ArchiveHostState::new(&state, off.archive_snapshot())).unwrap();
        assert!(off_archive.get("observations").is_none());

        let archive_disabled = RuntimeFlightRecorder::new(RuntimeObservationConfig::normal(false));
        archive_disabled.sink().observe(record());
        let without_archive = serde_json::to_value(ArchiveHostState::new(
            &state,
            archive_disabled.archive_snapshot(),
        ))
        .unwrap();
        assert!(without_archive.get("observations").is_none());

        let enabled = RuntimeFlightRecorder::new(RuntimeObservationConfig::normal(true));
        enabled.sink().observe(record());
        let with_archive =
            serde_json::to_value(ArchiveHostState::new(&state, enabled.archive_snapshot()))
                .unwrap();

        assert_eq!(with_archive["observations"]["counters"]["accepted"], 1);
        assert_eq!(with_archive["observations"]["counters"]["lockDropped"], 0);
        assert_eq!(with_archive["observations"]["counters"]["expired"], 0);
        assert_eq!(with_archive["observations"]["counters"]["overwritten"], 0);
        assert_eq!(
            with_archive["observations"]["records"][0],
            json!({
                "observedAtMs": with_archive["observations"]["records"][0]["observedAtMs"].clone(),
                "plane": "ownerRuntime",
                "traceId": 7,
                "ownerId": 42,
                "ownerKind": "runtimeOwner",
                "stage": "enqueue",
                "item": "command",
                "route": "keyed",
                "keyHash": 99,
                "queueDepth": 3,
                "reason": "accepted",
            })
        );
        let rendered = serde_json::to_string(&with_archive).unwrap();
        for forbidden in ["payload", "headers", "env", "argv", "stderr", "workspace"] {
            assert!(!rendered.contains(forbidden));
        }
    }

    #[test]
    fn cancellation_before_admission_leaves_no_published_archive() {
        let state_root = fixture_root();
        write_runtime_fixture(&state_root);
        let root = provision_root(&state_root);
        let producer = DiagnosticsArchiveProducer::new(root.clone()).unwrap();
        let cancellation = crate::DiagnosticsArchiveCancellation::new();
        cancellation.cancel();

        let receipt = producer
            .admit(safe_state(HostLifecycle::Created, false))
            .collect(&cancellation);

        assert_eq!(receipt.terminal(), DiagnosticsArchiveTerminal::Cancelled);
        assert_eq!(receipt.entries(), 0);
        assert_eq!(receipt.bytes(), 0);
        assert_eq!(fs::read_dir(root.output_root()).unwrap().count(), 0);
        let _ = fs::remove_dir_all(state_root);
    }

    #[test]
    fn a_caller_guard_cancels_the_shared_operation_token() {
        let cancellation = crate::DiagnosticsArchiveCancellation::new();

        drop(cancellation.cancel_on_drop());

        assert!(cancellation.is_cancelled());
    }

    #[test]
    fn an_unavailable_output_root_projects_an_opaque_failed_receipt() {
        let fixture = fixture_root();
        let state_root = fixture.join("runtime-secret-canary");
        fs::create_dir(&state_root).unwrap();
        let root = provision_root(&state_root);
        let producer = DiagnosticsArchiveProducer::new(root.clone()).unwrap();
        fs::remove_dir(root.output_root()).unwrap();

        let receipt = producer
            .admit(safe_state(HostLifecycle::Ready, true))
            .collect(&crate::DiagnosticsArchiveCancellation::new());

        assert_eq!(receipt.terminal(), DiagnosticsArchiveTerminal::Failed);
        assert_eq!(receipt.entries(), 0);
        assert_eq!(receipt.bytes(), 0);
        let rendered = format!("{}{receipt:?}", serde_json::to_string(&receipt).unwrap());
        for canary in [
            state_root.to_string_lossy().as_ref(),
            "runtime-secret-canary",
            "host-diagnostics",
        ] {
            assert!(!rendered.contains(canary));
        }
        let _ = fs::remove_dir_all(fixture);
    }

    #[test]
    fn concurrent_admissions_never_share_an_archive_identity() {
        let state_root = fixture_root();
        let root = provision_root(&state_root);
        let producer = DiagnosticsArchiveProducer::new(root.clone()).unwrap();

        let first = producer
            .admit(safe_state(HostLifecycle::Created, false))
            .collect(&crate::DiagnosticsArchiveCancellation::new());
        let second = producer
            .admit(safe_state(HostLifecycle::Created, false))
            .collect(&crate::DiagnosticsArchiveCancellation::new());

        assert_eq!(first.terminal(), DiagnosticsArchiveTerminal::Completed);
        assert_eq!(second.terminal(), DiagnosticsArchiveTerminal::Completed);
        assert_ne!(first.archive_id, second.archive_id);
        assert_eq!(fs::read_dir(root.output_root()).unwrap().count(), 2);
        let _ = fs::remove_dir_all(state_root);
    }

    #[test]
    fn published_archive_uses_deflate_compression_and_includes_matcha_agent_logs() {
        let state_root = fixture_root();
        let matcha_root = fixture_root();
        write_runtime_fixture(&state_root);
        let debug_dir = matcha_root.join("agents/agent-1/runtime/debug");
        fs::create_dir_all(&debug_dir).unwrap();
        let mut big_log = String::new();
        for index in 0..8000 {
            big_log.push_str(&format!(
                "[2026-11-25T15:00:00Z] [INFO ] matcha-session-turn step={index} ok\n"
            ));
        }
        let raw_len = big_log.len();
        fs::write(debug_dir.join("session-uuid-canary.txt"), &big_log).unwrap();
        fs::write(
            matcha_root.join("agents/agent-1/runtime/.claude.json"),
            b"{\"token\":\"matcha-private-canary\"}",
        )
        .unwrap();
        fs::write(
            matcha_root.join("matcha-agent.json"),
            b"{\"secret\":\"matcha-config-canary\"}",
        )
        .unwrap();

        let root = DiagnosticsArchiveRoot::provision_roots(DiagnosticsArchiveRoots {
            output_state_root: state_root.clone(),
            runtime_state_root: state_root.clone(),
            matcha_state_root: Some(matcha_root.clone()),
            app_log_dir: app_log_dir(&state_root),
        })
        .unwrap();
        let producer = DiagnosticsArchiveProducer::new(root.clone()).unwrap();
        let receipt = producer
            .admit(safe_state(HostLifecycle::Ready, true))
            .with_matcha_logs(Ok(Some(
                "source=matcha-agent\ncoverage=boundedSnapshot\ntruncated=false\nlifecycleTailEvicted=false\nreset=false\n\n[stderr] matcha started\n".to_owned(),
            )))
            .collect(&crate::DiagnosticsArchiveCancellation::new());

        assert_eq!(receipt.terminal(), DiagnosticsArchiveTerminal::Completed);
        assert!(
            receipt.bytes() < (raw_len as u64) / 4,
            "expected deflate compression to shrink {raw_len} bytes well below 25%, got {} bytes",
            receipt.bytes()
        );
        let entries = published_entries(&root, &receipt.archive_id);
        assert!(entries.contains_key("runtime/matcha-agent-logs.txt"));
        assert!(entries.contains_key("runtime/matcha-agent/logs/log-000.txt"));
        assert!(!entries.keys().any(|name| name.contains("session-uuid-canary")));
        let rendered = entries
            .values()
            .map(|content| String::from_utf8_lossy(content))
            .collect::<Vec<_>>()
            .join("\n");
        assert!(rendered.contains("matcha-session-turn step=7999 ok"));
        assert!(rendered.contains("[stderr] matcha started"));
        assert!(!rendered.contains("matcha-private-canary"));
        assert!(!rendered.contains("matcha-config-canary"));
        let _ = fs::remove_dir_all(matcha_root);
        let _ = fs::remove_dir_all(state_root);
    }

    fn unavailable_state() -> RuntimeState {
        RuntimeState::test_only(RuntimeLifecycle::Unavailable, None, None, None)
    }

    fn safe_state(lifecycle: HostLifecycle, ok: bool) -> HostState {
        HostState::test_only(ok, lifecycle, unavailable_state(), unavailable_state())
    }

    fn published_entries(
        root: &DiagnosticsArchiveRoot,
        archive_id: &str,
    ) -> BTreeMap<String, Vec<u8>> {
        let archive = fs::read(
            root.output_root()
                .join(format!("host-diagnostics-{archive_id}.zip")),
        )
        .unwrap();
        zip_entries(&archive)
    }

    /// Reads the published image with a standard ZIP reader so headers, DEFLATE streams and CRC32
    /// checksums are validated end-to-end.
    fn zip_entries(archive: &[u8]) -> BTreeMap<String, Vec<u8>> {
        use std::io::{Cursor, Read};

        let mut reader = ::zip::ZipArchive::new(Cursor::new(archive)).unwrap();
        let mut entries = BTreeMap::new();
        for index in 0..reader.len() {
            let mut file = reader.by_index(index).unwrap();
            assert_eq!(file.compression(), ::zip::CompressionMethod::Deflated);
            let mut content = Vec::new();
            file.read_to_end(&mut content).unwrap();
            entries.insert(file.name().to_owned(), content);
        }
        entries
    }

    pub(super) fn fixture_root() -> PathBuf {
        let root = std::env::temp_dir().join(format!(
            "runtime-host-diagnostics-{}-{}",
            std::process::id(),
            NEXT_FIXTURE.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir_all(&root).unwrap();
        root
    }

    /// In production the desktop shell's log directory lives outside the runtime state root, so the
    /// fixture keeps it a sibling. It need not exist: the root resolves it per collection.
    fn app_log_dir(state_root: &Path) -> PathBuf {
        state_root.with_extension("userdata-logs")
    }

    fn provision_root(state_root: &Path) -> DiagnosticsArchiveRoot {
        DiagnosticsArchiveRoot::provision(state_root, app_log_dir(state_root)).unwrap()
    }

    /// Mirrors the runtime data layout the peer runtime owns, including inputs that must be
    /// excluded: an unlisted workspace file, a stale transcript and a non-manifest plugin file.
    pub(super) fn write_runtime_fixture(state_root: &Path) {
        write(
            &state_root.join("openclaw.json"),
            &serde_json::to_vec_pretty(&json!({
                "agents": { "list": [{ "id": "configured", "model": "opus" }] },
                "token": "config-token-canary",
                "gateway": { "clientSecret": "nested-secret-canary", "port": 8080 },
            }))
            .unwrap(),
        );
        write(
            &state_root.join("logs/runtime.log"),
            br#"pid=4321 argv=["runtime-host"] path=C:\private\runtime token=log-token secret=log-secret payload={"native":true}"#,
        );
        write(
            &state_root.join("logs/nested/gateway.log"),
            b"gateway log line",
        );
        write(
            &state_root.join("agents/reviewer/sessions/sessions.json"),
            b"{\"sessions\":[]}",
        );
        write(
            &state_root.join("agents/reviewer/sessions/session-1.jsonl"),
            b"{\"seq\":1}\n",
        );
        write(
            &state_root.join("agents/configured/sessions/sessions.json"),
            b"{\"sessions\":[]}",
        );
        write(&state_root.join("workspace/AGENTS.md"), b"agent charter");
        write(&state_root.join("workspace/notes.txt"), b"workspace-canary");
        write(
            &state_root.join("workspace-subagents/child/MEMORY.md"),
            b"subagent memory",
        );
        write(
            &state_root.join("executions/run-1/package-path.txt"),
            b"package execution path",
        );
        write(
            &state_root.join("packages/team-reviewer/team.skill.json"),
            b"{\"name\":\"reviewer\"}",
        );
        write(
            &state_root.join("packages/team-reviewer/README.md"),
            b"package readme",
        );
        write(
            &state_root.join("packages/team-reviewer/private.env"),
            b"package-secret-canary",
        );
        write(
            &state_root.join("extensions/browser/openclaw.plugin.json"),
            b"{\"name\":\"browser\"}",
        );
        write(&state_root.join("extensions/browser/package.json"), b"{}");
        set_stale(&state_root.join("agents/reviewer/sessions/stale.jsonl"));
    }

    fn write(path: &Path, content: &[u8]) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, content).unwrap();
    }

    /// A transcript older than the recency window must not enter the bundle.
    fn set_stale(path: &Path) {
        write(path, b"{\"seq\":0}\n");
        let stale = std::time::SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(1);
        let file = fs::File::options().write(true).open(path).unwrap();
        file.set_modified(stale).unwrap();
    }
}

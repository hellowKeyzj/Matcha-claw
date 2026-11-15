use std::sync::Arc;

use crate::composition::{HostAdmission, PeerHandle, RequestAdmission};

#[derive(Clone)]
pub(in crate::composition::host) struct HostDiagnostics {
    admission: Arc<HostAdmission>,
    peer: PeerHandle,
}

impl HostDiagnostics {
    pub(in crate::composition::host) fn new(
        admission: Arc<HostAdmission>,
        peer: PeerHandle,
    ) -> Self {
        Self { admission, peer }
    }
}

impl ::diagnostics::DiagnosticsHostPort for HostDiagnostics {
    fn state(
        &self,
    ) -> ::diagnostics::DiagnosticsFuture<
        '_,
        Result<::diagnostics::HostState, ::diagnostics::DiagnosticsArchiveError>,
    > {
        Box::pin(async move {
            self.peer
                .state()
                .await
                .map_err(|_| ::diagnostics::DiagnosticsArchiveError::OutputUnavailable)
        })
    }

    fn runtime_log_snapshot(
        &self,
    ) -> ::diagnostics::DiagnosticsFuture<
        '_,
        Result<Option<String>, ::diagnostics::DiagnosticsArchiveError>,
    > {
        Box::pin(async move {
            let snapshot = self
                .peer
                .open_claw_logs(None)
                .await
                .map_err(|_| ::diagnostics::DiagnosticsArchiveError::OutputUnavailable)?
                .map_err(|_| ::diagnostics::DiagnosticsArchiveError::OutputUnavailable)?;
            Ok(Some(format_log_snapshot(
                "openclaw",
                snapshot.truncated,
                snapshot.lifecycle_tail_evicted,
                snapshot.reset,
                snapshot
                    .entries
                    .into_iter()
                    .map(|entry| (entry.source, entry.line)),
            )))
        })
    }

    fn matcha_log_snapshot(
        &self,
    ) -> ::diagnostics::DiagnosticsFuture<
        '_,
        Result<Option<String>, ::diagnostics::DiagnosticsArchiveError>,
    > {
        Box::pin(async move {
            let snapshot = self
                .peer
                .matcha_diagnostic_logs()
                .await
                .map_err(|_| ::diagnostics::DiagnosticsArchiveError::OutputUnavailable)?
                .map_err(|_| ::diagnostics::DiagnosticsArchiveError::OutputUnavailable)?;
            Ok(Some(format_log_snapshot(
                "matcha-agent",
                snapshot.truncated,
                snapshot.lifecycle_tail_evicted,
                snapshot.reset,
                snapshot
                    .entries
                    .into_iter()
                    .map(|entry| (entry.source, entry.line)),
            )))
        })
    }

    fn wait_for_admission_closed(&self) -> ::diagnostics::DiagnosticsFuture<'static, ()> {
        let mut admission = self.admission.subscribe();
        Box::pin(async move {
            loop {
                if admission.borrow().request_admission() == RequestAdmission::Closed {
                    return;
                }
                if admission.changed().await.is_err() {
                    return;
                }
            }
        })
    }
}

fn format_log_snapshot(
    source: &'static str,
    truncated: bool,
    lifecycle_tail_evicted: bool,
    reset: bool,
    entries: impl IntoIterator<Item = (&'static str, String)>,
) -> String {
    const MARKER: &str = "\n[archive snapshot truncated]\n";
    let mut text = format!(
        "source={source}\ncoverage=boundedSnapshot\ntruncated={truncated}\nlifecycleTailEvicted={lifecycle_tail_evicted}\nreset={reset}\n\n",
    );
    let limit = ::diagnostics::RUNTIME_LOG_SNAPSHOT_BYTE_LIMIT - MARKER.len();
    for (entry_source, entry_line) in entries {
        let line = format!("[{entry_source}] {entry_line}\n");
        if text.len().saturating_add(line.len()) > limit {
            text.push_str(MARKER);
            break;
        }
        text.push_str(&line);
    }
    text
}

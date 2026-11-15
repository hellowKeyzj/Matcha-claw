use std::path::PathBuf;

use platform::state_dir::CanonicalStateDir;

use ::diagnostics::{
    DiagnosticsArchiveProducer, DiagnosticsArchiveRoots, RuntimeFlightRecorder,
    RuntimeStartupDiagnostics,
};

pub(in crate::composition::host) struct RuntimeDiagnostics {
    pub(in crate::composition::host) observation: RuntimeFlightRecorder,
    pub(in crate::composition::host) matcha_startup: RuntimeStartupDiagnostics,
    pub(in crate::composition::host) openclaw_startup: RuntimeStartupDiagnostics,
}

pub(in crate::composition::host) fn prepare_runtime_diagnostics(
    runtime_observation: ::diagnostics::RuntimeObservationConfig,
) -> RuntimeDiagnostics {
    RuntimeDiagnostics {
        observation: RuntimeFlightRecorder::new(runtime_observation),
        matcha_startup: RuntimeStartupDiagnostics::new(),
        openclaw_startup: RuntimeStartupDiagnostics::new(),
    }
}

pub(in crate::composition::host) fn prepare_diagnostics_archive(
    product_state_root: &CanonicalStateDir,
    openclaw_state_root: &CanonicalStateDir,
    matcha_state_root: PathBuf,
    app_log_dir: PathBuf,
    runtime_observation: RuntimeFlightRecorder,
) -> DiagnosticsArchiveProducer {
    // Archive output is product-owned; runtime log collection spans OpenClaw, Matcha Agent and
    // the desktop shell's app log directory.
    DiagnosticsArchiveProducer::from_roots(
        DiagnosticsArchiveRoots {
            output_state_root: product_state_root.as_path().to_path_buf(),
            runtime_state_root: openclaw_state_root.as_path().to_path_buf(),
            matcha_state_root: Some(matcha_state_root),
            app_log_dir,
        },
        runtime_observation,
    )
}

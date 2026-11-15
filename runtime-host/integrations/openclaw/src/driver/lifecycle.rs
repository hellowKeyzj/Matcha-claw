use std::sync::Arc;

use foundation::process::supervision::{
    CommandReceipt, CompletionError, RestartOutcome, StartOutcome, SupervisorPhase,
    SupervisorSnapshot, TerminationCompletion,
};
use runtime_directory::{
    LifecycleOps, OwnedRuntimeFuture, RuntimeLifecycleFailure, RuntimeStartFailure,
};
use tokio::sync::watch;

use crate::{
    driver::{OpenClawDriver, SupervisorLifecycleHandle},
    lifecycle::logs::{LifecycleDiagnostic, LifecycleDiagnosticCategory, LogStream},
};

impl LifecycleOps for OpenClawDriver {
    fn snapshot(&self) -> SupervisorSnapshot {
        self.owner().snapshot()
    }

    fn subscribe(&self) -> watch::Receiver<SupervisorSnapshot> {
        self.owner().subscribe()
    }

    fn start(&self) -> OwnedRuntimeFuture<Result<StartOutcome, RuntimeStartFailure>> {
        let supervisor = self.supervisor_handle();
        let gateway_port = self.gateway_port;
        let plugins = self.plugins();
        let diagnostic_reporter = Arc::clone(&self.diagnostic_reporter);
        let logs = self.lifecycle_logs.clone();
        Box::pin(async move {
            let started = platform::trace::enabled().then(std::time::Instant::now);
            if platform::trace::enabled() {
                eprintln!("[startup-trace] source=openclaw-launch phase=plugin-prepare stage=start");
            }
            let prepared =
                prepare_openclaw_lifecycle(&supervisor, gateway_port, plugins, diagnostic_reporter)
                    .await;
            if platform::trace::enabled() {
                eprintln!(
                    "[startup-trace] source=openclaw-launch phase=plugin-prepare stage=end duration_ms={} success={}",
                    started.map(|started| started.elapsed().as_millis()).unwrap_or_default(),
                    prepared.is_ok()
                );
            }
            logs.append(
                LogStream::Stdout,
                format!("[gateway] lifecycle preparation result={prepared:?}").as_bytes(),
            );
            logs.flush().await;
            prepared.map_err(|_| RuntimeStartFailure::CompletionFailed)?;
            if platform::trace::enabled() {
                eprintln!("[startup-trace] source=openclaw-launch phase=process-start stage=start");
            }
            let result = start_supervisor(supervisor).await;
            logs.append(
                LogStream::Stdout,
                format!("[gateway] start result={result:?}").as_bytes(),
            );
            logs.flush().await;
            result
        })
    }

    fn stop(&self) -> OwnedRuntimeFuture<Result<TerminationCompletion, RuntimeLifecycleFailure>> {
        let supervisor = self.supervisor_handle();
        let logs = self.lifecycle_logs.clone();
        Box::pin(async move {
            let result = stop_supervisor(supervisor).await;
            logs.append(
                LogStream::Stdout,
                format!("[gateway] stop result={result:?}").as_bytes(),
            );
            logs.flush().await;
            result
        })
    }

    fn restart(&self) -> OwnedRuntimeFuture<Result<RestartOutcome, RuntimeLifecycleFailure>> {
        let supervisor = self.supervisor_handle();
        let gateway_port = self.gateway_port;
        let plugins = self.plugins();
        let diagnostic_reporter = Arc::clone(&self.diagnostic_reporter);
        let logs = self.lifecycle_logs.clone();
        Box::pin(async move {
            prepare_openclaw_lifecycle(&supervisor, gateway_port, plugins, diagnostic_reporter)
                .await
                .map_err(|_| RuntimeLifecycleFailure::CompletionFailed)?;
            let result = restart_supervisor(supervisor).await;
            logs.append(
                LogStream::Stdout,
                format!("[gateway] restart result={result:?}").as_bytes(),
            );
            logs.flush().await;
            result
        })
    }
}

impl OpenClawDriver {
    pub fn supervisor_handle(&self) -> SupervisorLifecycleHandle {
        self.owner()
    }
}

pub async fn prepare_openclaw_lifecycle(
    supervisor: &SupervisorLifecycleHandle,
    gateway_port: u16,
    plugins: crate::native_config::plugins::PluginProjection,
    diagnostic_reporter: Arc<dyn Fn(LifecycleDiagnostic) + Send + Sync>,
) -> Result<(), ()> {
    if supervisor.snapshot().phase() != SupervisorPhase::Running {
        crate::lifecycle::port_guard::ensure_gateway_port_available(gateway_port)
            .await
            .map_err(|_| ())?;
    }
    prepare_openclaw_plugin_readiness(plugins, &diagnostic_reporter);
    Ok(())
}

fn prepare_openclaw_plugin_readiness(
    plugins: crate::native_config::plugins::PluginProjection,
    diagnostic_reporter: &Arc<dyn Fn(LifecycleDiagnostic) + Send + Sync>,
) {
    let enabled_ids = match plugins.catalog() {
        Ok(catalog) => catalog.execution.enabled_plugin_ids,
        Err(_) => {
            report_openclaw_configuration_rejected(diagnostic_reporter);
            return;
        }
    };
    let configured_channel_ids = match plugins.configured_channel_plugin_ids() {
        Ok(ids) => {
            if plugins.reconcile_configured_channel_plugins(&ids).is_err()
                || plugins
                    .apply_configured_channel_startup_config(&ids)
                    .is_err()
            {
                report_openclaw_configuration_rejected(diagnostic_reporter);
            }
            ids
        }
        Err(_) => {
            report_openclaw_configuration_rejected(diagnostic_reporter);
            Vec::new()
        }
    };
    let mut startup_ids = enabled_ids;
    startup_ids.extend(configured_channel_ids);
    startup_ids.sort();
    startup_ids.dedup();
    let managed = plugins.reconcile_enabled_managed_plugins(&startup_ids);
    if managed.is_err() {
        report_openclaw_configuration_rejected(diagnostic_reporter);
    }
    if plugins.reconcile_installed_records().is_err() {
        report_openclaw_configuration_rejected(diagnostic_reporter);
    }
    if plugins.reconcile_preinstalled_skills().is_err() {
        report_openclaw_configuration_rejected(diagnostic_reporter);
    }
    if plugins
        .apply_startup_lifecycle(&startup_ids, managed.as_ref().ok())
        .is_err()
    {
        report_openclaw_configuration_rejected(diagnostic_reporter);
    }
}

fn report_openclaw_configuration_rejected(
    diagnostic_reporter: &Arc<dyn Fn(LifecycleDiagnostic) + Send + Sync>,
) {
    diagnostic_reporter(LifecycleDiagnostic::new(
        LogStream::Stderr,
        LifecycleDiagnosticCategory::ConfigurationRejected,
    ));
}

async fn start_supervisor(
    supervisor: SupervisorLifecycleHandle,
) -> Result<StartOutcome, RuntimeStartFailure> {
    match supervisor.enqueue_start().await {
        CommandReceipt::Accepted(completion) | CommandReceipt::Shared(completion) => {
            completion.wait().await.map_err(map_start_completion_error)
        }
        CommandReceipt::AlreadySatisfied => Ok(StartOutcome::Started),
        CommandReceipt::Busy => Err(RuntimeStartFailure::Busy),
        CommandReceipt::Rejected(rejection) => Err(RuntimeStartFailure::Rejected(rejection)),
        CommandReceipt::ShuttingDown => Err(RuntimeStartFailure::ShuttingDown),
    }
}

async fn stop_supervisor(
    supervisor: SupervisorLifecycleHandle,
) -> Result<TerminationCompletion, RuntimeLifecycleFailure> {
    match supervisor.enqueue_stop().await {
        CommandReceipt::Accepted(completion) | CommandReceipt::Shared(completion) => completion
            .wait()
            .await
            .map_err(map_lifecycle_completion_error),
        CommandReceipt::AlreadySatisfied => Err(RuntimeLifecycleFailure::AlreadySatisfied),
        CommandReceipt::Busy => Err(RuntimeLifecycleFailure::Busy),
        CommandReceipt::Rejected(rejection) => Err(RuntimeLifecycleFailure::Rejected(rejection)),
        CommandReceipt::ShuttingDown => Err(RuntimeLifecycleFailure::ShuttingDown),
    }
}

pub async fn restart_supervisor(
    supervisor: SupervisorLifecycleHandle,
) -> Result<RestartOutcome, RuntimeLifecycleFailure> {
    match supervisor.enqueue_restart().await {
        CommandReceipt::Accepted(completion) | CommandReceipt::Shared(completion) => completion
            .wait()
            .await
            .map_err(map_lifecycle_completion_error),
        CommandReceipt::AlreadySatisfied => Err(RuntimeLifecycleFailure::AlreadySatisfied),
        CommandReceipt::Busy => Err(RuntimeLifecycleFailure::Busy),
        CommandReceipt::Rejected(rejection) => Err(RuntimeLifecycleFailure::Rejected(rejection)),
        CommandReceipt::ShuttingDown => Err(RuntimeLifecycleFailure::ShuttingDown),
    }
}

fn map_start_completion_error(error: CompletionError) -> RuntimeStartFailure {
    match error {
        CompletionError::Failed(_) => RuntimeStartFailure::CompletionFailed,
        CompletionError::SupervisorStopped => RuntimeStartFailure::SupervisorStopped,
    }
}

fn map_lifecycle_completion_error(error: CompletionError) -> RuntimeLifecycleFailure {
    match error {
        CompletionError::Failed(_) => RuntimeLifecycleFailure::CompletionFailed,
        CompletionError::SupervisorStopped => RuntimeLifecycleFailure::SupervisorStopped,
    }
}

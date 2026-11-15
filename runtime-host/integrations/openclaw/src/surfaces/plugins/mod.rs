pub mod gateway;

use std::sync::Arc;

use foundation::process::supervision::SupervisorPhase;

use plugins_module::{
    Catalog, CatalogEntry, ConfigurationOutcome, Execution, Operation, OperationOutcome,
    PluginError, Runtime, RuntimeEntry, ports::PluginsFuture,
};
use runtime_directory::LifecycleOps as _;

use crate::{driver::OpenClawDriver, native_config::plugins as openclaw_plugins};

pub trait OpenClawPluginsAdmissionPort: Send + Sync {
    fn admit_openclaw_plugins_request(&self) -> bool;
}

pub trait OpenClawPluginsLifecyclePort: Send + Sync {
    fn start_openclaw_runtime<'a>(&'a self) -> PluginsFuture<'a, bool>;
    /// Called only within an admitted plugin mutation, including its shutdown drain.
    fn restart_openclaw_runtime<'a>(&'a self) -> PluginsFuture<'a, bool>;
}

#[derive(Clone)]
pub struct OpenClawPluginsPort {
    admission: Arc<dyn OpenClawPluginsAdmissionPort>,
    driver: Arc<OpenClawDriver>,
    lifecycle: Arc<dyn OpenClawPluginsLifecyclePort>,
}

impl OpenClawPluginsPort {
    pub fn new(
        admission: Arc<dyn OpenClawPluginsAdmissionPort>,
        driver: Arc<OpenClawDriver>,
        lifecycle: Arc<dyn OpenClawPluginsLifecyclePort>,
    ) -> Self {
        Self {
            admission,
            driver,
            lifecycle,
        }
    }

    fn open_claw_is_running(&self) -> bool {
        self.driver.as_ref().readiness()
    }

    async fn configure_plugin(&self, plugin_id: &str, enabled: bool) -> ConfigurationOutcome {
        let phase = self.driver.snapshot().phase();
        if !matches!(phase, SupervisorPhase::Idle | SupervisorPhase::Running) {
            return ConfigurationOutcome::Unknown;
        }
        let plugins = self.driver.plugins();
        let toggle = match plugins.prepare_toggle(plugin_id, enabled) {
            Ok(toggle) => toggle,
            Err(outcome) => return map_configuration_outcome(outcome),
        };
        // A running Gateway keeps its startup inventory. Only changed code needs a new one.
        let ready = match phase {
            SupervisorPhase::Idle => self.lifecycle.start_openclaw_runtime().await,
            SupervisorPhase::Running if toggle.artifact_changed => {
                self.lifecycle.restart_openclaw_runtime().await
            }
            _ => true,
        };
        if !ready {
            return ConfigurationOutcome::Unknown;
        }
        let client = self.driver.gateway.client();
        let switch = match gateway::configuration::set_enabled(
            &client, &toggle, &plugins, &self.driver.openclaw_dir,
        ).await {
            Ok(switch) => switch,
            Err(outcome) => return outcome,
        };
        if matches!(switch, gateway::configuration::SwitchRestart::HostRequired)
            && !self.lifecycle.restart_openclaw_runtime().await
        {
            return ConfigurationOutcome::Unknown;
        }
        let Ok(defaults) = gateway::configuration::apply_defaults(&client, &toggle, &switch).await
        else {
            return ConfigurationOutcome::DefaultsUnconfirmed;
        };
        let effects = plugins.finish_toggle(&toggle, &client).await;
        let prompt_ready = match defaults {
            gateway::configuration::DefaultsApplication::Applied => true,
            gateway::configuration::DefaultsApplication::RestartForPrompt => {
                self.lifecycle.restart_openclaw_runtime().await
            }
            gateway::configuration::DefaultsApplication::PromptUnconfirmed => false,
        };
        if effects.is_ok() && prompt_ready {
            ConfigurationOutcome::Configured
        } else {
            ConfigurationOutcome::DefaultsUnconfirmed
        }
    }
}

impl plugins_module::ports::PluginsPort for OpenClawPluginsPort {
    fn admit_mutation(&self) -> Result<(), ()> {
        if self.admission.admit_openclaw_plugins_request() { Ok(()) } else { Err(()) }
    }

    fn set_enabled_admitted<'a>(
        &'a self,
        plugin_id: String,
        enabled: bool,
    ) -> PluginsFuture<'a, Result<ConfigurationOutcome, ()>> {
        Box::pin(async move { Ok(self.configure_plugin(&plugin_id, enabled).await) })
    }

    fn operation_admitted<'a>(
        &'a self,
        operation: Operation,
        plugin_id: String,
    ) -> PluginsFuture<'a, Result<OperationOutcome, ()>> {
        Box::pin(async move {
            if !self.open_claw_is_running() {
                return Ok(OperationOutcome::Unknown);
            }
            let provider = self.driver.plugin_provider();
            let outcome = provider.operation(operation, &plugin_id);
            if outcome != OperationOutcome::Configured {
                return Ok(outcome);
            }
            if !self.lifecycle.restart_openclaw_runtime().await {
                return Ok(OperationOutcome::Unknown);
            }
            Ok(if operation == Operation::Uninstall {
                provider.finalize_uninstall(&plugin_id)
            } else {
                outcome
            })
        })
    }

    fn catalog<'a>(&'a self) -> PluginsFuture<'a, Result<Result<Catalog, PluginError>, ()>> {
        Box::pin(async move {
            if !self.admission.admit_openclaw_plugins_request() {
                return Err(());
            }
            Ok(self.driver.plugin_provider().catalog())
        })
    }

    fn runtime<'a>(&'a self) -> PluginsFuture<'a, Result<Result<Runtime, PluginError>, ()>> {
        Box::pin(async move {
            if !self.admission.admit_openclaw_plugins_request() {
                return Err(());
            }
            Ok(self
                .driver
                .plugin_provider()
                .runtime(self.open_claw_is_running()))
        })
    }

    fn set_enabled<'a>(
        &'a self,
        plugin_id: String,
        enabled: bool,
    ) -> PluginsFuture<'a, Result<ConfigurationOutcome, ()>> {
        Box::pin(async move {
            if !self.admission.admit_openclaw_plugins_request() {
                return Ok(ConfigurationOutcome::Unknown);
            }
            self.set_enabled_admitted(plugin_id, enabled).await
        })
    }

    fn operation<'a>(
        &'a self,
        operation: Operation,
        plugin_id: String,
    ) -> PluginsFuture<'a, Result<OperationOutcome, ()>> {
        Box::pin(async move {
            if !self.admission.admit_openclaw_plugins_request() {
                return Ok(OperationOutcome::Unknown);
            }
            self.operation_admitted(operation, plugin_id).await
        })
    }
}

pub struct OpenClawPluginProvider {
    projection: openclaw_plugins::PluginProjection,
}

impl OpenClawPluginProvider {
    pub fn new(projection: openclaw_plugins::PluginProjection) -> Self {
        Self { projection }
    }

    pub fn catalog(&self) -> Result<Catalog, PluginError> {
        self.projection
            .catalog()
            .map(map_catalog)
            .map_err(|_| PluginError::Config)
    }

    pub fn runtime(&self, running: bool) -> Result<Runtime, PluginError> {
        self.projection
            .runtime(running)
            .map(map_runtime)
            .map_err(|_| PluginError::Config)
    }

    pub fn operation(&self, operation: Operation, plugin_id: &str) -> OperationOutcome {
        map_operation_outcome(self.projection.operation(
            match operation {
                Operation::Install => openclaw_plugins::PluginOperation::Install,
                Operation::Update => openclaw_plugins::PluginOperation::Update,
                Operation::Uninstall => openclaw_plugins::PluginOperation::Uninstall,
            },
            plugin_id,
        ))
    }

    pub fn finalize_uninstall(&self, plugin_id: &str) -> OperationOutcome {
        map_operation_outcome(self.projection.finalize_uninstall(plugin_id))
    }
}

fn map_catalog(catalog: openclaw_plugins::Catalog) -> Catalog {
    Catalog {
        success: catalog.success,
        execution: Execution {
            enabled_plugin_ids: catalog.execution.enabled_plugin_ids,
        },
        plugins: catalog.plugins.into_iter().map(map_catalog_entry).collect(),
    }
}

fn map_catalog_entry(entry: openclaw_plugins::CatalogEntry) -> CatalogEntry {
    CatalogEntry {
        runtime: entry.runtime,
        id: entry.id,
        name: entry.name,
        version: entry.version,
        kind: entry.kind,
        platform: entry.platform,
        description: entry.description,
        companion_skill_slugs: entry.companion_skill_slugs,
        enabled: entry.enabled,
        installed: entry.installed,
        update_available: entry.update_available,
        companion_skill_ready: entry.companion_skill_ready,
    }
}

fn map_runtime(runtime: openclaw_plugins::Runtime) -> Runtime {
    Runtime {
        success: runtime.success,
        lifecycle: runtime.lifecycle,
        state: runtime.state,
        health: runtime.health,
        execution: Execution {
            enabled_plugin_ids: runtime.execution.enabled_plugin_ids,
        },
        plugins: runtime
            .plugins
            .into_iter()
            .map(|entry| RuntimeEntry {
                id: entry.id,
                status: entry.status,
            })
            .collect(),
    }
}

fn map_configuration_outcome(outcome: openclaw_plugins::SetEnabledOutcome) -> ConfigurationOutcome {
    match outcome {
        openclaw_plugins::SetEnabledOutcome::Configured => ConfigurationOutcome::Configured,
        openclaw_plugins::SetEnabledOutcome::Rejected => ConfigurationOutcome::Rejected,
        openclaw_plugins::SetEnabledOutcome::Unknown => ConfigurationOutcome::Unknown,
    }
}

fn map_operation_outcome(outcome: openclaw_plugins::PluginOperationOutcome) -> OperationOutcome {
    match outcome {
        openclaw_plugins::PluginOperationOutcome::Configured => OperationOutcome::Configured,
        openclaw_plugins::PluginOperationOutcome::Rejected => OperationOutcome::Rejected,
        openclaw_plugins::PluginOperationOutcome::Unknown => OperationOutcome::Unknown,
    }
}

use std::{io::Write, path::PathBuf, sync::Arc, time::Duration};

use platform::mcp::{
    CallToolResult, CapabilityCatalog, CapabilityProvider, ProviderRegistration,
    ReadResourceFuture, Registry, ToolCallError, ToolResultFuture,
};
use serde_json::{Map, Value};
use tokio::sync::oneshot;

mod gateway;
use gateway::Gateway;

pub(super) struct AppPlugins {
    watch: tokio::task::JoinHandle<()>,
}

impl AppPlugins {
    pub(super) async fn attach(state_dir: PathBuf, registry: &Registry) -> Result<Self, ()> {
        let gateway = Arc::new(Gateway::new(state_dir)?);
        let registration = registry
            .register(gateway.clone(), CapabilityCatalog::default())
            .map_err(|_| ())?;
        let (first, ready) = oneshot::channel();
        let provider = Self {
            watch: tokio::spawn(observe(gateway, registration, first)),
        };
        // Preserve the first full list when Main responds promptly without making it a startup prerequisite.
        let _ = tokio::time::timeout(Duration::from_secs(5), ready).await;
        Ok(provider)
    }

    pub(super) async fn close(mut self) {
        self.watch.abort();
        let _ = (&mut self.watch).await;
    }
}

impl Drop for AppPlugins {
    fn drop(&mut self) {
        self.watch.abort();
    }
}

impl CapabilityProvider for Gateway {
    fn call_tool<'a>(
        &'a self,
        name: &'a str,
        arguments: &'a Map<String, Value>,
    ) -> ToolResultFuture<'a> {
        Box::pin(async move {
            match self.call(name, arguments).await {
                Err(ToolCallError::ExecutionText(text)) => Ok(CallToolResult::error(text)),
                result => result,
            }
        })
    }

    fn read_resource<'a>(&'a self, uri: &'a str) -> ReadResourceFuture<'a> {
        Box::pin(self.read(uri))
    }
}

async fn observe(
    gateway: Arc<Gateway>,
    registration: ProviderRegistration,
    first: oneshot::Sender<()>,
) {
    let mut first = Some(first);
    let mut current: Option<(String, String)> = None;
    let mut reported_unavailable = false;
    loop {
        let healthy = match gateway.discovery() {
            Ok(Some(discovery)) => {
                if current
                    .as_ref()
                    .is_some_and(|(identity, _)| identity != &discovery.identity)
                {
                    let _ = registration.replace(CapabilityCatalog::default());
                    current = None;
                }
                let revision = current.as_ref().map(|(_, revision)| revision.as_str());
                match gateway.catalog(&discovery, revision).await {
                    Ok(Some(catalog)) => {
                        let accepted = registration
                            .replace(CapabilityCatalog {
                                tools: catalog.tools,
                                resources: catalog.resources,
                            })
                            .is_ok();
                        if accepted {
                            current = Some((discovery.identity, catalog.revision));
                        }
                        accepted
                    }
                    Ok(None) => continue,
                    Err(()) => false,
                }
            }
            Ok(None) => current.is_none(),
            Err(_) => false,
        };
        if !healthy {
            if current.take().is_some() {
                let _ = registration.replace(CapabilityCatalog::default());
            }
            if !reported_unavailable {
                let _ = writeln!(
                    std::io::stderr(),
                    "runtime-host mcp: app plugin catalog unavailable; dynamic capabilities withdrawn"
                );
            }
        }
        reported_unavailable = !healthy;
        if let Some(first) = first.take() {
            let _ = first.send(());
        }
        // Missing/failed gateways are rediscovered; calls and their side effects are never retried.
        tokio::time::sleep(Duration::from_secs(1)).await;
    }
}

use std::{future::Future, pin::Pin, sync::Arc};

use tokio::io::{AsyncRead, AsyncWrite};

use super::{runtime, shutdown::shutdown_host};
use crate::{
    HostInput,
    control::ControlError,
    module_registry::{
        install::{InstallModulesInput, prepare_module_install},
        private_control::PrivateControlRegistry,
    },
};

pub struct AppInput<R, W> {
    pub host: HostInput,
    pub verifier: platform::capability::CapabilityDecisionVerifier,
    pub provider_credential_resolver: Option<provider_module::Resolver>,
    pub webhook_token: organization::WebhookToken,
    pub runtime_host_transport_port: u16,
    pub control_input: R,
    pub control_output: W,
}

pub fn run_app_service<R, W>(
    app: AppInput<R, W>,
) -> Pin<Box<impl Future<Output = Result<(), ControlError>>>>
where
    R: AsyncRead + Send + Unpin + 'static,
    W: AsyncWrite + Send + Unpin,
{
    Box::pin(async move {
        let AppInput {
            host: input,
            verifier,
            provider_credential_resolver,
            webhook_token,
            runtime_host_transport_port,
            control_input,
            mut control_output,
        } = app;
        let mut mcp = crate::mcp::Discovery::prepare(
            &input.open_claw.runtime_host_mcp_state_dir,
            runtime_host_transport_port,
        )
        .map_err(|_| ControlError::Transport("MCP discovery"))?;
        let verifier = Arc::new(tokio::sync::Mutex::new(verifier));
        let mut runtime = match runtime::start(input, Arc::clone(&verifier)).await {
            Ok(runtime) => runtime,
            Err(error) => {
                if matches!(
                    error,
                    ControlError::Construction(crate::ConstructionError::ProviderMigration(_))
                ) {
                    let output = crate::control::wire::Output::StartupFailure(
                        crate::control::wire::StartupFailure::provider_migration(),
                    );
                    if let Ok(bytes) = crate::control::wire::encode(&output) {
                        let _ = crate::control::frame::encode(&mut control_output, &bytes).await;
                    }
                }
                return Err(error);
            }
        };

        let provider_private_resolver =
            provider_credential_resolver.unwrap_or_else(provider_module::Resolver::disabled);
        if runtime
            .handles
            .provider
            .configure_private_resolver(provider_private_resolver.clone())
            .await
            .is_err()
        {
            return Err(shutdown_after_failure(
                &mut runtime,
                ControlError::Transport("provider credential resolver"),
            )
            .await);
        }
        runtime.handles.wiki.start_source_watch();
        let provider_private_resolver = Arc::new(provider_private_resolver);
        if runtime
            .handles
            .session
            .clone()
            .configure_private_resolver(provider_private_resolver.clone())
            .await
            .is_err()
        {
            return Err(shutdown_after_failure(
                &mut runtime,
                ControlError::Transport("session credential resolver"),
            )
            .await);
        }
        if runtime
            .handles
            .connector
            .clone()
            .configure_private_resolver(provider_private_resolver)
            .await
            .is_err()
        {
            return Err(shutdown_after_failure(
                &mut runtime,
                ControlError::Transport("connector credential resolver"),
            )
            .await);
        }

        let install_plan = prepare_module_install(InstallModulesInput {
            handles: &runtime.handles,
            verifier: Arc::clone(&verifier),
            webhook_token,
            mcp: mcp.descriptor(
                runtime.handles.organization.clone(),
                runtime.handles.runtime_directory.clone(),
                runtime.handles.wiki.handle().clone(),
                crate::composition::host::ports::maintenance::from_handles(&runtime.handles),
            ),
        });
        let route_snapshot = install_plan.route_snapshot();
        let router = crate::http::Router::new(route_snapshot.clone());
        let route_registration = runtime
            .host_mut()
            .register_route_effects(&route_snapshot, router.clone());
        drop(route_snapshot);
        if let Err(error) = route_registration {
            return Err(
                shutdown_after_failure(&mut runtime, ControlError::ModuleInstall(error)).await,
            );
        }
        let private_control_catalog =
            match install_plan.install(&runtime.host_mut().module_effect_registrations()) {
                Ok(snapshot) => snapshot,
                Err(error) => {
                    return Err(shutdown_after_failure(
                        &mut runtime,
                        ControlError::ModuleInstall(error),
                    )
                    .await);
                }
            };
        let private_control = PrivateControlRegistry::from_snapshot(
            private_control_catalog,
            runtime.handles.world.clone(),
            runtime.handles.world_authority.clone(),
            runtime.handles.world_storage.clone(),
        );
        let http_server = match crate::http::Server::bind(runtime_host_transport_port, router).await
        {
            Ok(transport) => transport,
            Err(_) => {
                return Err(shutdown_after_failure(
                    &mut runtime,
                    ControlError::Transport("http server"),
                )
                .await);
            }
        };
        if let Some(credentials) = runtime.handles.sealed_resource.matcha_reader_credentials() {
            let source = match matcha_agent::sealed::ReaderSource::new(
                format!("http://{}", http_server.local_addr()),
                credentials.token().to_owned(),
            ) {
                Ok(source) => source,
                Err(_) => {
                    drop(http_server);
                    return Err(shutdown_after_failure(
                        &mut runtime,
                        ControlError::Transport("sealed reader source"),
                    )
                    .await);
                }
            };
            if runtime
                .handles
                .matcha_agent
                .set_sealed_reader_source(source)
                .is_err()
            {
                drop(http_server);
                return Err(shutdown_after_failure(
                    &mut runtime,
                    ControlError::Transport("sealed reader source"),
                )
                .await);
            }
        }
        runtime.spawn_owner();
        if let Err(error) = mcp.publish() {
            drop(http_server);
            let retirement = mcp.retire();
            platform::trace::runtime_trace("host.service.result", || {
                serde_json::json!({
                    "resultSource": "mcp_discovery_publish",
                    "outcome": if error.commit_unknown() { "commit_unknown" } else { "publish_failed" },
                    "cleanupFailed": error.cleanup_failed(),
                    "retirementFailed": retirement.is_err(),
                })
            });
            return Err(shutdown_after_failure(
                &mut runtime,
                ControlError::Transport("MCP discovery"),
            )
            .await);
        }
        let (mut http_server, http_completion) = http_server.into_scoped_extension();
        runtime.http_completion = Some(http_completion);
        let result = runtime::run_private_control(
            &mut runtime,
            private_control,
            control_input,
            control_output,
        )
        .await;
        trace_service_result("control", &result);
        http_server.dispose_all_lifo().await;
        let http_result = if let Some(completion) = runtime.http_completion.take() {
            let result = match completion.await {
                Ok(Ok(())) => Ok(()),
                _ => Err(ControlError::Transport("http server")),
            };
            trace_service_result("http", &result);
            result
        } else {
            // Private control already observed and reported the listener exit.
            Ok(())
        };
        if mcp.retire().is_err() {
            platform::trace::runtime_trace(
                "host.service.result",
                || serde_json::json!({ "resultSource": "mcp_discovery_retire", "outcome": "transport" }),
            );
        }
        let shutdown = shutdown_runtime(&mut runtime).await;
        trace_service_result("shutdown", &shutdown);
        result.and(http_result).and(shutdown)
    })
}

fn trace_service_result(source: &'static str, result: &Result<(), ControlError>) {
    platform::trace::runtime_trace("host.service.result", || {
        let outcome = match result {
            Ok(()) => "ok",
            Err(error) => match error {
                ControlError::Construction(_) => "construction",
                ControlError::ModuleInstall(_) => "module_install",
                ControlError::Start(_) => "start",
                ControlError::Input => "input",
                ControlError::InvalidCommand => "invalid_command",
                ControlError::Output => "output",
                ControlError::OutputEncoding => "output_encoding",
                ControlError::OutputClosed => "output_closed",
                ControlError::Owner => "owner",
                ControlError::CommandTask => "command_task",
                ControlError::Shutdown => "shutdown",
                ControlError::Transport(_) => "transport",
            },
        };
        serde_json::json!({ "resultSource": source, "outcome": outcome })
    });
}

async fn shutdown_runtime(runtime: &mut runtime::RuntimeService) -> Result<(), ControlError> {
    if runtime.owner.is_none() {
        runtime.spawn_owner();
    }
    let owner = runtime
        .owner
        .as_mut()
        .expect("runtime owner must be spawned");
    shutdown_host(owner).await
}

pub(super) async fn shutdown_after_failure(
    runtime: &mut runtime::RuntimeService,
    primary: ControlError,
) -> ControlError {
    let _ = shutdown_runtime(runtime).await;
    primary
}

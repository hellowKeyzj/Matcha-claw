use std::{io::Write, path::PathBuf, process::ExitCode, sync::Arc};

use organization::TeamRunMcpFacade;
use platform::mcp::{Registry, ToolCatalog, ToolProvider, run_stdio_registry};
use wiki::WikiMcpFacade;

use super::{Family, client::Client};

pub fn run() -> ExitCode {
    let capability = super::iab::consume_capability();
    run_connection(capability)
}

#[tokio::main(flavor = "current_thread")]
async fn run_connection(capability: Option<super::iab::Capability>) -> ExitCode {
    let mut stderr = std::io::stderr();
    let Ok(config) = McpInvocation::parse() else {
        eprintln!("runtime-host mcp: artifact configuration is invalid");
        return ExitCode::FAILURE;
    };

    let Ok(client) = Client::new(config.state_dir.clone()) else {
        let _ = writeln!(
            stderr,
            "runtime-host mcp: builtin tool client could not be created"
        );
        return ExitCode::FAILURE;
    };
    let client = Arc::new(client);
    let team_client = Arc::clone(&client);
    let team_run = TeamRunMcpFacade::new(Box::new(move |name, arguments, invocation| {
        let client = Arc::clone(&team_client);
        Box::pin(async move { client.call_team(name, arguments, invocation).await })
    }));
    let maintenance_client = Arc::clone(&client);
    let maintenance = maintenance::MaintenanceMcpFacade::new(move |name, arguments| {
        let client = Arc::clone(&maintenance_client);
        Box::pin(async move { client.call(Family::Maintenance, name, arguments).await })
    });
    let wiki = WikiMcpFacade::new(move |name, arguments| {
        let client = Arc::clone(&client);
        Box::pin(async move { client.call(Family::Wiki, name, arguments).await })
    });
    let providers: Vec<Box<dyn ToolProvider>> =
        vec![Box::new(team_run), Box::new(wiki), Box::new(maintenance)];
    let Ok(registry) = Registry::new(ToolCatalog::new(providers)) else {
        eprintln!("runtime-host mcp: builtin tool catalog is invalid");
        return ExitCode::FAILURE;
    };
    let iab = match capability {
        Some(capability) => {
            match super::iab::Iab::attach(config.state_dir.clone(), capability, &registry).await {
                Ok(provider) => Some(provider),
                Err(()) => {
                    let _ = writeln!(stderr, "runtime-host mcp: IAB provider unavailable");
                    None
                }
            }
        }
        None => None,
    };
    let app_plugins =
        match super::app_plugins::AppPlugins::attach(config.state_dir, &registry).await {
            Ok(provider) => Some(provider),
            Err(()) => {
                let _ = writeln!(stderr, "runtime-host mcp: app plugin provider unavailable");
                None
            }
        };
    let Ok(mut input) = foundation::process::StdinReader::open() else {
        let _ = writeln!(
            stderr,
            "runtime-host mcp: standard input could not be opened"
        );
        return ExitCode::FAILURE;
    };
    let result = run_stdio_registry(registry, &mut input, tokio::io::stdout()).await;
    if let Some(provider) = app_plugins {
        provider.close().await;
    }
    if let Some(provider) = iab {
        provider.close().await;
    }
    let closed = input.close();
    if let Err(error) = &result {
        let kind = error.kind();
        let _ = writeln!(stderr, "runtime-host mcp: stdio session failed ({kind:?})");
    }
    if let Err(error) = &closed {
        let kind = error.kind();
        let _ = writeln!(stderr, "runtime-host mcp: stdin close failed ({kind:?})");
    }
    match (result, closed) {
        (Ok(()), Ok(())) => ExitCode::SUCCESS,
        _ => ExitCode::FAILURE,
    }
}

struct McpInvocation {
    state_dir: PathBuf,
}

impl McpInvocation {
    fn parse() -> Result<Self, ()> {
        let mut args = std::env::args_os().skip(2);
        let mut state_dir = None;
        while let Some(flag) = args.next() {
            match flag.to_str() {
                Some("--state-dir") if state_dir.is_none() => {
                    state_dir = args.next().map(PathBuf::from)
                }
                _ => return Err(()),
            }
        }
        let state_dir = state_dir.ok_or(())?;
        if !state_dir.is_absolute() || state_dir.as_os_str().is_empty() {
            return Err(());
        }
        Ok(Self { state_dir })
    }
}

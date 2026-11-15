#![recursion_limit = "512"]

mod bootstrap;
mod relocation;

use std::{io::Write, path::PathBuf, process::ExitCode};

use runtime_host::{AppInput, run_app_service};
use tokio::io::{stdin, stdout};

fn main() -> ExitCode {
    if std::env::args_os()
        .nth(1)
        .is_some_and(|command| command == "mcp")
    {
        return runtime_host::mcp::run();
    }
    host_main()
}

#[tokio::main(flavor = "multi_thread", worker_threads = 2)]
async fn host_main() -> ExitCode {
    match run().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("runtime-host: {error}");
            ExitCode::FAILURE
        }
    }
}

async fn run() -> Result<(), Error> {
    let mut arguments = std::env::args_os().skip(1);
    let command = arguments.next();
    if command.as_ref().is_some_and(|command| command == "relocate-storage") {
        return match (arguments.next(), arguments.next()) {
            (Some(manifest), None) => relocation::run(&PathBuf::from(manifest)).map_err(Error::StorageRelocation),
            _ => Err(Error::Arguments),
        };
    }
    if command.is_some_and(|command| command == "world-materials") {
        return match (arguments.next(), arguments.next()) {
            (None, None) => world::serve_materials().await.map_err(Error::Materials),
            (Some(command), None) if command == "schema" => {
                let schema = world::export_material_schema().map_err(Error::MaterialsSchema)?;
                std::io::stdout().lock().write_all(&schema).map_err(Error::Materials)
            }
            _ => Err(Error::Arguments),
        };
    }
    if let Some(command) = migration_arguments()? {
        let report = match command {
            MigrationCommand::PreviewRework { source, limits } => {
                let limits: organization::ReworkMigrationLimits = serde_json::from_slice(
                    &std::fs::read(limits).map_err(Error::MigrationInput)?,
                ).map_err(Error::MigrationJson)?;
                serde_json::to_string(&organization::preview_rework_migration(&source, &limits)
                    .map_err(Error::ReworkMigration)?)
            }
            MigrationCommand::ApplyRework { source, target, confirmation } => {
                let confirmation: organization::ReworkMigrationPreview = serde_json::from_slice(
                    &std::fs::read(confirmation).map_err(Error::MigrationInput)?,
                ).map_err(Error::MigrationJson)?;
                serde_json::to_string(&organization::migrate_rework_budgets(&source, &target, &confirmation)
                    .map_err(Error::ReworkMigration)?)
            }
        }.map_err(|_| Error::MigrationReport)?;
        println!("{report}");
        return Ok(());
    }
    if std::env::var_os("MATCHACLAW_DEBUG_CRON_PROVIDER").is_some() {
        eprintln!("[DEBUG-cron-provider] host=process_started");
    }
    let mut control_input = stdin();
    let bootstrap = bootstrap::read(&mut control_input)
        .await
        .map_err(Error::Bootstrap)?;
    let parts = bootstrap.into_parts().map_err(Error::Startup)?;

    run_app_service(AppInput {
        host: parts.host,
        verifier: parts.verifier,
        provider_credential_resolver: parts.provider_credential_resolver,
        webhook_token: parts.webhook_token,
        runtime_host_transport_port: parts.runtime_host_transport_port,
        control_input,
        control_output: stdout(),
    })
    .await
    .map_err(Error::Control)
}

enum MigrationCommand {
    PreviewRework { source: PathBuf, limits: PathBuf },
    ApplyRework { source: PathBuf, target: PathBuf, confirmation: PathBuf },
}

fn migration_arguments() -> Result<Option<MigrationCommand>, Error> {
    let mut args = std::env::args_os().skip(1);
    let Some(command) = args.next() else {
        return Ok(None);
    };
    let preview = command == "preview-organization-rework";
    if !preview && command != "migrate-organization-rework" {
        return Err(Error::Arguments);
    }
    let mut source = None;
    let mut target = None;
    let mut limits = None;
    let mut confirmation = None;
    while let Some(flag) = args.next() {
        let value = args.next().ok_or(Error::Arguments)?;
        let slot = match flag.to_str() {
            Some("--source-db") if source.is_none() => &mut source,
            Some("--target-db") if !preview && target.is_none() => &mut target,
            Some("--limits") if preview && limits.is_none() => &mut limits,
            Some("--confirmation") if !preview && confirmation.is_none() => &mut confirmation,
            _ => return Err(Error::Arguments),
        };
        let path = PathBuf::from(value);
        if !path.is_absolute() {
            return Err(Error::Arguments);
        }
        *slot = Some(path);
    }
    let source = source.ok_or(Error::Arguments)?;
    Ok(Some(if preview {
        MigrationCommand::PreviewRework { source, limits: limits.ok_or(Error::Arguments)? }
    } else {
        MigrationCommand::ApplyRework {
            source,
            target: target.ok_or(Error::Arguments)?,
            confirmation: confirmation.ok_or(Error::Arguments)?,
        }
    }))
}

#[derive(Debug)]
enum Error {
    Arguments,
    StorageRelocation(String),
    ReworkMigration(organization::ReworkMigrationError),
    MigrationInput(std::io::Error),
    MigrationJson(serde_json::Error),
    MigrationReport,
    Materials(std::io::Error),
    MaterialsSchema(world_protocol::schema::SchemaFailure),
    Bootstrap(bootstrap::BootstrapError),
    Startup(bootstrap::StartupError),
    Control(runtime_host::ControlError),
}

impl std::fmt::Display for Error {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Arguments => formatter.write_str(
                "expected no arguments, relocate-storage <manifest-file>, world-materials [schema], mcp --state-dir <absolute directory>, preview-organization-rework --source-db <absolute offline database> --limits <absolute limits JSON>, or migrate-organization-rework --source-db <absolute offline database> --target-db <absolute new offline database> --confirmation <absolute confirmed preview JSON>; no automatic cutover",
            ),
            Self::StorageRelocation(error) => formatter.write_str(error),
            Self::ReworkMigration(error) => error.fmt(formatter),
            Self::MigrationInput(error) => write!(formatter, "organization migration input: {error}"),
            Self::MigrationJson(error) => write!(formatter, "organization migration JSON: {error}"),
            Self::MigrationReport => formatter.write_str("organization migration report could not be encoded"),
            Self::Materials(error) => write!(formatter, "world materials worker: {error}"),
            Self::MaterialsSchema(error) => error.fmt(formatter),
            Self::Bootstrap(error) => error.fmt(formatter),
            Self::Startup(error) => error.fmt(formatter),
            Self::Control(error) => error.fmt(formatter),
        }
    }
}

impl std::error::Error for Error {}

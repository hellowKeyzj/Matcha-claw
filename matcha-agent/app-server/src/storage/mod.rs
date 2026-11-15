mod files;
mod json_tokens;
mod native;
pub(crate) mod paths;
mod projects;
mod references;

use std::{fs::File, path::PathBuf};

use serde_json::Value;

use crate::{
    config::{Config, Paths},
    rpc,
    session::StorageRecords,
};
use files::Files;
use paths::{Relocation, same};

/// Offline copy-then-rebase only. The caller stops every storage owner, copies
/// and verifies all roles, then activates the target only after this succeeds.
/// Never open the source database (SQLite can mutate journals even on open).
pub async fn relocate(manifest: PathBuf) -> rpc::Result<()> {
    relocate_inner(manifest).await.map_err(|error| {
        // No paths, JSON fields, native output or nested sources reach stderr.
        let kind = error.data.as_ref().and_then(|data| data["kind"].as_str())
            .filter(|kind| !kind.is_empty() && kind.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'_'))
            .unwrap_or("storage_relocation_failed");
        rpc::Error::new(error.code, kind, format!(
            "Offline storage relocation failed ({kind}); do not activate this target; copy the unchanged source again before retrying"
        ))
    })
}

async fn relocate_inner(manifest: PathBuf) -> rpc::Result<()> {
    let relocation: Relocation =
        serde_json::from_slice(&files::read(&manifest)?).map_err(|_| failure("manifest_schema"))?;
    relocation.validate()?;
    if !relocation.source().exists() {
        if relocation.target().exists() {
            empty_home(relocation.target())?;
        }
        return Ok(());
    }
    let source = crate::workspace::checked_directory(relocation.source())?;
    let target = crate::workspace::checked_directory(relocation.target())?;
    if !same(&source, relocation.source()) || !same(&target, relocation.target()) {
        return Err(failure("home_redirected"));
    }
    if !source.join("matcha-agent.json").exists() {
        empty_home(&source)?;
        empty_home(&target)?;
        return Ok(());
    }
    // Read-only locking does not create, truncate or change the old lock file.
    let source_lock =
        File::open(source.join("matcha-agent.lock")).map_err(|_| failure("source_lock_missing"))?;
    source_lock
        .try_lock()
        .map_err(|_| failure("source_home_in_use"))?;
    files::inspect_tree(&target)?;
    let _target_lock = crate::config::offline_lock(&target)?;
    let paths = Paths::new(std::fs::canonicalize(&target).map_err(|_| failure("home_resolve"))?);
    let bytes = files::read(&paths.config_file())?;
    let mut config: Value = serde_json::from_slice(&bytes).map_err(|_| failure("config_schema"))?;
    let original: Config =
        serde_json::from_value(config.clone()).map_err(|_| failure("config_schema"))?;
    crate::config::validate_config(&original)?;
    for (agent_id, agent) in &original.agents {
        if agent.custody.is_some() {
            crate::agent::check_custody(
                &paths,
                agent_id,
                agent.custody.as_deref(),
                agent.owner.as_deref(),
            )
            .await?;
        }
    }
    for (agent_id, deletion) in &original.agent_deletions {
        crate::config::validate_id(agent_id)?;
        if deletion.agent_id != *agent_id {
            return Err(failure("agent_deletion_integrity"));
        }
        let directory = paths.agent_dir(agent_id)?;
        if directory.exists() && deletion.custody.is_some() {
            crate::agent::check_custody(
                &paths,
                agent_id,
                deletion.custody.as_deref(),
                deletion.owner.as_deref(),
            )
            .await?;
        }
    }
    let updated = references::config(&mut config, &relocation)?;
    let mut files = Files::new(paths.root().to_owned());
    if config != serde_json::from_slice::<Value>(&bytes).map_err(|_| failure("config_schema"))? {
        files.write(
            &paths.config_file(),
            serde_json::to_vec_pretty(&config).map_err(|_| failure("config_encode"))?,
        )?;
    }
    files.json(&paths.root().join("matcha-mcp.json"), |value| {
        references::preset(value, &relocation)
    })?;
    let projects = projects::Projects::read(&manifest, &relocation)?;
    let mut records = StorageRecords::prepare(&paths, &updated, &relocation)?;
    let moves = native::prepare(&paths, &updated, &relocation, &projects, &mut files)?;
    if let Some(records) = &mut records {
        records.rebase_transcripts(&moves)?;
        for workspace in records.workspaces()? {
            if relocation.copied_target(&workspace) && workspace.exists() {
                native::workspace(&workspace, &relocation, &mut files)?;
            }
        }
    }
    files.apply().await?;
    if let Some(records) = records {
        records.validate_history()?;
        records.commit()?;
    }
    // The sidecar is an execution artifact, not a durable second path authority.
    // Delete it only if it is a regular, single-link target file.
    let mut sidecar = manifest.as_os_str().to_owned();
    sidecar.push(".matcha-projects.json");
    let sidecar = PathBuf::from(sidecar);
    if sidecar.exists() && paths::relative(&sidecar, relocation.temporary()).is_some() {
        paths::absolute(&sidecar)?;
        let parent = sidecar
            .parent()
            .ok_or_else(|| failure("project_manifest_parent"))?;
        crate::workspace::checked_directory(parent)?;
        files::inspect_tree(&sidecar)?;
        std::fs::remove_file(sidecar).map_err(|_| failure("project_manifest_remove"))?;
    }
    drop(source_lock);
    Ok(())
}

fn empty_home(root: &std::path::Path) -> rpc::Result<()> {
    files::inspect_tree(root)?;
    let mut pending = files::entries(root)?;
    while let Some(path) = pending.pop() {
        if path.is_dir() {
            pending.extend(files::entries(&path)?);
        } else if path != root.join("matcha-agent.lock") {
            return Err(failure("native_home_incomplete"));
        }
    }
    Ok(())
}

pub(crate) fn failure(kind: &str) -> rpc::Error {
    rpc::Error::new(-32005, kind, "Offline storage relocation failed")
}

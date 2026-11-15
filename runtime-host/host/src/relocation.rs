use std::{fs, io::Read, path::{Component, Path, PathBuf}};

use platform::state_dir::CanonicalStateDir;
use serde::{Deserialize, Serialize};

const MANIFEST_LIMIT: u64 = 128 * 1024;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Manifest {
    version: u8,
    source: Layout,
    target: Layout,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Layout {
    desktop: PathBuf,
    host: PathBuf,
    open_claw: PathBuf,
    matcha_agent: PathBuf,
    product_state: PathBuf,
    runtime_local: PathBuf,
    tools: PathBuf,
    cache: PathBuf,
    logs: PathBuf,
    temp: PathBuf,
}

impl Layout {
    fn paths(&self) -> [&Path; 10] {
        [
            &self.desktop, &self.host, &self.open_claw, &self.matcha_agent,
            &self.product_state, &self.runtime_local, &self.tools, &self.cache,
            &self.logs, &self.temp,
        ]
    }

    fn verify(&mut self) -> Result<(), String> {
        for path in [
            &mut self.desktop, &mut self.host, &mut self.open_claw, &mut self.matcha_agent,
            &mut self.product_state, &mut self.runtime_local, &mut self.tools, &mut self.cache,
            &mut self.logs, &mut self.temp,
        ] {
            if !path.is_absolute() || path.as_os_str().as_encoded_bytes().contains(&0)
                || path.components().any(|part| matches!(part, Component::ParentDir | Component::CurDir)) {
                return Err("storage relocation requires clean absolute directories".into());
            }
            // Layout entries are mappings, not private stores (desktop/tools and missing roots included).
            let mut existing = path.as_path();
            loop {
                match fs::symlink_metadata(existing) {
                    Ok(_) => break,
                    Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                        existing = existing.parent().ok_or("storage relocation directory is unavailable")?;
                    }
                    Err(_) => return Err("storage relocation directory is unavailable".into()),
                }
            }
            for ancestor in existing.ancestors() {
                let metadata = fs::symlink_metadata(ancestor)
                    .map_err(|_| "storage relocation directory is unavailable")?;
                if !metadata.is_dir() || metadata.file_type().is_symlink() {
                    return Err("storage relocation rejects redirected directories".into());
                }
                #[cfg(windows)]
                {
                    use std::os::windows::fs::MetadataExt;
                    if metadata.file_attributes() & 0x0400 != 0 {
                        return Err("storage relocation rejects redirected directories".into());
                    }
                }
            }
            let root = fs::canonicalize(existing)
                .map_err(|_| "storage relocation directory could not be resolved")?;
            #[cfg(windows)]
            let root = {
                // Keep the same DOS/UNC form as native owner records, without imposing their ACLs.
                let text = root.to_str().ok_or("storage relocation directory is invalid")?;
                if let Some(unc) = text.strip_prefix(r"\\?\UNC\") {
                    PathBuf::from(format!(r"\\{unc}"))
                } else if let Some(dos) = text.strip_prefix(r"\\?\") {
                    if !matches!(Path::new(dos).components().next(), Some(Component::Prefix(prefix))
                        if matches!(prefix.kind(), std::path::Prefix::Disk(_))) {
                        return Err("storage relocation directory is invalid".into());
                    }
                    PathBuf::from(dos)
                } else {
                    root
                }
            };
            *path = root.join(path.strip_prefix(existing).map_err(|_| "invalid relocation directory")?);
        }
        Ok(())
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Report {
    version: u8,
    organization_run_workspaces: usize,
    organization_native_workspace_references: usize,
    team_skill_selections: usize,
    wiki_project_roots: usize,
    provider_recovery_relocated: bool,
    invalidated: Vec<&'static str>,
}

/// The Electron offline coordinator owns copying, process exclusion and publishing the new layout.
pub(crate) fn run(manifest: &Path) -> Result<(), String> {
    let mut bytes = Vec::new();
    fs::File::open(manifest).map_err(|_| "storage relocation manifest is unavailable")?
        .take(MANIFEST_LIMIT + 1).read_to_end(&mut bytes)
        .map_err(|_| "storage relocation manifest could not be read")?;
    if bytes.len() as u64 > MANIFEST_LIMIT {
        return Err("storage relocation manifest is too large".into());
    }
    let mut manifest: Manifest = serde_json::from_slice(&bytes)
        .map_err(|_| "storage relocation manifest is invalid")?;
    if manifest.version != 1 {
        return Err("storage relocation manifest version is unsupported".into());
    }
    manifest.source.verify()?;
    manifest.target.verify()?;
    let source = manifest.source;
    let target = manifest.target;
    if target.paths().iter().any(|target| source.paths().iter().any(|source| {
        target.starts_with(source) || source.starts_with(target)
    })) {
        return Err("storage relocation requires a target separate from every source directory".into());
    }
    let provider_recovery_relocated = provider_module::ProviderRecoveryStore::new(&target.product_state)
        .relocate_storage(&source.product_state).map_err(|error| format!("storage relocation: {error}"))?;
    // Ordinary directory references follow their native owner. productState may alias old
    // OpenClaw, but only the exact product files handled by their owners move to that root.
    let mut directories: Vec<(&Path, &Path)> = vec![
        (&source.desktop, &target.desktop), (&source.host, &target.host),
        (&source.open_claw, &target.open_claw), (&source.matcha_agent, &target.matcha_agent),
        (&source.runtime_local, &target.runtime_local), (&source.tools, &target.tools),
        (&source.cache, &target.cache), (&source.logs, &target.logs), (&source.temp, &target.temp),
    ];
    directories.sort_by_key(|(source, _)| std::cmp::Reverse(source.components().count()));
    let organization_receipts = organization::OrganizationStore::relocation_receipts(&target.host)
        .map_err(|error| format!("storage relocation: {error}"))?;
    let (organization_run_workspaces, organization_native_workspace_references) =
        organization::OrganizationStore::relocate_storage(&source.host, &target.host, &directories)
            .map_err(|error| format!("storage relocation: {error}"))?;
    let relocated_receipts = organization::OrganizationStore::relocation_receipts(&target.host)
        .map_err(|error| format!("storage relocation: {error}"))?;
    let openclaw_endpoint = runtime_directory::RuntimeDriverIdentity::open_claw().runtime_endpoint_reference();
    let organization_receipts = organization_receipts.into_iter()
        .filter(|receipt| receipt.endpoint().as_str() == openclaw_endpoint).collect::<Vec<_>>();
    let relocated_receipts = relocated_receipts.into_iter()
        .filter(|receipt| receipt.endpoint().as_str() == openclaw_endpoint).collect::<Vec<_>>();
    openclaw::team::relocate_storage(&target.open_claw, &directories, &organization_receipts, &relocated_receipts)
        .map_err(|_| "storage relocation: OpenClaw Team recovery could not be relocated")?;
    let team_skill_selections = organization::package::TeamSkillSelectionResolver::relocate_storage(
        target.product_state.join("team-skill-selections.v1.json"), &directories,
    ).map_err(|_| "storage relocation: TeamSkill selection registry could not be relocated")?;
    let wiki_project_roots = wiki::relocate_storage(&target.host, &directories)
        .map_err(|_| "storage relocation: Wiki project registry could not be relocated")?;
    let mut invalidated = Vec::new();
    for (root, relative, report) in [
        (&target.host, "app-plugin-agent.json", "host/app-plugin-agent.json"),
        (&target.host, "iab-agent.json", "host/iab-agent.json"),
        (&target.host, "mcp-private/mcp.json", "host/mcp-private/mcp.json"),
        (&target.matcha_agent, "matcha-mcp.json", "matchaAgent/matcha-mcp.json"),
        (&target.open_claw, "plugins/browser-relay/iab.json", "openClaw/plugins/browser-relay/iab.json"),
        (&target.host, "search/prepared.sha256", "host/search/prepared.sha256"),
    ] {
        if remove_projection(&root.join(relative))? {
            invalidated.push(report);
        }
    }
    let environment = target.host.join("search/venv");
    match fs::symlink_metadata(&environment) {
        Ok(_) => {
            CanonicalStateDir::open_existing(&environment)
                .map_err(|_| "storage relocation: SearXNG environment is redirected or unavailable")?;
            // std removes symlinks inside the venv without following them into the managed Python.
            fs::remove_dir_all(&environment).map_err(|_| "storage relocation: SearXNG environment invalidation failed")?;
            invalidated.push("host/search/venv");
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(_) => return Err("storage relocation: SearXNG environment is unavailable".into()),
    }
    let report = Report {
        version: 1, organization_run_workspaces, organization_native_workspace_references,
        team_skill_selections, wiki_project_roots, provider_recovery_relocated, invalidated,
    };
    println!("{}", serde_json::to_string(&report).map_err(|_| "storage relocation report could not be encoded")?);
    Ok(())
}

fn remove_projection(path: &Path) -> Result<bool, String> {
    match fs::symlink_metadata(path) {
        Ok(_) => {}
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(_) => return Err("storage relocation: projection is unavailable".into()),
    }
    let directory = CanonicalStateDir::open_existing(path.parent().ok_or("invalid projection path")?)
        .map_err(|_| "storage relocation: projection directory is redirected or unavailable")?;
    let name = path.file_name().and_then(|name| name.to_str()).ok_or("invalid projection name")?;
    let file = directory.open_regular_file_readonly(name)
        .map_err(|_| "storage relocation: projection is not a regular file")?
        .ok_or("storage relocation: projection disappeared")?;
    drop(file);
    fs::remove_file(path).map_err(|_| "storage relocation: projection could not be invalidated")?;
    Ok(true)
}

use std::path::{Component, Path, PathBuf};

use platform::state_dir::CanonicalStateDir;

use crate::{WikiFailure, WikiProjectRegistry};

/// Changes only registered roots inside the copied application layout. Project identity stays stable.
pub fn relocate_storage(
    target_host: &Path,
    directories: &[(&Path, &Path)],
) -> Result<usize, WikiFailure> {
    let root = target_host.join("wiki");
    if !root.try_exists().map_err(|error| WikiFailure::io(root.to_string_lossy(), error))? {
        return Ok(0);
    }
    let root = CanonicalStateDir::open_existing(root)
        .map_err(|_| WikiFailure::state("Wiki relocation directory is unavailable"))?;
    let Some(file) = root.open_regular_file_readonly("project-registry.json")
        .map_err(|_| WikiFailure::state("Wiki project registry is unavailable"))?
    else {
        return Ok(0);
    };
    // Validate through the owner schema, but retain unrecognized fields instead of dropping facts.
    let mut document: serde_json::Value = serde_json::from_reader(file)
        .map_err(|_| WikiFailure::state("Wiki project registry is invalid"))?;
    let registry: WikiProjectRegistry = serde_json::from_value(document.clone())
        .map_err(|_| WikiFailure::state("Wiki project registry is invalid"))?;
    let projects = document.get_mut("projects").and_then(serde_json::Value::as_array_mut)
        .ok_or_else(|| WikiFailure::state("Wiki project registry is invalid"))?;
    let mut count = 0;
    for (record, project) in registry.projects().iter().zip(projects) {
        let path = Path::new(record.root_path());
        if !path.is_absolute() || path.components().any(|part| matches!(part, Component::ParentDir | Component::CurDir)) {
            return Err(WikiFailure::state("Wiki registered root is invalid"));
        }
        let Some(relocated) = directories.iter().find_map(|(source, target)| {
            relative_root(path, source).map(|suffix| target.join(suffix))
        }) else {
            continue;
        };
        CanonicalStateDir::open_existing(&relocated)
            .map_err(|_| WikiFailure::state("Copied Wiki project is unavailable"))?;
        super::source_lifecycle::validate_source_tasks(&relocated, record.project_id())?;
        project["rootPath"] = serde_json::Value::String(relocated.to_str()
            .ok_or_else(|| WikiFailure::state("Wiki relocated root is invalid"))?.to_owned());
        count += 1;
    }
    if count != 0 {
        super::actor::write_json(root.as_path().join("project-registry.json"), &document)?;
    }
    Ok(count)
}

fn relative_root(path: &Path, root: &Path) -> Option<PathBuf> {
    #[cfg(not(windows))]
    {
        path.strip_prefix(root).ok().map(Path::to_owned)
    }
    #[cfg(windows)]
    {
        use std::path::Prefix;

        let mut parts = path.components();
        for expected in root.components() {
            let equal = match (parts.next()?, expected) {
                (Component::Prefix(actual), Component::Prefix(expected)) => match (actual.kind(), expected.kind()) {
                    (Prefix::Disk(actual) | Prefix::VerbatimDisk(actual), Prefix::Disk(expected) | Prefix::VerbatimDisk(expected)) => {
                        actual.eq_ignore_ascii_case(&expected)
                    }
                    (Prefix::UNC(server, share) | Prefix::VerbatimUNC(server, share), Prefix::UNC(expected_server, expected_share) | Prefix::VerbatimUNC(expected_server, expected_share)) => {
                        server.to_str()?.eq_ignore_ascii_case(expected_server.to_str()?)
                            && share.to_str()?.eq_ignore_ascii_case(expected_share.to_str()?)
                    }
                    _ => false,
                },
                (Component::RootDir, Component::RootDir) => true,
                (Component::Normal(actual), Component::Normal(expected)) => {
                    actual.to_str()?.eq_ignore_ascii_case(expected.to_str()?)
                }
                _ => false,
            };
            if !equal { return None; }
        }
        Some(parts.collect())
    }
}

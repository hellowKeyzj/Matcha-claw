use std::path::{Component, Path};

use organization::MaterializationReceipt;
use platform::state_dir::CanonicalStateDir;

/// Rebinds native recovery evidence only in the offline copy; all receipt fences remain intact.
pub fn relocate_storage(
    target: &Path,
    directories: &[(&Path, &Path)],
    receipts: &[MaterializationReceipt],
    expected_receipts: &[MaterializationReceipt],
) -> Result<(), ()> {
    let target = CanonicalStateDir::open_existing(target).map_err(|_| ())?;
    super::config::ConfigUndo::relocate_storage(&target, receipts, expected_receipts, &mut |value| {
        if value.contains('\0') || value.contains("${") { return Err(()); }
        let path = Path::new(value.trim());
        if !path.is_absolute() {
            if value.trim().starts_with('~') { return Err(()); }
            return Ok(None);
        }
        let replacement = directories.iter().find_map(|(source, target)| {
            relocation_suffix(path, source).map(|relative| target.join(relative))
        });
        let Some(replacement) = replacement else { return Ok(None); };
        if path.components().any(|part| matches!(part, Component::ParentDir | Component::CurDir)) {
            return Err(());
        }
        let existing = replacement.ancestors().find(|path| std::fs::symlink_metadata(path).is_ok()).ok_or(())?;
        CanonicalStateDir::open_existing(existing).map_err(|_| ())?;
        Ok(Some(replacement.to_str().ok_or(())?.to_owned()))
    })
}

fn relocation_suffix(path: &Path, root: &Path) -> Option<std::path::PathBuf> {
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

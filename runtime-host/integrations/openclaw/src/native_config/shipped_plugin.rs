use std::{
    collections::BTreeSet,
    fs,
    path::{Component, Path, PathBuf},
};

use super::{
    MANAGED_CHANNEL_IDS, MANAGED_MARKER, MANIFEST, MAX_ENTRY_BYTES, MAX_METADATA_BYTES, PACKAGE,
    canonical_manifest, discover_managed_bundles, is_reparse_point, peer_link,
    plugin_runtime_entries, read_managed_marker, read_metadata_file, replace_plugin_id,
};

pub(in crate::native_config::plugins) fn matches_shipped_plugin(
    source_root: &Path,
    target: &Path,
    id: &str,
    openclaw_root: &Path,
) -> bool {
    if !plain_dir(source_root) || !plain_dir(target) || !plain_file(&target.join(MANAGED_MARKER)) {
        return false;
    }
    let Ok(Some(marker)) = read_managed_marker(target, id) else {
        return false;
    };
    let selected = BTreeSet::from([id.to_owned()]);
    let Ok(bundles) = discover_managed_bundles(source_root, Some(&selected)) else {
        return false;
    };
    let [bundle] = bundles.as_slice() else {
        return false;
    };
    if marker.version != bundle.version
        || marker.content_signature != bundle.content_signature
        || !super::MANAGED_SOURCES.iter().any(|(canonical, aliases)| {
            *canonical == id && aliases.contains(&bundle.source_id.as_str())
        })
    {
        return false;
    }
    let Ok(package) = read_metadata_file(&bundle.source.join(PACKAGE), MAX_METADATA_BYTES) else {
        return false;
    };
    let entries: Vec<PathBuf> = plugin_runtime_entries(&package)
        .into_iter()
        .map(|entry| {
            let path = Path::new(&entry);
            path.strip_prefix(".").unwrap_or(path).to_owned()
        })
        .collect();
    if !entries.iter().all(|p| {
        p.components()
            .all(|c| matches!(c, Component::CurDir | Component::Normal(_)))
            && plain_file(&bundle.source.join(p))
    }) {
        return false;
    }
    let peer_root = ((id == "searxng" || MANAGED_CHANNEL_IDS.contains(&id))
        && peer_link::declares_openclaw(&package))
    .then(|| openclaw_root.canonicalize().ok())
    .flatten();
    let image = InstalledImage {
        id,
        source_id: &bundle.source_id,
        entries: &entries,
        peer_root: peer_root.as_deref(),
    };
    image
        .matches_dir(Some(&bundle.source), target, Path::new(""))
        .unwrap_or(false)
}

struct InstalledImage<'a> {
    id: &'a str,
    source_id: &'a str,
    entries: &'a [PathBuf],
    peer_root: Option<&'a Path>,
}

impl InstalledImage<'_> {
    fn matches_dir(&self, source: Option<&Path>, target: &Path, relative: &Path) -> Option<bool> {
        let mut names = BTreeSet::new();
        if let Some(source) = source {
            for entry in fs::read_dir(source).ok()? {
                names.insert(entry.ok()?.file_name());
            }
        }
        for entry in fs::read_dir(target).ok()? {
            let entry = entry.ok()?;
            let name = entry.file_name();
            let present = names.remove(&name);
            let rel = relative.join(&name);
            let path = entry.path();
            let metadata = fs::symlink_metadata(&path).ok()?;
            let linked = metadata.file_type().is_symlink() || is_reparse_point(&metadata);
            if rel == Path::new(MANAGED_MARKER) {
                if present || linked || !metadata.is_file() {
                    return Some(false);
                }
                continue;
            }
            if rel == Path::new("node_modules/openclaw") && linked {
                if self.peer_root.is_none() || path.canonicalize().ok().as_deref() != self.peer_root
                {
                    return Some(false);
                }
                continue;
            }
            if linked {
                return Some(false);
            }
            if !present {
                // Peer repair can create node_modules solely to contain the verified host link.
                if self.peer_root.is_some()
                    && rel == Path::new("node_modules")
                    && metadata.is_dir()
                    && fs::symlink_metadata(path.join("openclaw")).is_ok()
                    && self.matches_dir(None, &path, &rel)?
                {
                    continue;
                }
                return Some(false);
            }
            let src = source?.join(&name);
            let original = fs::symlink_metadata(&src).ok()?;
            if original.file_type().is_symlink() || is_reparse_point(&original) {
                return Some(false);
            }
            let same = if original.is_dir() && metadata.is_dir() {
                self.matches_dir(Some(&src), &path, &rel)?
            } else if original.is_file() && metadata.is_file() {
                let expected = if self.source_id != self.id && rel == Path::new(MANIFEST) {
                    canonical_manifest(&src, self.id).ok()?
                } else if self.source_id != self.id && self.entries.contains(&rel) {
                    if original.len() > MAX_ENTRY_BYTES {
                        return Some(false);
                    }
                    replace_plugin_id(&fs::read_to_string(src).ok()?, self.source_id, self.id)
                        .into_bytes()
                } else {
                    if original.len() != metadata.len() {
                        return Some(false);
                    }
                    fs::read(src).ok()?
                };
                expected.len() as u64 == metadata.len() && expected == fs::read(path).ok()?
            } else {
                false
            };
            if !same {
                return Some(false);
            }
        }
        Some(names.is_empty())
    }
}

fn plain_dir(path: &Path) -> bool {
    fs::symlink_metadata(path)
        .is_ok_and(|m| m.is_dir() && !m.file_type().is_symlink() && !is_reparse_point(&m))
}

fn plain_file(path: &Path) -> bool {
    fs::symlink_metadata(path)
        .is_ok_and(|m| m.is_file() && !m.file_type().is_symlink() && !is_reparse_point(&m))
}

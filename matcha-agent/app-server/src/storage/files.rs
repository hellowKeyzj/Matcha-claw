use std::{
    fs::{self, File},
    io::ErrorKind,
    path::{Path, PathBuf},
};

use serde_json::Value;

use super::{
    failure,
    paths::{relative, same},
};
use crate::{
    persistence::{atomic_rewrite, atomic_write},
    rpc,
};

type Rewrite = Box<dyn FnOnce(&mut File) -> std::io::Result<()> + Send>;

pub(crate) struct Files {
    root: PathBuf,
    workspace_roots: Vec<PathBuf>,
    writes: Vec<(PathBuf, Vec<u8>)>,
    moves: Vec<(PathBuf, PathBuf)>,
    rewrites: Vec<(PathBuf, Rewrite)>,
    removals: Vec<PathBuf>,
}

impl Files {
    pub(crate) fn new(root: PathBuf) -> Self {
        Self {
            root,
            workspace_roots: Vec::new(),
            writes: Vec::new(),
            moves: Vec::new(),
            rewrites: Vec::new(),
            removals: Vec::new(),
        }
    }

    pub(crate) fn workspace(&mut self, path: &Path) -> rpc::Result<bool> {
        if !path.exists() || self.workspace_roots.iter().any(|root| same(root, path)) {
            return Ok(false);
        }
        crate::workspace::checked_directory(path)?;
        if relative(path, &self.root).is_none() {
            for name in [
                ".claude/settings.json",
                ".claude/settings.local.json",
                ".mcp.json",
            ] {
                let path = path.join(name);
                if path.exists() {
                    crate::workspace::checked_directory(
                        path.parent().ok_or_else(|| failure("target_parent"))?,
                    )?;
                    inspect_tree(&path)?;
                }
            }
        }
        self.workspace_roots.push(path.to_owned());
        Ok(true)
    }

    pub(crate) fn json(
        &mut self,
        path: &Path,
        update: impl FnOnce(&mut Value) -> rpc::Result<()>,
    ) -> rpc::Result<()> {
        if !path.exists() {
            return Ok(());
        }
        let bytes = read(path)?;
        let mut value: Value =
            serde_json::from_slice(&bytes).map_err(|_| failure("native_json_schema"))?;
        let original = value.clone();
        update(&mut value)?;
        if value != original {
            self.write(
                path,
                serde_json::to_vec_pretty(&value).map_err(|_| failure("native_json_encode"))?,
            )?;
        }
        Ok(())
    }

    pub(crate) fn write(&mut self, path: &Path, bytes: Vec<u8>) -> rpc::Result<()> {
        self.inside(path)?;
        if self.writes.iter().any(|(existing, _)| same(existing, path)) {
            return Err(failure("duplicate_file_update"));
        }
        self.writes.push((path.to_owned(), bytes));
        Ok(())
    }

    pub(crate) fn move_directory(&mut self, source: &Path, target: &Path) -> rpc::Result<()> {
        self.inside(source)?;
        self.inside(target)?;
        if same(source, target) {
            return Ok(());
        }
        if target.exists()
            || self
                .moves
                .iter()
                .any(|(_, existing)| same(existing, target))
        {
            return Err(failure("native_project_collision"));
        }
        self.moves.push((source.to_owned(), target.to_owned()));
        Ok(())
    }

    pub(crate) fn rewrite(
        &mut self,
        path: &Path,
        write: impl FnOnce(&mut File) -> std::io::Result<()> + Send + 'static,
    ) -> rpc::Result<()> {
        self.inside(path)?;
        self.rewrites.push((path.to_owned(), Box::new(write)));
        Ok(())
    }

    pub(crate) fn remove_descriptor(&mut self, path: PathBuf) -> rpc::Result<()> {
        self.inside(&path)?;
        self.removals.push(path);
        Ok(())
    }

    pub(crate) async fn apply(self) -> rpc::Result<()> {
        // All schemas and destinations are checked before the first write. An
        // interrupted filesystem/SQLite cutover is never a successful migration:
        // the caller must discard the copied target and copy the untouched source again.
        for (path, bytes) in self.writes {
            atomic_write(&path, &bytes).await?;
        }
        for (path, write) in self.rewrites {
            atomic_rewrite(&path, write).await?;
        }
        for (source, target) in self.moves {
            fs::rename(&source, &target).map_err(|_| failure("native_project_move"))?;
            sync_parent(&target)?;
        }
        for path in self.removals {
            fs::remove_file(&path).map_err(|_| failure("native_descriptor_remove"))?;
            sync_parent(&path)?;
        }
        Ok(())
    }

    fn inside(&self, path: &Path) -> rpc::Result<()> {
        if relative(path, &self.root).is_none_or(|suffix| suffix.as_os_str().is_empty())
            && !self.workspace_roots.iter().any(|root| {
                relative(path, root).is_some_and(|suffix| {
                    suffix == Path::new(".mcp.json")
                        || suffix == Path::new(".claude/settings.json")
                        || suffix == Path::new(".claude/settings.local.json")
                })
            })
        {
            return Err(failure("target_path_escape"));
        }
        Ok(())
    }
}

pub(crate) fn read(path: &Path) -> rpc::Result<Vec<u8>> {
    fs::read(path).map_err(|_| failure("file_read"))
}

pub(crate) fn entries(path: &Path) -> rpc::Result<Vec<PathBuf>> {
    match fs::read_dir(path) {
        Ok(entries) => entries
            .map(|entry| {
                entry
                    .map(|entry| entry.path())
                    .map_err(|_| failure("directory_read"))
            })
            .collect(),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(Vec::new()),
        Err(_) => Err(failure("directory_read")),
    }
}

pub(crate) fn inspect_tree(root: &Path) -> rpc::Result<()> {
    let mut pending = vec![root.to_owned()];
    while let Some(path) = pending.pop() {
        let metadata = fs::symlink_metadata(&path).map_err(|_| failure("file_metadata"))?;
        #[cfg(windows)]
        let linked = {
            use std::os::windows::fs::MetadataExt;
            metadata.file_attributes() & 0x400 != 0
        };
        #[cfg(not(windows))]
        let linked = metadata.file_type().is_symlink();
        if linked || (!metadata.is_dir() && !metadata.is_file()) {
            return Err(failure("linked_or_special_target"));
        }
        if metadata.is_dir() {
            pending.extend(entries(&path)?);
        } else {
            single_link(&path, &metadata)?;
        }
    }
    Ok(())
}

fn single_link(path: &Path, metadata: &fs::Metadata) -> rpc::Result<()> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        let _ = path;
        if metadata.nlink() != 1 {
            return Err(failure("hardlinked_target"));
        }
    }
    #[cfg(windows)]
    {
        use std::os::windows::io::AsRawHandle;
        use windows_sys::Win32::Storage::FileSystem::{
            BY_HANDLE_FILE_INFORMATION, GetFileInformationByHandle,
        };
        let _ = metadata;
        let file = File::open(path).map_err(|_| failure("file_identity"))?;
        let mut information = BY_HANDLE_FILE_INFORMATION::default();
        // SAFETY: file owns a live handle and information has the required layout.
        if unsafe { GetFileInformationByHandle(file.as_raw_handle(), &mut information) } == 0 {
            return Err(failure("file_identity"));
        }
        if information.nNumberOfLinks != 1 {
            return Err(failure("hardlinked_target"));
        }
    }
    Ok(())
}

fn sync_parent(path: &Path) -> rpc::Result<()> {
    #[cfg(unix)]
    File::open(path.parent().ok_or_else(|| failure("target_parent"))?)
        .and_then(|parent| parent.sync_all())
        .map_err(|_| failure("directory_sync"))?;
    #[cfg(windows)]
    let _ = path;
    Ok(())
}

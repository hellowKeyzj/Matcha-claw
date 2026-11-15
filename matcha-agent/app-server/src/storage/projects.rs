use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
};

use serde::Deserialize;

use super::{
    failure, files,
    paths::{Relocation, project_key, same},
};
use crate::rpc;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Bucket {
    source_cwd: PathBuf,
    target_cwd: PathBuf,
    source_key: String,
    target_key: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Manifest {
    version: u32,
    buckets: Vec<Bucket>,
}

pub(crate) struct Projects(BTreeMap<PathBuf, Bucket>);

impl Projects {
    pub(crate) fn read(manifest: &Path, relocation: &Relocation) -> rpc::Result<Self> {
        let mut sidecar = manifest.as_os_str().to_owned();
        sidecar.push(".matcha-projects.json");
        let path = PathBuf::from(sidecar);
        if !path.exists() {
            return Ok(Self(BTreeMap::new()));
        }
        let manifest: Manifest = serde_json::from_slice(&files::read(&path)?)
            .map_err(|_| failure("project_manifest_schema"))?;
        if manifest.version != 1 {
            return Err(failure("project_manifest_version"));
        }
        let mut buckets = BTreeMap::new();
        for bucket in manifest.buckets {
            super::paths::absolute(&bucket.source_cwd)?;
            super::paths::absolute(&bucket.target_cwd)?;
            if !same(&relocation.path(&bucket.source_cwd)?, &bucket.target_cwd) {
                return Err(failure("project_manifest_cwd"));
            }
            validate_key(&bucket.source_cwd, &bucket.source_key)?;
            validate_key(&bucket.target_cwd, &bucket.target_key)?;
            let key = crate::workspace::native_path(bucket.source_cwd.clone());
            if buckets.insert(key, bucket).is_some() {
                return Err(failure("project_manifest_duplicate"));
            }
        }
        Ok(Self(buckets))
    }

    pub(crate) fn target_key(&self, source: &str) -> rpc::Result<Option<&str>> {
        let mut target = None;
        for bucket in self.0.values().filter(|bucket| bucket.source_key == source) {
            if target.is_some_and(|previous| previous != bucket.target_key.as_str()) {
                return Err(failure("native_project_collision"));
            }
            target = Some(bucket.target_key.as_str());
        }
        Ok(target)
    }

    pub(crate) fn keys(
        &self,
        cwd: &Path,
        relocation: &Relocation,
    ) -> rpc::Result<(String, String)> {
        if let Some(bucket) = self.0.values().find(|bucket| same(&bucket.source_cwd, cwd)) {
            return Ok((bucket.source_key.clone(), bucket.target_key.clone()));
        }
        Ok((project_key(cwd)?, project_key(&relocation.path(cwd)?)?))
    }
}

fn validate_key(cwd: &Path, key: &str) -> rpc::Result<()> {
    if let Ok(expected) = project_key(cwd) {
        if expected == key {
            return Ok(());
        }
    } else {
        // Bun in the production coordinator owns the hash. Restrict the sidecar
        // to a single canonical bucket component, never a filesystem path.
        let cwd = crate::workspace::native_path(cwd.to_owned());
        let units: Vec<_> = super::paths::unicode(&cwd)?.encode_utf16().collect();
        let prefix: String = units
            .iter()
            .take(200)
            .map(|unit| {
                if *unit <= 127 && (*unit as u8).is_ascii_alphanumeric() {
                    char::from(*unit as u8)
                } else {
                    '-'
                }
            })
            .collect();
        if let Some(hash) = key.strip_prefix(&format!("{prefix}-"))
            && !hash.is_empty()
            && hash.len() <= 13
            && hash
                .bytes()
                .all(|byte| byte.is_ascii_digit() || byte.is_ascii_lowercase())
        {
            return Ok(());
        }
    }
    Err(failure("project_manifest_key"))
}

use std::path::{Component, Path, PathBuf};

use serde::Deserialize;
use serde_json::Value;

use super::failure;
use crate::{rpc, workspace::native_path};

#[derive(Clone, Deserialize)]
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
    fn roots(&self) -> [&Path; 10] {
        [
            &self.desktop,
            &self.host,
            &self.open_claw,
            &self.matcha_agent,
            &self.product_state,
            &self.runtime_local,
            &self.tools,
            &self.cache,
            &self.logs,
            &self.temp,
        ]
    }
}

#[derive(Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Relocation {
    version: u32,
    source: Layout,
    target: Layout,
}

impl Relocation {
    pub(crate) fn validate(&self) -> rpc::Result<()> {
        if self.version != 1 {
            return Err(failure("manifest_version"));
        }
        for root in self.source.roots().into_iter().chain(self.target.roots()) {
            absolute(root)?;
            if root.parent().is_none() {
                return Err(failure("manifest_root"));
            }
        }
        // A copied target must never overlap any source, including an unchanged
        // role nested beneath a moving role. No operation writes the old home.
        for target in self.target.roots() {
            for source in self.source.roots() {
                if relative(target, source).is_some() || relative(source, target).is_some() {
                    return Err(failure("source_target_overlap"));
                }
            }
        }
        Ok(())
    }

    pub(crate) fn source(&self) -> &Path {
        &self.source.matcha_agent
    }

    pub(crate) fn target(&self) -> &Path {
        &self.target.matcha_agent
    }

    pub(crate) fn temporary(&self) -> &Path {
        &self.target.temp
    }

    pub(crate) fn copied_target(&self, path: &Path) -> bool {
        self.target
            .roots()
            .into_iter()
            .any(|root| relative(path, root).is_some())
    }

    pub(crate) fn path(&self, path: &Path) -> rpc::Result<PathBuf> {
        if !path.is_absolute() {
            return Ok(path.to_owned());
        }
        absolute(path)?;
        let mut matched = 0;
        let mut mapped = None;
        for (index, (source, target)) in self
            .source
            .roots()
            .into_iter()
            .zip(self.target.roots())
            .enumerate()
        {
            // Legacy productState aliases OpenClaw only for Host-owned product
            // files. Native workspaces and generic references retain runtime ownership.
            if index == 4 && same(&self.source.product_state, &self.source.open_claw) {
                continue;
            }
            let Some(suffix) = relative(path, source) else {
                continue;
            };
            let depth = native_path(source.to_owned()).components().count();
            let next = native_path(target.to_owned()).join(suffix);
            if depth > matched {
                matched = depth;
                mapped = Some(next);
            } else if depth == matched {
                let previous = mapped.as_ref().expect("a matched root");
                if !same(previous, &next) {
                    return Err(failure("ambiguous_root_reference"));
                }
            }
        }
        Ok(mapped.unwrap_or_else(|| path.to_owned()))
    }

    pub(crate) fn string(&self, value: &mut Value) -> rpc::Result<()> {
        let text = value
            .as_str()
            .ok_or_else(|| failure("native_path_schema"))?;
        let mapped = self.path(Path::new(text))?;
        if mapped != Path::new(text) {
            *value = Value::String(unicode(&mapped)?.to_owned());
        }
        Ok(())
    }

    /// Opaque commands, extensions and reference formats are not rewritten.
    /// Reject old-root references there instead of silently reporting success.
    pub(crate) fn unhandled(&self, value: &Value) -> rpc::Result<()> {
        match value {
            Value::String(text) => {
                if self.references_source(text) {
                    return Err(failure("unsupported_native_reference"));
                }
            }
            Value::Array(items) => {
                for item in items {
                    self.unhandled(item)?;
                }
            }
            Value::Object(fields) => {
                for (key, value) in fields {
                    if self.references_source(key) {
                        return Err(failure("unsupported_native_reference"));
                    }
                    self.unhandled(value)?;
                }
            }
            _ => {}
        }
        Ok(())
    }

    pub(crate) fn managed_project_key(&self, key: &str) -> bool {
        self.source.roots().into_iter().any(|root| {
            let root = native_path(root.to_owned());
            let Some(root) = root.to_str() else {
                return true;
            };
            let prefix: String = root
                .encode_utf16()
                .take(200)
                .map(|unit| {
                    if unit <= 127 && (unit as u8).is_ascii_alphanumeric() {
                        char::from(unit as u8)
                    } else {
                        '-'
                    }
                })
                .collect();
            key.starts_with(&prefix)
        })
    }

    pub(crate) fn references_source(&self, text: &str) -> bool {
        let text = reference_text(text);
        self.source.roots().into_iter().any(|root| {
            let Some(root) = native_path(root.to_owned()).to_str().map(reference_text) else {
                return true;
            };
            text.match_indices(&root).any(|(index, _)| {
                text[index + root.len()..]
                    .chars()
                    .next()
                    .is_none_or(|next| matches!(next, '/' | '"' | '\'' | ')' | ']' | ' '))
            })
        })
    }
}

fn reference_text(text: &str) -> String {
    #[cfg(windows)]
    {
        text.replace('\\', "/").to_lowercase()
    }
    #[cfg(not(windows))]
    {
        text.to_owned()
    }
}

pub(crate) fn unicode(path: &Path) -> rpc::Result<&str> {
    path.to_str().ok_or_else(|| failure("path_encoding"))
}

pub(crate) fn absolute(path: &Path) -> rpc::Result<()> {
    if !path.is_absolute()
        || unicode(path)?.contains('\0')
        || path
            .components()
            .any(|part| matches!(part, Component::ParentDir | Component::CurDir))
    {
        return Err(failure("absolute_path_required"));
    }
    Ok(())
}

pub(crate) fn same(left: &Path, right: &Path) -> bool {
    relative(left, right).is_some_and(|suffix| suffix.as_os_str().is_empty())
}

pub(crate) fn relative(path: &Path, root: &Path) -> Option<PathBuf> {
    let path = native_path(path.to_owned());
    let root = native_path(root.to_owned());
    let mut parts = path.components();
    for expected in root.components() {
        let actual = parts.next()?;
        #[cfg(windows)]
        let equal = actual
            .as_os_str()
            .to_str()?
            .eq_ignore_ascii_case(expected.as_os_str().to_str()?);
        #[cfg(not(windows))]
        let equal = actual == expected;
        if !equal {
            return None;
        }
    }
    Some(parts.collect())
}

/// sanitizePath from the native sessionStoragePortable.ts. Long names use a
/// runtime-dependent Bun hash; without that owner they are unsupported, not guessed.
pub(crate) fn project_key(path: &Path) -> rpc::Result<String> {
    let ordinary = native_path(path.to_owned());
    let units: Vec<_> = unicode(&ordinary)?.encode_utf16().collect();
    if units.len() > 200 {
        return Err(failure("native_project_hash_unsupported"));
    }
    Ok(units
        .into_iter()
        .map(|unit| {
            if unit <= 127 && (unit as u8).is_ascii_alphanumeric() {
                char::from(unit as u8)
            } else {
                '-'
            }
        })
        .collect())
}

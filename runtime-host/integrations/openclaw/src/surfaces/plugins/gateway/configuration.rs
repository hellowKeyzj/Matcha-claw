use plugins_module::ConfigurationOutcome;
use serde_json::{Value, json};

use crate::{
    gateway::{
        client::{ControlDispatcher, GatewayClient},
        config_patch::merge_patch,
        delivery::MutationDelivery,
        operation::next_request_id,
        wire::{self, GatewayResponse, team},
    },
    native_config::{
        config_store::OpenClawConfigDocument, plugin_lifecycle::PluginDefaults,
        plugins::{PluginProjection, PreparedPluginToggle},
    },
};

pub(crate) enum SwitchRestart {
    None,
    HostRequired,
    NativePending { previous_boot: String },
}

pub(crate) async fn set_enabled(
    gateway: &GatewayClient,
    toggle: &PreparedPluginToggle,
    plugins: &PluginProjection,
    openclaw_root: &std::path::Path,
) -> Result<SwitchRestart, ConfigurationOutcome> {
    use ConfigurationOutcome::{Rejected, Unknown};

    let id = toggle.id.as_str();
    let enabled = toggle.enabled;
    let request = |token: Option<&str>| {
        let mut params = json!({ "pluginId": id, "enabled": enabled });
        if let Some(token) = token {
            params["acknowledgeCapabilities"] = json!({ "reviewToken": token });
        }
        wire::operations_request(
            next_request_id("plugins-set-enabled"), "plugins.setEnabled", params,
        ).map_err(|_| Rejected)
    };
    let _transaction = gateway.config_transaction().await;
    let delivery = gateway.rpc_mutation_once(request(None)?).await;
    let (delivery, consent_boot) = if enabled
        && let MutationDelivery::Response(GatewayResponse::Failure { error, .. }) = &delivery
        && let Some(token) = error.plugin_consent_token(id)
        && plugins.is_shipped_install(id, openclaw_root).await
    {
        let control = gateway.ready_control().await.ok_or(Rejected)?;
        let boot = control.boot_id().ok_or(Rejected)?;
        (control.mutate_once(request(Some(token))?).await, Some(boot.to_owned()))
    } else {
        (delivery, None)
    };
    match delivery {
        MutationDelivery::Response(GatewayResponse::Success {
            payload: Some(receipt),
            ..
        }) if receipt["ok"].as_bool() == Some(true)
            && receipt["plugin"]["id"].as_str() == Some(id)
            && receipt["plugin"]["installed"].as_bool() == Some(true)
            && receipt["plugin"]["enabled"].as_bool() == Some(enabled) =>
        {
            Ok(match (receipt["restartRequired"].as_bool().ok_or(Unknown)?, consent_boot) {
                (true, _) => SwitchRestart::HostRequired,
                (false, Some(previous_boot)) => SwitchRestart::NativePending { previous_boot },
                (false, None) => SwitchRestart::None,
            })
        }
        MutationDelivery::Response(GatewayResponse::Failure { error, .. }) => {
            // Native catalog projection can fail with INVALID_REQUEST *after* the write.
            match error.code() {
                "FORBIDDEN" | "NOT_PAIRED" => Err(Rejected),
                "INVALID_REQUEST"
                    if !error
                        .message()
                        .starts_with("updated plugin missing from refreshed registry:") =>
                {
                    Err(Rejected)
                }
                _ => Err(Unknown),
            }
        }
        MutationDelivery::NotWritten(_)
        | MutationDelivery::MayHaveReached(_)
        | MutationDelivery::Response(GatewayResponse::Success { .. }) => Err(Unknown),
    }
}

pub(crate) enum DefaultsApplication {
    Applied,
    RestartForPrompt,
    PromptUnconfirmed,
}

pub(crate) async fn apply_defaults(
    gateway: &GatewayClient,
    toggle: &PreparedPluginToggle,
    restart: &SwitchRestart,
) -> Result<DefaultsApplication, ()> {
    if let SwitchRestart::NativePending { previous_boot } = restart {
        return apply_after_restart(gateway, toggle, previous_boot).await.map(|()| DefaultsApplication::Applied);
    }
    let Some(defaults) = toggle.defaults else { return Ok(DefaultsApplication::Applied) };
    let _transaction = gateway.config_transaction().await;
    let config = PluginConfig::read(ConfigTarget::Current(gateway), &toggle.id, toggle.enabled).await?;
    let patch = config.default_patch(defaults)?;
    let hooks = &config.source["plugins"]["entries"][toggle.id.as_str()]["hooks"];
    let access = hooks["allowConversationAccess"].as_bool();
    // A hot enable alone doesn't register the task prompt hook on OpenClaw 2026.9.3.
    let needs_prompt_restart = matches!(defaults, PluginDefaults::TaskPromptAccess)
        && access != Some(false) && hooks["allowPromptInjection"].as_bool() != Some(false)
        && !(matches!(restart, SwitchRestart::HostRequired) && access == Some(true));
    let receipt = config.write_patch(patch).await?;
    if matches!(receipt, PatchReceipt::PersistedForRestart(_)) { return Err(()); }
    Ok(if !needs_prompt_restart {
        DefaultsApplication::Applied
    } else if toggle.was_enabled || matches!(restart, SwitchRestart::HostRequired)
        || matches!(receipt, PatchReceipt::RestartScheduled(_)) {
        DefaultsApplication::PromptUnconfirmed
    } else {
        DefaultsApplication::RestartForPrompt
    })
}

async fn apply_after_restart(
    gateway: &GatewayClient,
    toggle: &PreparedPluginToggle,
    previous_boot: &str,
) -> Result<(), ()> {
    let id = toggle.id.as_str();
    let control = gateway.wait_for_new_boot(previous_boot).await.map_err(|_| ())?;
    let patch = {
        let _transaction = gateway.config_transaction().await;
        let config = PluginConfig::read(ConfigTarget::Boot(&control), id, toggle.enabled).await?;
        let Some(defaults) = toggle.defaults else { return Ok(()) };
        if matches!(defaults, PluginDefaults::TaskPromptAccess) {
            let hooks = &config.source["plugins"]["entries"][id]["hooks"];
            if !hooks.is_null() && !patch_matches(config.runtime["plugins"]["entries"][id].get("hooks"), hooks) {
                return Err(());
            }
        }
        let patch = config.default_patch(defaults)?;
        match config.write_patch(patch).await? {
            PatchReceipt::Applied => return Ok(()),
            PatchReceipt::RestartScheduled(patch) | PatchReceipt::PersistedForRestart(patch) => patch,
        }
    };
    let next = gateway.wait_for_new_boot(control.boot_id().ok_or(())?).await.map_err(|_| ())?;
    let config = PluginConfig::read(ConfigTarget::Boot(&next), id, toggle.enabled).await?;
    [&config.source, &config.runtime].into_iter().all(|doc| patch_matches(Some(doc), &patch)).then_some(()).ok_or(())
}

fn intent_matches(config: &Value, id: &str, enabled: bool) -> bool {
    let plugins = &config["plugins"];
    if plugins["entries"][id]["enabled"].as_bool() != Some(enabled) {
        return false;
    }
    if !enabled {
        return true; // Native explicit false wins over an allowlist entry.
    }
    let contains_id = |ids: &[Value]| {
        ids.iter().any(|v| {
            v.as_str()
                .is_some_and(|s| s.trim().eq_ignore_ascii_case(id))
        })
    };
    let list = |key: &str| match plugins.get(key) {
        None => Some(&[][..]),
        Some(value) => value
            .as_array()
            .filter(|ids| ids.iter().all(Value::is_string))
            .map(Vec::as_slice),
    };
    plugins
        .get("enabled")
        .is_none_or(|v| v.as_bool() == Some(true))
        && list("deny").is_some_and(|ids| !contains_id(ids))
        && list("allow").is_some_and(|ids| ids.is_empty() || contains_id(ids))
}

pub(crate) async fn patch_config(
    gateway: &GatewayClient,
    id: &str,
    enabled: bool,
    edit: impl FnOnce(&mut OpenClawConfigDocument) -> Result<bool, ()>,
) -> Result<(), ()> {
    let _transaction = gateway.config_transaction().await;
    let config = PluginConfig::read(ConfigTarget::Current(gateway), id, enabled).await?;
    let patch = edit_patch(&config.authored, edit)?;
    match config.write_patch(patch).await? {
        PatchReceipt::Applied | PatchReceipt::RestartScheduled(_) => Ok(()),
        PatchReceipt::PersistedForRestart(_) => Err(()),
    }
}

fn edit_patch(
    before: &Value,
    edit: impl FnOnce(&mut OpenClawConfigDocument) -> Result<bool, ()>,
) -> Result<Value, ()> {
    let mut document = OpenClawConfigDocument::from_value(before.clone()).map_err(|_| ())?;
    if edit(&mut document)? {
        Ok(merge_patch(before, &document.into_value()))
    } else {
        Ok(json!({}))
    }
}

enum PatchReceipt {
    Applied,
    RestartScheduled(Value),
    PersistedForRestart(Value),
}

enum ConfigTarget<'a> {
    Current(&'a GatewayClient),
    Boot(&'a ControlDispatcher),
}

struct PluginConfig<'a> {
    target: ConfigTarget<'a>,
    id: &'a str,
    enabled: bool,
    authored: Value,
    source: Value,
    runtime: Value,
    hash: team::ConfigBaseHash,
}

impl<'a> PluginConfig<'a> {
    async fn read(target: ConfigTarget<'a>, id: &'a str, enabled: bool) -> Result<Self, ()> {
        let get = team::config_get_request(next_request_id("plugins-config-get")).map_err(|_| ())?;
        let mut response = match target {
            ConfigTarget::Current(gateway) => gateway.rpc_query(get).await,
            ConfigTarget::Boot(control) => control.query_once(get).await,
        }.map_err(|_| ())?;
        let GatewayResponse::Success { payload: Some(payload), .. } = &mut response else { return Err(()) };
        if payload["valid"] != true || payload["exists"] != true { return Err(()); }
        if matches!(target, ConfigTarget::Boot(_)) {
            let revision = payload["configRevisionHash"].as_str().filter(|revision| !revision.is_empty()).ok_or(())?;
            if payload["appliedConfigHash"].as_str() != Some(revision) { return Err(()); }
        }
        // parsed retains authored $include directives even when redaction withholds raw text.
        let authored = payload.as_object_mut().and_then(|p| p.remove("parsed"))
            .filter(Value::is_object).ok_or(())?;
        let (source, runtime, Some(hash)) = team::decode_config_get(response).map_err(|_| ())?
            .into_source_and_runtime_config_parts() else { return Err(()) };
        if !intent_matches(&source, id, enabled) || !intent_matches(&runtime, id, enabled) {
            return Err(());
        }
        Ok(Self { target, id, enabled, authored, source, runtime, hash })
    }

    fn default_patch(&self, defaults: PluginDefaults) -> Result<Value, ()> {
        let apply = |doc: &Value| edit_patch(doc, |doc| Ok(defaults.apply(doc)));
        let patch = apply(&self.source)?;
        if !patch.as_object().ok_or(())?.is_empty() && self.authored != self.source && apply(&self.authored)? != patch {
            return Err(());
        }
        Ok(patch)
    }

    async fn write_patch(self, patch: Value) -> Result<PatchReceipt, ()> {
        if patch.as_object().ok_or(())?.is_empty() { return Ok(PatchReceipt::Applied); }
        // The native merger writes against sourceConfig, not parsed. Do not overwrite inherited data.
        if !safe_source_patch(Some(&self.authored), Some(&self.source), &patch) { return Err(()); }
        let raw = team::ConfigDocument::new(patch.to_string()).map_err(|_| ())?;
        let request = team::config_patch_request(next_request_id("plugins-config-patch"), raw, Some(self.hash), vec![])
            .map_err(|_| ())?;
        let id = request.request_id().to_owned();
        let encoded = request.encode().map_err(|_| ())?;
        let delivery = match self.target {
            ConfigTarget::Current(gateway) => gateway.rpc_encoded_mutation(id, encoded).await,
            ConfigTarget::Boot(control) => control.mutate_encoded_once(id, encoded).await,
        };
        match delivery {
            MutationDelivery::Response(GatewayResponse::Success { payload: Some(receipt), .. }) => {
                let config = receipt.get("config").filter(|c| c.is_object()).ok_or(())?;
                if receipt["ok"] != true || !intent_matches(config, self.id, self.enabled) || !patch_matches(Some(config), &patch) {
                    return Err(());
                }
                Ok(if wire::channel::config_patch_requires_restart(receipt.as_object().ok_or(())?) {
                    PatchReceipt::RestartScheduled(patch)
                } else {
                    PatchReceipt::Applied
                })
            }
            MutationDelivery::Response(GatewayResponse::Failure { error, .. })
                if wire::channel::is_config_restart_required(&error) => Ok(PatchReceipt::PersistedForRestart(patch)),
            _ => Err(()),
        }
    }
}

fn safe_source_patch(authored: Option<&Value>, source: Option<&Value>, patch: &Value) -> bool {
    if authored.is_some_and(|value| value.get("$include").is_some()) {
        return false;
    }
    // Do not merge through a scalar or delete an object containing inherited children.
    if let Some(fields) = patch.as_object() {
        if [authored, source]
            .into_iter()
            .flatten()
            .any(|v| !v.is_object())
        {
            return false;
        }
        return fields.iter().all(|(key, value)| {
            key != "$include"
                && safe_source_patch(
                    authored.and_then(|a| a.get(key)),
                    source.and_then(|s| s.get(key)),
                    value,
                )
        });
    }
    authored == source
}

fn patch_matches(value: Option<&Value>, patch: &Value) -> bool {
    if let Some(fields) = patch.as_object() {
        value.is_some_and(|v| {
            v.is_object() && fields.iter().all(|(k, p)| patch_matches(v.get(k), p))
        })
    } else if patch.is_null() {
        value.is_none()
    } else {
        value == Some(patch)
    }
}

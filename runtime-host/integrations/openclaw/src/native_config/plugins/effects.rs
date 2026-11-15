use std::collections::BTreeMap;

use platform::state_dir::CanonicalStateDir;
use serde::{Deserialize, Serialize};

use super::{MANAGED_PLUGIN_IDS, PluginError, PluginProjection, plugin_enabled};
use crate::{
    gateway::client::GatewayClient,
    native_config::{
        config_store::{OpenClawConfigDocument, OpenClawConfigMutation, OpenClawConfigStore, OpenClawConfigStoreError},
        plugin_companion::{self, CompanionSkillIntent, ManifestSkillIntent, SkillEntryStates},
    },
    plugins::gateway::configuration::patch_config,
};

const EFFECT_RECEIPTS_FILE: &str = ".matcha-plugin-effects.json";
const MAX_EFFECT_RECEIPTS_BYTES: usize = 1024 * 1024;

#[derive(Clone, Eq, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct PendingPluginEffects {
    enabled: bool,
    companion_pending: bool,
    manifest_pending: bool,
    companion_entries: Option<SkillEntryStates>,
    manifest_entries: Option<SkillEntryStates>,
}

type PluginEffectReceipts = BTreeMap<String, PendingPluginEffects>;

fn read_effect_receipts(state_dir: &CanonicalStateDir) -> Result<PluginEffectReceipts, OpenClawConfigStoreError> {
    let Some(bytes) = state_dir.read_regular_file_bounded(EFFECT_RECEIPTS_FILE, MAX_EFFECT_RECEIPTS_BYTES)
        .map_err(|_| OpenClawConfigStoreError::ReadFailed)? else { return Ok(BTreeMap::new()) };
    let mut receipts: PluginEffectReceipts = serde_json::from_slice(&bytes)
        .map_err(|_| OpenClawConfigStoreError::InvalidDocument)?;
    receipts.remove("matchaclaw-media");
    if receipts.len() > MANAGED_PLUGIN_IDS.len() || receipts.keys().any(|id| !MANAGED_PLUGIN_IDS.contains(&id.as_str())) {
        return Err(OpenClawConfigStoreError::InvalidDocument);
    }
    Ok(receipts)
}

fn write_effect_receipts(state_dir: &CanonicalStateDir, receipts: &PluginEffectReceipts) -> Result<(), OpenClawConfigStoreError> {
    let bytes = serde_json::to_vec(receipts).map_err(|_| OpenClawConfigStoreError::DocumentTooLarge)?;
    state_dir.replace_regular_file_bounded(EFFECT_RECEIPTS_FILE, &bytes, MAX_EFFECT_RECEIPTS_BYTES)
        .map_err(|_| OpenClawConfigStoreError::ReplaceFailed)
}

#[derive(Clone, Copy)]
enum Phase { Companion, Manifest }

enum Intent {
    Companion(CompanionSkillIntent),
    Manifest(ManifestSkillIntent),
}

impl Intent {
    fn slugs(&self) -> &[String] {
        match self {
            Self::Companion(intent) => intent.slugs(),
            Self::Manifest(intent) => intent.slugs(),
        }
    }
}

impl PendingPluginEffects {
    fn entries(&mut self, phase: Phase) -> &mut Option<SkillEntryStates> {
        match phase {
            Phase::Companion => &mut self.companion_entries,
            Phase::Manifest => &mut self.manifest_entries,
        }
    }
}

impl PluginProjection {
    // The native writer serializes private receipt updates with package/startup writers.
    // This path never changes openclaw.json, and holds no lock across an RPC.
    fn with_receipt_lock<T>(
        &self,
        update: impl FnOnce(&OpenClawConfigDocument) -> Result<T, OpenClawConfigStoreError>,
    ) -> Result<T, PluginError> {
        let mut result = None;
        OpenClawConfigStore::new(self.state_dir.clone()).try_update_private_document(|document| {
            result = Some(update(document)?);
            Ok(OpenClawConfigMutation::unchanged())
        }).map_err(|_| PluginError::Config)?;
        result.ok_or(PluginError::Config)
    }

    pub(super) fn prepare_toggle_effects(&self, id: &str, enabled: bool, allow_effects: bool) -> Result<bool, PluginError> {
        self.with_receipt_lock(|document| {
            if allow_effects {
                self.record_effect_transition(id, enabled, plugin_enabled(document, id) != enabled)
            } else {
                // The target is no longer ours. Do not project an old receipt onto its replacement.
                let mut receipts = read_effect_receipts(&self.state_dir)?;
                if receipts.remove(id).is_some() {
                    write_effect_receipts(&self.state_dir, &receipts)?;
                }
                Ok(false)
            }
        })
    }

    fn effect_intent(&self, id: &str, enabled: bool, phase: Phase) -> Result<Option<Intent>, PluginError> {
        let intent = match phase {
            Phase::Companion => CompanionSkillIntent::resolve(id, enabled).ok().map(Intent::Companion),
            Phase::Manifest => self.manifest_skill_intent(id, enabled)?.map(Intent::Manifest),
        };
        Ok(intent.filter(|intent| !intent.slugs().is_empty()))
    }

    // Called under the native writer, before either kind of configuration commit.
    pub(super) fn record_effect_transition(
        &self, id: &str, enabled: bool, changed: bool,
    ) -> Result<bool, OpenClawConfigStoreError> {
        let mut receipts = read_effect_receipts(&self.state_dir)?;
        if receipts.get(id).is_some_and(|receipt| receipt.enabled == enabled) {
            return Ok(true);
        }
        if changed {
            let companion_pending = self.effect_intent(id, enabled, Phase::Companion)
                .map_err(|_| OpenClawConfigStoreError::InvalidDocument)?.is_some();
            // Malformed manifests remain a pending stage: a later request can retry after repair.
            let manifest_pending = !matches!(self.effect_intent(id, enabled, Phase::Manifest), Ok(None));
            if companion_pending || manifest_pending {
                if !MANAGED_PLUGIN_IDS.contains(&id) { return Err(OpenClawConfigStoreError::InvalidDocument) }
                receipts.insert(id.to_owned(), PendingPluginEffects {
                    enabled, companion_pending, manifest_pending, companion_entries: None, manifest_entries: None,
                });
                write_effect_receipts(&self.state_dir, &receipts)?;
                return Ok(true);
            }
        }
        if receipts.remove(id).is_some() {
            write_effect_receipts(&self.state_dir, &receipts)?;
        }
        Ok(false)
    }

    fn pending_for(&self, id: &str, enabled: bool) -> Result<Option<PendingPluginEffects>, PluginError> {
        Ok(read_effect_receipts(&self.state_dir).map_err(|_| PluginError::Config)?
            .remove(id).filter(|receipt| receipt.enabled == enabled))
    }

    // Capture once, before installing files or attempting the config write. A retry checks the
    // original before/after entry fingerprints, not a fresh snapshot of the user's later edit.
    fn apply_pending_phase(
        &self, document: &mut OpenClawConfigDocument, id: &str, receipt: &mut PendingPluginEffects,
        phase: Phase, intent: &Intent,
    ) -> Result<bool, OpenClawConfigStoreError> {
        let mut receipts = read_effect_receipts(&self.state_dir)?;
        if receipts.get(id) != Some(&*receipt) { return Err(OpenClawConfigStoreError::InvalidDocument) }
        let enabled = receipt.enabled;
        if receipt.entries(phase).is_none() {
            *receipt.entries(phase) = Some(plugin_companion::capture_skill_entries(document, intent.slugs(), enabled)?);
            receipts.insert(id.to_owned(), receipt.clone());
            write_effect_receipts(&self.state_dir, &receipts)?;
        }
        if let Intent::Companion(intent) = intent {
            plugin_companion::install_companion_skills(&self.state_dir, intent, &self.companion_skill_source_root)
                .map_err(|_| OpenClawConfigStoreError::ReplaceFailed)?;
        }
        plugin_companion::apply_pending_skill_entries(
            document, intent.slugs(), enabled, receipt.entries(phase).as_ref().ok_or(OpenClawConfigStoreError::InvalidDocument)?,
        )
    }

    fn ack_phase(&self, id: &str, receipt: &mut PendingPluginEffects, phase: Phase) -> Result<(), PluginError> {
        self.with_receipt_lock(|_| {
            let mut receipts = read_effect_receipts(&self.state_dir)?;
            if receipts.get(id) != Some(&*receipt) { return Err(OpenClawConfigStoreError::InvalidDocument) }
            match phase {
                Phase::Companion => receipt.companion_pending = false,
                Phase::Manifest => receipt.manifest_pending = false,
            }
            if receipt.companion_pending || receipt.manifest_pending {
                receipts.insert(id.to_owned(), receipt.clone());
            } else {
                receipts.remove(id);
            }
            write_effect_receipts(&self.state_dir, &receipts)
        })
    }

    fn phases(receipt: &PendingPluginEffects) -> impl Iterator<Item = Phase> + use<> {
        [(receipt.companion_pending, Phase::Companion), (receipt.manifest_pending, Phase::Manifest)]
            .into_iter().filter_map(|(pending, phase)| pending.then_some(phase))
    }

    pub(super) fn resume_local_effects(&self, id: &str, enabled: bool) -> Result<(), PluginError> {
        let Some(mut receipt) = self.pending_for(id, enabled)? else { return Ok(()) };
        let store = OpenClawConfigStore::new(self.state_dir.clone());
        for phase in Self::phases(&receipt) {
            if let Some(intent) = self.effect_intent(id, enabled, phase)? {
                store.try_update_private_document(|doc| {
                    Ok(if plugin_enabled(doc, id) == enabled && self.apply_pending_phase(doc, id, &mut receipt, phase, &intent)? {
                        OpenClawConfigMutation::changed()
                    } else { OpenClawConfigMutation::unchanged() })
                }).map_err(|_| PluginError::Config)?;
            }
            self.ack_phase(id, &mut receipt, phase)?;
        }
        Ok(())
    }

    pub(super) async fn finish_gateway_effects(&self, id: &str, enabled: bool, gateway: &GatewayClient) -> Result<(), PluginError> {
        let Some(mut receipt) = self.pending_for(id, enabled)? else { return Ok(()) };
        for phase in Self::phases(&receipt) {
            if let Some(intent) = self.effect_intent(id, enabled, phase)? {
                patch_config(gateway, id, enabled, |doc| {
                    self.with_receipt_lock(|_| self.apply_pending_phase(doc, id, &mut receipt, phase, &intent)).map_err(|_| ())
                }).await.map_err(|_| PluginError::Config)?;
            }
            self.ack_phase(id, &mut receipt, phase)?;
        }
        Ok(())
    }

    pub(super) fn apply_startup_effects(&self, enabled_ids: &[String]) -> Result<(), PluginError> {
        let receipts = read_effect_receipts(&self.state_dir).map_err(|_| PluginError::Config)?;
        for id in enabled_ids {
            if receipts.get(id).is_some_and(|receipt| receipt.enabled) {
                self.resume_local_effects(id, true)?;
            } else {
                self.apply_companion(id, true)?;
                self.apply_manifest_skills(id, true)?;
            }
        }
        Ok(())
    }
}

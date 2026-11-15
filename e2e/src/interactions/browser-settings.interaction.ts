import { Interaction, notes } from '@serenity-js/core';
import { SettingsDesired } from '../abilities/settings-desired.ability.js';

type BrowserMode = 'iab' | 'native' | 'relay' | 'off';
export const RememberBrowserSettings = () => Interaction.where('#actor remembers all six canonical settings before changing only browser mode', async actor => {
  await notes().set('browserSettingsBaseline', await actor.abilityTo(SettingsDesired).remember('browser-mode')).performAs(actor);
});
export const ArmBrowserModeSave = (mode: BrowserMode) => Interaction.where(`#actor arms one ${mode} browser-mode save without retrying unknown outcomes`, async actor => {
  const baseline = await actor.answer(notes<{ browserSettingsBaseline: {
    browserMode: BrowserMode; launchAtStartup: boolean; gatewayAutoStart: boolean;
    proxyEnabled: boolean; proxyServer: string; proxyBypassRules: string;
  } }>().get('browserSettingsBaseline'));
  await actor.abilityTo(SettingsDesired).beginSave({ ...baseline, browserMode: mode });
});
export const ConfirmBrowserModeSave = () => Interaction.where('#actor confirms the unique settings call and exact six-field readback without resubmitting', async actor => {
  await actor.abilityTo(SettingsDesired).confirmSave();
});
export const ReadBrowserSettings = () => Interaction.where('#actor verifies the current browser mode and all unrelated canonical settings', async actor => {
  await notes().set('browserSettingsMatch', await actor.abilityTo(SettingsDesired).observeCurrent()).performAs(actor);
});
export const PlanBrowserSettingsCleanup = () => Interaction.where('#actor permits browser-mode restoration only after a confirmed owned change', async actor => {
  await notes().set('browserSettingsCleanup', await actor.abilityTo(SettingsDesired).cleanupAction()).performAs(actor);
});

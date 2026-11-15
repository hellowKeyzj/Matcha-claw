import { Interaction, notes } from '@serenity-js/core';
import { UpdatePreferences } from '../abilities/update-preferences.ability.js';

export const RememberUpdatePreferences = () => Interaction.where('#actor records the persisted auto-check preference and actual app version without checking for updates', async actor => {
  await notes().set('updatePreferencesBaseline', await actor.abilityTo(UpdatePreferences).remember()).performAs(actor);
});
export const ObserveUpdatePreference = (enabled: boolean) => Interaction.where(`#actor observes persisted auto-check=${enabled}, real app version and unchanged unrelated settings`, async actor => {
  await notes().set('updatePreferencesMatch', await actor.abilityTo(UpdatePreferences).observe(enabled)).performAs(actor);
});

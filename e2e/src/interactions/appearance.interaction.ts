import { Interaction, notes } from '@serenity-js/core';
import { Appearance } from '../abilities/appearance.ability.js';

type Theme = 'light' | 'dark' | 'system';
type Language = 'en' | 'zh' | 'ja' | 'ru';
export const RememberAppearance = () => Interaction.where('#actor saves their original theme, language and unrelated settings', async actor => {
  await notes().set('appearanceBaseline', await actor.abilityTo(Appearance).remember()).performAs(actor);
});
export const ObserveAppearance = (theme: Theme, language?: Language) => Interaction.where(`#actor observes persisted ${theme} theme and the expected language without changing other settings`, async actor => {
  const expectedLanguage = language ?? await actor.answer(notes<{ appearanceBaseline: { language: Language } }>().get('appearanceBaseline').language);
  await notes().set('appearanceMatches', await actor.abilityTo(Appearance).observe(theme, expectedLanguage)).performAs(actor);
});
export const ConfirmAppearanceRestored = () => Interaction.where('#actor verifies the original appearance and unrelated settings were restored', async actor => {
  const saved = await actor.answer(notes<{ appearanceBaseline: { theme: Theme; language: Language } }>().get('appearanceBaseline'));
  await notes().set('appearanceRestored', await actor.abilityTo(Appearance).observe(saved.theme, saved.language)).performAs(actor);
});

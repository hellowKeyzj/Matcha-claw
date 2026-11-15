import type { Answerable } from '@serenity-js/core';
import { Interaction, notes } from '@serenity-js/core';
import { UseChat } from '../abilities/use-chat.ability.js';

export const RememberQuickPhrases = () => Interaction.where('#actor records an empty phrase list, original composer and native catalogs', async actor => {
  await notes().set('quickPhrases', await actor.abilityTo(UseChat).rememberQuickPhrases()).performAs(actor);
});
export const RestoreQuickPhraseDraft = () => Interaction.where('#actor returns to the original empty Agent draft through its existing UI control after reload', actor =>
  actor.abilityTo(UseChat).restoreQuickPhraseDraft(),
);
export const ObserveQuickPhrases = (expected: Answerable<string[]>, restored = false) => Interaction.where('#actor verifies persisted phrase identities/order and unchanged native conversations', async actor => {
  await actor.abilityTo(UseChat).observeQuickPhrases(await actor.answer(expected), restored);
});

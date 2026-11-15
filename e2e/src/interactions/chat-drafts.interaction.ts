import type { Answerable } from '@serenity-js/core';
import { Interaction, notes } from '@serenity-js/core';
import { UseChat } from '../abilities/use-chat.ability.js';

export const RememberPeerDrafts = () => Interaction.where('#actor records the original empty Chat and native facts before editing peer drafts', async actor => {
  const drafts = await actor.abilityTo(UseChat).rememberPeerDrafts();
  await notes().set('chatPeerDrafts', drafts).performAs(actor);
});
export const ObservePeerDraft = (runtime: 'openclaw' | 'matcha-agent', expected: Answerable<string>, selectedTail = '') => Interaction.where(`#actor verifies the exact ${runtime} draft, real caret selection and unchanged native facts`, async actor =>
  actor.abilityTo(UseChat).observePeerDraft(runtime, await actor.answer(expected), selectedTail),
);
export const RestorePeerDraftUi = () => Interaction.where('#actor restores the original empty draft and verifies no native sessions or model changes', actor =>
  actor.abilityTo(UseChat).restorePeerDrafts(),
);

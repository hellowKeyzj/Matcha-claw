import { Interaction, notes } from '@serenity-js/core';
import { UseChat } from '../abilities/use-chat.ability.js';

export const RememberThinkingDrafts = () => Interaction.where('#actor records the original empty Chat and both native thinking profiles before selecting draft effort', async actor => {
  await actor.abilityTo(UseChat).rememberThinkingDrafts();
  await notes().set('thinkingDraftsSaved', true).performAs(actor);
});
export const ObserveThinkingDraft = (runtime: 'openclaw' | 'matcha-agent', selection: 'native' | 'first' | 'last', stage: string) => Interaction.where(`#actor verifies the ${runtime} ${selection} draft slider at ${stage} against native options without changing native facts`, actor =>
  actor.abilityTo(UseChat).observeThinkingDraft(runtime, selection, stage),
);
export const RestoreThinkingDraftUi = () => Interaction.where('#actor restores the original empty draft and verifies unchanged native thinking profiles, catalogs and routing', actor =>
  actor.abilityTo(UseChat).restoreThinkingDrafts(),
);

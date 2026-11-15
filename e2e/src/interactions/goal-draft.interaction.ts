import { Ensure, equals } from '@serenity-js/assertions';
import type { Answerable } from '@serenity-js/core';
import { Interaction, notes } from '@serenity-js/core';
import { UseChat } from '../abilities/use-chat.ability.js';
import { GoalDraftPage } from '../pages/goal-draft.page.js';

export const RememberGoalDraft = () => Interaction.where('#actor records the original empty draft and native facts before changing Goal draft mode', async actor => {
  const text = await actor.abilityTo(UseChat).rememberGoalDraft();
  await notes().set('goalDraftText', text).performAs(actor);
});
export const ObserveGoalDraft = (expected: Answerable<string>, mode: boolean) => Interaction.where('#actor verifies Goal draft mode, text and unchanged native catalogs and routing without sending', async actor => {
  await Ensure.that(GoalDraftPage.modes.count(), equals(mode ? 1 : 0)).performAs(actor);
  await actor.abilityTo(UseChat).observeGoalDraft(await actor.answer(expected), mode);
});
export const RestoreGoalDraftUi = () => Interaction.where('#actor restores the original empty draft after cancelling only its own Goal mode and text', actor =>
  actor.abilityTo(UseChat).restoreGoalDraft(),
);

import { Interaction, notes } from '@serenity-js/core';
import { SessionLifecycle } from '../abilities/session-lifecycle.ability.js';

export const PrepareSessionThinking = () => Interaction.where('#actor reads the untouched owned native thinking profile and derives two distinct keyboard targets', async actor => {
  const targets = await actor.abilityTo(SessionLifecycle).prepareThinking();
  await notes().set('sessionThinkingTargets', targets).performAs(actor);
});
export const PrepareSessionThinkingSelection = (selection: 'first' | 'second') => Interaction.where(`#actor reserves the single ${selection} UI thinking submission before its key event`, actor =>
  actor.abilityTo(SessionLifecycle).prepareThinkingSelection(selection));
export const ObserveSessionThinking = (selection: 'native' | 'first' | 'second', stage: string) => Interaction.where(`#actor verifies ${selection} native effort and unchanged empty history at ${stage}`, actor =>
  actor.abilityTo(SessionLifecycle).observeThinking(selection, stage));

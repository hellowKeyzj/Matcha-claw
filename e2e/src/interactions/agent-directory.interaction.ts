import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';

export const PrepareAgentDirectory = () => Interaction.where('#actor records both native directories and display configurations before read-only browsing', async actor => {
  await notes().set('agentDirectory', await actor.abilityTo(Subagents).prepareDirectory()).performAs(actor);
});
export const ObserveAgentDirectory = (runtime: 'openclaw' | 'matcha-agent', phase: string) => Interaction.where(`#actor verifies ${runtime} ${phase} identities, exact filtering and unchanged native facts`, async actor => {
  const ui = await actor.answer(notes<{ agentDirectoryObservation: Parameters<Subagents['observeDirectory']>[2] }>().get('agentDirectoryObservation'));
  await actor.abilityTo(Subagents).observeDirectory(runtime, phase, ui);
});
export const ConfirmAgentDirectoryUnchanged = () => Interaction.where('#actor independently verifies both native directories, display, sessions, routing and avatars after restoration', actor =>
  actor.abilityTo(Subagents).confirmDirectoryUnchanged(),
);

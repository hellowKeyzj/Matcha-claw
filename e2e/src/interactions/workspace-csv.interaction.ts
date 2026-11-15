import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type WorkspaceCsvObservation = Parameters<Subagents['observeWorkspaceCsv']>[1];

export const PrepareWorkspaceCsvFixture = () => Interaction.where('#actor creates only the UTF-8 fixture in the confirmed owned workspace', async actor => {
  const fixture = await actor.abilityTo(Subagents).prepareWorkspaceCsv();
  await notes().set('workspaceFile', fixture).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const VerifyWorkspaceCsvView = (phase: 'opened' | 'reopened') => Interaction.where(`#actor verifies the ${phase} CSV against the same Agent's real file and native projection`, async actor => {
  await actor.abilityTo(Subagents).observeWorkspaceCsv(phase, await actor.answer(notes<{ workspaceCsvObservation: WorkspaceCsvObservation }>().get('workspaceCsvObservation')));
});

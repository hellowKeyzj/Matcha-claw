import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceCodePage } from '../pages/workspace-code.page.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type CodeNotes = { workspaceCodeOpenedAt: number; workspaceCodePath: string | null };

export const PrepareWorkspaceCodeFixture = () => Interaction.where('#actor puts one inert JSON document in the exact owned workspace', async actor => {
  await notes().set('workspaceFile', await actor.abilityTo(Subagents).prepareWorkspaceCode()).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const ObserveWorkspaceCode = (phase: Parameters<Subagents['observeWorkspaceCode']>[0]) => Interaction.where(`#actor records the read-only code preview in ${phase}`, async actor => {
  const saved = notes<CodeNotes>();
  await actor.abilityTo(Subagents).observeWorkspaceCode(phase, WorkspaceCodePage.selector,
    await actor.answer(saved.get('workspaceCodeOpenedAt')), await actor.answer(saved.get('workspaceCodePath')));
});

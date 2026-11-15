import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type IdentityNotes = { workspaceIdentityActedAt: number; workspaceIdentityTreePath: string | null; workspaceIdentityFirstTab: string; workspaceIdentitySecondTab: string };

export const PrepareWorkspaceFileIdentity = () => Interaction.where('#actor puts two different files with the same name under the exact owned workspace', async actor => {
  const { first, second } = await actor.abilityTo(Subagents).prepareWorkspaceFileIdentity();
  await notes().set('workspaceFile', first).performAs(actor);
  await notes().set('workspaceOtherFile', second).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const ObserveWorkspaceFileIdentity = (phase: Parameters<Subagents['observeWorkspaceFileIdentity']>[0]) => Interaction.where(`#actor records both exact tabs after ${phase}`, async actor => {
  const saved = notes<IdentityNotes>();
  await actor.abilityTo(Subagents).observeWorkspaceFileIdentity(phase, {
    active: WorkspaceFilePage.textPreviewSelector, text: WorkspaceFilePage.textPreviewBody,
    directory: WorkspaceFilePage.workspaceDirectorySelector,
    first: await actor.answer(saved.get('workspaceIdentityFirstTab')), second: await actor.answer(saved.get('workspaceIdentitySecondTab')),
  }, await actor.answer(saved.get('workspaceIdentityActedAt')), await actor.answer(saved.get('workspaceIdentityTreePath')));
});

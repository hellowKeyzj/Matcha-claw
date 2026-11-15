import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type ImageNotes = { workspaceImageClickedAt: number; workspaceImagePath: string | null };

export const PrepareWorkspaceImageFixture = () => Interaction.where('#actor puts one PNG in the exact owned workspace', async actor => {
  await notes().set('workspaceFile', await actor.abilityTo(Subagents).prepareWorkspaceImage()).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const VerifyWorkspaceImageView = (phase: 'opened' | 'reopened') => Interaction.where(`#actor checks the ${phase} PNG preview against the original pixels and bytes`, async actor => {
  const saved = notes<ImageNotes>();
  await actor.abilityTo(Subagents).observeWorkspaceImage(phase, WorkspaceFilePage.visiblePanelSelector,
    await actor.answer(saved.get('workspaceImageClickedAt')), await actor.answer(saved.get('workspaceImagePath')));
});

import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type PreviewLimitNotes = { workspacePreviewLimitUi: Parameters<Subagents['observeWorkspacePreviewLimit']>[0] };

export const PrepareOversizedWorkspaceFile = () => Interaction.where('#actor creates one test-owned text file one byte above the preview limit', async actor => {
  await notes().set('workspaceFile', await actor.abilityTo(Subagents).prepareWorkspacePreviewLimit()).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const AuditOversizedWorkspaceFile = () => Interaction.where('#actor compares the fallback view with the original file size and native stat', async actor => {
  await actor.abilityTo(Subagents).observeWorkspacePreviewLimit(await actor.answer(notes<PreviewLimitNotes>().get('workspacePreviewLimitUi')));
});

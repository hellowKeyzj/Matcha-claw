import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type VideoNotes = { workspaceVideoOpenedAt: number; workspaceVideoPath: string | null };

export const PrepareWorkspaceVideoFixture = () => Interaction.where('#actor puts one real WebM in the exact owned workspace', async actor => {
  await notes().set('workspaceFile', await actor.abilityTo(Subagents).prepareWorkspaceVideo()).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const PlayAndSeekWorkspaceVideo = () => Interaction.where('#actor plays, pauses, and uses the Chromium timeline to see the second scene', async actor => {
  const saved = notes<VideoNotes>();
  await actor.abilityTo(Subagents).playAndSeekWorkspaceVideo(WorkspaceFilePage.videoPlayerSelector,
    await actor.answer(saved.get('workspaceVideoOpenedAt')), await actor.answer(saved.get('workspaceVideoPath')));
});

export const VerifyWorkspaceVideoReleased = () => Interaction.where('#actor confirms the closed video preview released its original URL', actor =>
  actor.abilityTo(Subagents).confirmWorkspaceVideoReleased(WorkspaceFilePage.videoPlayerSelector));

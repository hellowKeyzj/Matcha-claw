import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type MarkdownNotes = { workspaceMarkdownOpenedAt: number; workspaceMarkdownPath: string | null };

export const PrepareWorkspaceMarkdownFixture = () => Interaction.where('#actor puts one Markdown guide in the exact owned workspace', async actor => {
  await notes().set('workspaceFile', await actor.abilityTo(Subagents).prepareWorkspaceMarkdown()).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const ObserveWorkspaceMarkdown = (phase: Parameters<Subagents['observeWorkspaceMarkdown']>[1]) => Interaction.where(`#actor records the ${phase} disclosure from the actual Markdown preview`, async actor => {
  const saved = notes<MarkdownNotes>();
  await actor.abilityTo(Subagents).observeWorkspaceMarkdown(WorkspaceFilePage.markdownPreviewSelector, phase,
    await actor.answer(saved.get('workspaceMarkdownOpenedAt')), await actor.answer(saved.get('workspaceMarkdownPath')));
});

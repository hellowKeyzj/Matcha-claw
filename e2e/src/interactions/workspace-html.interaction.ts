import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type HtmlNotes = { workspaceHtmlClickedAt: number; workspaceHtmlFileIdentity: string | null };

export const PrepareWorkspaceHtmlFixture = () => Interaction.where('#actor prepares an HTML file and one passive SVG in the exact owned workspace', async actor => {
  const fixture = await actor.abilityTo(Subagents).prepareWorkspaceHtml();
  await notes().set('workspaceFile', fixture).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const VerifyWorkspaceHtmlView = () => Interaction.where('#actor checks the visible HTML and both decoded images against the original native bytes', async actor => {
  const saved = notes<HtmlNotes>();
  await actor.abilityTo(Subagents).observeWorkspaceHtml(WorkspaceFilePage.htmlFrameSelector, await actor.answer(saved.get('workspaceHtmlClickedAt')), await actor.answer(saved.get('workspaceHtmlFileIdentity')));
});

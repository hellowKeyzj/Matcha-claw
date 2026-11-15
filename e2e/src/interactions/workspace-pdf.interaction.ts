import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type PdfNotes = { workspacePdfOpenedAt: number; workspacePdfPath: string | null; workspacePdfRendered: boolean };

export const PrepareWorkspacePdfFixture = () => Interaction.where('#actor puts one static PDF in the exact owned workspace', async actor => {
  await notes().set('workspaceFile', await actor.abilityTo(Subagents).prepareWorkspacePdf()).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const ObserveWorkspacePdf = () => Interaction.where('#actor records the PDF source and checks the painted document', async actor => {
  const saved = notes<PdfNotes>();
  const rendered = await actor.abilityTo(Subagents).observeWorkspacePdf(WorkspaceFilePage.pdfFrameSelector,
    await actor.answer(saved.get('workspacePdfOpenedAt')), await actor.answer(saved.get('workspacePdfPath')));
  await saved.set('workspacePdfRendered', rendered).performAs(actor);
});

export const VerifyWorkspacePdfReleased = () => Interaction.where('#actor confirms the closed PDF preview released its original URL', actor =>
  actor.abilityTo(Subagents).confirmWorkspacePdfReleased(WorkspaceFilePage.pdfFrameSelector));

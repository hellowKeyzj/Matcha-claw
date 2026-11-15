import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceSheetPage } from '../pages/workspace-sheet.page.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type SheetNotes = { workspaceSheetClickedAt: number; workspaceSheetPath: string | null; workspaceSheetHeaderFailures: string[] };

export const PrepareWorkspaceSheetFixture = () => Interaction.where('#actor places the two-sheet XLSX in the exact owned workspace', async actor => {
  await notes().set('workspaceFile', await actor.abilityTo(Subagents).prepareWorkspaceSheet()).performAs(actor);
  await notes<SheetNotes>().set('workspaceSheetHeaderFailures', []).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const VerifyWorkspaceSheetView = (phase: Parameters<Subagents['observeWorkspaceSheet']>[0]) => Interaction.where(`#actor records and verifies every workbook cell in ${phase}`, async actor => {
  const saved = notes<SheetNotes>();
  const failure = await actor.abilityTo(Subagents).observeWorkspaceSheet(phase, WorkspaceSheetPage.selector,
    await actor.answer(saved.get('workspaceSheetClickedAt')), await actor.answer(saved.get('workspaceSheetPath')));
  if (failure) {
    const failures = await actor.answer(saved.get('workspaceSheetHeaderFailures'));
    await saved.set('workspaceSheetHeaderFailures', [...failures, failure]).performAs(actor);
  }
});

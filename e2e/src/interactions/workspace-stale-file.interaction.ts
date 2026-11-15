import { Interaction, notes } from '@serenity-js/core';
import { Attribute, Text } from '@serenity-js/web';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';

type StaleFileNotes = { workspaceStaleFileClickedAt: number; workspaceStaleFilePath: string | null };

export const ObserveRenamedWorkspaceFile = (phase: 'rejected' | 'recovered') => Interaction.where(`#actor records the ${phase} file open and independently reads the exact native path`, async actor => {
  const saved = notes<StaleFileNotes>();
  const clickedAt = await actor.answer(saved.get('workspaceStaleFileClickedAt'));
  const treePath = await actor.answer(saved.get('workspaceStaleFilePath'));
  const ui: Parameters<Subagents['observeRenamedWorkspaceFile']>[0] = phase === 'rejected' ? {
    phase,
    title: await actor.answer(Text.of(WorkspaceFilePage.openErrorTitle)),
    description: await actor.answer(Text.of(WorkspaceFilePage.openErrorDescription)),
    tabs: await actor.answer(WorkspaceFilePage.tabs.count()),
    workspaceSelected: await actor.answer(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab)),
  } : { phase, textSelector: WorkspaceFilePage.textPreviewSelector };
  await actor.abilityTo(Subagents).observeRenamedWorkspaceFile(ui, clickedAt, treePath);
  if (ui.phase === 'rejected') await notes().set('workspaceStaleErrorTitle', ui.title).performAs(actor);
});

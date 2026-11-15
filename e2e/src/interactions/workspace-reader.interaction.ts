import { Interaction, notes } from '@serenity-js/core';
import { Click } from '@serenity-js/web';
import { ApplicationPlugin } from '../abilities/application-plugin.ability.js';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceReaderPage } from '../pages/workspace-reader.page.js';

type ReaderNotes = { workspaceReaderPath: string | null; workspaceReaderOpenedAt: number; workspaceReaderFileName: string; workspaceReaderText: string };
const saved = () => notes<ReaderNotes>();

export const PrepareWorkspaceReader = () => Interaction.where('#actor packs an exclusive reader with no application, backend or network access', async actor => {
  await notes().set('applicationPlugin', await actor.abilityTo(ApplicationPlugin).prepare('reader')).performAs(actor);
});

export const AttachWorkspaceReader = () => Interaction.where('#actor assigns the owned ZIP to the file chooser opened by the reader menu', actor =>
  actor.abilityTo(ApplicationPlugin).attach(() => Click.on(WorkspaceReaderPage.importMenu).performAs(actor)),
);

export const ReadWorkspaceReaderText = () => Interaction.where('#actor independently reads the original text from the exact native workspace file', async actor => {
  const text = await actor.abilityTo(Subagents).readWorkspaceReaderText(await actor.answer(saved().get('workspaceReaderPath')), await actor.answer(saved().get('workspaceReaderOpenedAt')));
  await saved().set('workspaceReaderText', text).performAs(actor);
});

export const ObserveWorkspaceReader = (phase: Parameters<ApplicationPlugin['observeWorkspaceReader']>[0]) => Interaction.where(`#actor verifies the ${phase} reader's displayed text`, async actor => {
  await actor.abilityTo(ApplicationPlugin).observeWorkspaceReader(phase, WorkspaceFilePage.visiblePanelSelector,
    await actor.answer(saved().get('workspaceReaderFileName')), await actor.answer(saved().get('workspaceReaderText')));
});

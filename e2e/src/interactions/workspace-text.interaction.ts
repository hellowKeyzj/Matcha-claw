import { Interaction, notes } from '@serenity-js/core';
import { Click } from '@serenity-js/web';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type TextNotes = { workspaceTextOpenedAt: number; workspaceTextPath: string | null; workspaceTextTab: string; workspaceTextNode: string };

export const PrepareWorkspaceTextFixture = (kind: Parameters<Subagents['prepareWorkspaceText']>[0] = 'text') => Interaction.where('#actor puts one UTF-8 text file in the exact owned workspace', async actor => {
  await notes().set('workspaceFile', await actor.abilityTo(Subagents).prepareWorkspaceText(kind)).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const ReadAndScrollWorkspaceText = () => Interaction.where('#actor scrolls through the literal text to the final line and checks the source bytes', async actor => {
  const saved = notes<TextNotes>();
  await actor.abilityTo(Subagents).readAndScrollWorkspaceText(WorkspaceFilePage.textPreviewSelector,
    await actor.answer(saved.get('workspaceTextOpenedAt')), await actor.answer(saved.get('workspaceTextPath')));
});

export const OpenWorkspaceTextInDefaultEditor = () => Interaction.where('#actor clicks the real system-open button and verifies the exact text in the default editor', async actor => {
  const saved = notes<TextNotes>();
  await actor.abilityTo(Subagents).openWorkspaceTextInSystem('file-open', await actor.answer(saved.get('workspaceTextPath')),
    await actor.answer(saved.get('workspaceTextOpenedAt')), WorkspaceFilePage.textPreviewSelector,
    () => Click.on(WorkspaceFilePage.previewOpenExternally).performAs(actor));
});

export const ReselectScrolledWorkspaceText = () => Interaction.where('#actor returns to Chat and clicks the same file in the tree while observing its original preview', async actor => {
  const saved = notes<TextNotes>();
  const node = await actor.answer(saved.get('workspaceTextNode'));
  await actor.abilityTo(Subagents).readAndScrollWorkspaceText(WorkspaceFilePage.textPreviewSelector,
    await actor.answer(saved.get('workspaceTextOpenedAt')), await actor.answer(saved.get('workspaceTextPath')), {
      tab: await actor.answer(saved.get('workspaceTextTab')),
      main: WorkspaceTabsPage.paneSelector('main'), side: WorkspaceTabsPage.paneSelector('side'),
      selectChat: () => Click.on(WorkspaceTabsPage.chatTab).performAs(actor),
      selectFile: () => Click.on(WorkspaceFilePage.nodeAtPath(node)).performAs(actor),
    });
});

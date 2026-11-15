import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';

type TabDragNotes = { workspaceDragPath: string | null; workspaceDragOpenedAt: number; workspaceDragTab: string };

export const DragOwnedWorkspaceTab = (kind: Parameters<Subagents['dragWorkspaceTextTab']>[0] = 'tab-drag') => Interaction.where('#actor drags the same scrolled file through the visible drop zones with the mouse', async actor => {
  const saved = notes<TabDragNotes>();
  await actor.abilityTo(Subagents).dragWorkspaceTextTab(kind, {
    tab: await actor.answer(saved.get('workspaceDragTab')),
    text: WorkspaceFilePage.textPreviewSelector,
    panes: {
      main: { header: WorkspaceTabsPage.paneSelector('main'), drop: WorkspaceTabsPage.dropTargetSelector('main') },
      side: { header: WorkspaceTabsPage.paneSelector('side'), drop: WorkspaceTabsPage.dropTargetSelector('side') },
    },
  }, await actor.answer(saved.get('workspaceDragOpenedAt')), await actor.answer(saved.get('workspaceDragPath')));
});

import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Press, isActive, isVisible } from '@serenity-js/web';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { DragOwnedWorkspaceTab } from '../interactions/workspace-tab-drag.interaction.js';
import { PrepareWorkspaceTextFixture } from '../interactions/workspace-text.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { ChatInputValue } from '../questions/chat.question.js';
import { WorkspaceFileTab, WorkspaceFileTreeNode, WorkspaceFileWasPrepared } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

const file = () => WorkspaceFilePage.nodeAtPath(WorkspaceFileTreeNode('workspaceFile'));
const sideTab = () => WorkspaceTabsPage.sideTab(WorkspaceFileTab());

const OpenWorkspaceFileForDrag = (kind: NonNullable<Parameters<typeof DragOwnedWorkspaceTab>[0]>) => Task.where('#actor opens one confirmed owned preview for a mouse drag',
  OpenOwnedWorkspace(`workspace-${kind}`, PrepareWorkspaceTextFixture(kind)), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(file(), isVisible()),
  notes().set('workspaceDragTab', WorkspaceFileTab()), notes().set('workspaceDragPath', Attribute.called('data-path').of(file())),
  notes().set('workspaceDragOpenedAt', WorkspaceActionTime()), Click.on(file()),
  Wait.until(Attribute.called('aria-selected').of(sideTab()), equals('true')),
  Ensure.that(WorkspaceFilePage.tabs.count(), equals(2)),
);

export const DragWorkspaceFileAcrossPanes = () => Task.where('#actor moves an existing preview across both panes without reopening it',
  OpenWorkspaceFileForDrag('tab-drag'), DragOwnedWorkspaceTab(), Ensure.that(sideTab(), isActive()),
  Ensure.that(WorkspaceTabsPage.mainTabs(WorkspaceFileTab()).count(), equals(0)),
  Ensure.that(WorkspaceTabsPage.sideTabs(WorkspaceFileTab()).count(), equals(1)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.chatTab), equals('true')),
  Ensure.that(ChatInputValue(), equals('')), CloseOwnedFilePreview(), AuditWorkspaceFileReads('tab-drag'),
);

export const DragWorkspaceFileOutOfFullscreen = () => Task.where('#actor drops the fullscreen workspace file into the main pane without reopening it',
  OpenWorkspaceFileForDrag('tab-fullscreen-drag'),
  Click.on(WorkspaceTabsPage.fullscreen), Wait.until(WorkspaceTabsPage.restore, isVisible()),
  DragOwnedWorkspaceTab('tab-fullscreen-drag'), Wait.until(WorkspaceTabsPage.fullscreen, isVisible()),
  Ensure.that(WorkspaceTabsPage.mainTab(WorkspaceFileTab()), isActive()),
  Ensure.that(WorkspaceTabsPage.mainTabs(WorkspaceFileTab()).count(), equals(1)),
  Ensure.that(WorkspaceTabsPage.sideTabs(WorkspaceFileTab()).count(), equals(0)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')),
  AuditWorkspaceFileReads('tab-fullscreen-drag'),
);

export const CancelWorkspaceFileDrag = () => Task.where('#actor releases outside the fullscreen drop target and keeps the original preview',
  OpenWorkspaceFileForDrag('tab-fullscreen-drag-cancel'),
  Click.on(WorkspaceTabsPage.fullscreen), Wait.until(WorkspaceTabsPage.restore, isVisible()),
  DragOwnedWorkspaceTab('tab-fullscreen-drag-cancel'), Ensure.that(WorkspaceTabsPage.restore, isVisible()),
  Ensure.that(WorkspaceTabsPage.sideTabs(WorkspaceFileTab()).count(), equals(1)),
  Ensure.that(WorkspaceTabsPage.mainTabs(WorkspaceFileTab()).count(), equals(0)),
  Ensure.that(Attribute.called('aria-selected').of(sideTab()), equals('true')),
  AuditWorkspaceFileReads('tab-fullscreen-drag-cancel'),
);

export const DragWorkspaceFileIntoClosedSide = () => Task.where('#actor starts dragging from the main pane with the side panel closed and releases into the revealed side pane',
  OpenWorkspaceFileForDrag('tab-closed-side-drag'),
  Click.on(sideTab()), Press.the('Alt', 'Shift', 'ArrowLeft'), Wait.until(WorkspaceTabsPage.mainTab(WorkspaceFileTab()), isActive()),
  Click.on(WorkspaceTabsPage.hide), Wait.until(WorkspaceTabsPage.open, isVisible()),
  DragOwnedWorkspaceTab('tab-closed-side-drag'), Ensure.that(WorkspaceTabsPage.hide, isVisible()),
  Ensure.that(WorkspaceTabsPage.mainTabs(WorkspaceFileTab()).count(), equals(0)),
  Ensure.that(WorkspaceTabsPage.sideTabs(WorkspaceFileTab()).count(), equals(1)), Ensure.that(sideTab(), isActive()),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.chatTab), equals('true')),
  Ensure.that(ChatInputValue(), equals('')), AuditWorkspaceFileReads('tab-closed-side-drag'),
);

export const RevealDragWorkspaceForCleanup = () => Task.where('#actor reveals the remaining owned directory only to close it during cleanup',
  Check.whether(WorkspaceFileWasPrepared(), equals(true)).andIfSo(
    Check.whether(WorkspaceFilePage.workspaceTabs.count(), equals(1)).andIfSo(
      Check.whether(WorkspaceTabsPage.open, isVisible()).andIfSo(Click.on(WorkspaceTabsPage.open)), Wait.until(WorkspaceTabsPage.hide, isVisible()),
    ),
  ),
);

export const RestoreDraggedWorkspaceFullscreen = () => Task.where('#actor leaves fullscreen only after the owned file was prepared',
  Check.whether(WorkspaceFileWasPrepared(), equals(true)).andIfSo(
    Check.whether(WorkspaceTabsPage.restore, isVisible()).andIfSo(
      Click.on(WorkspaceTabsPage.restore), Wait.until(WorkspaceTabsPage.fullscreen, isVisible()),
    ),
  ),
);

export const CloseDraggedMainPreview = () => Task.where('#actor closes only the original preview if it remains in the main pane',
  Check.whether(WorkspaceFileWasPrepared(), equals(true)).andIfSo(
    Check.whether(WorkspaceTabsPage.mainTabs(WorkspaceFileTab()).count(), equals(1)).andIfSo(
      Click.on(WorkspaceTabsPage.closeMainTab(WorkspaceFileTab())), Wait.until(WorkspaceTabsPage.mainTabs(WorkspaceFileTab()).count(), equals(0)),
    ),
  ),
);

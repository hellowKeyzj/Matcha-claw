import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Press, isActive, isEnabled, isVisible } from '@serenity-js/web';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { OpenWorkspaceTextInDefaultEditor, PrepareWorkspaceTextFixture, ReadAndScrollWorkspaceText, ReselectScrolledWorkspaceText } from '../interactions/workspace-text.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab, WorkspaceFileTreeNode } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

export const PreviewWorkspaceText = () => Task.where('#actor reads the exact plain text from the file tree and scrolls to its last line',
  OpenOwnedWorkspace('workspace-text', PrepareWorkspaceTextFixture()), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(1)),
  notes().set('workspaceTextPath', Attribute.called('data-path').of(WorkspaceFilePage.node(WorkspaceFileName()))),
  notes().set('workspaceTextOpenedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(WorkspaceFileName())),
  Wait.until(WorkspaceTabsPage.tabs(WorkspaceFileTab()).count(), equals(1)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  ReadAndScrollWorkspaceText(), CloseOwnedFilePreview(), AuditWorkspaceFileReads('text'),
);

const exactTextNode = () => WorkspaceFilePage.nodeAtPath(WorkspaceFileTreeNode('workspaceFile'));
const mainTextTab = () => WorkspaceTabsPage.mainTab(WorkspaceFileTab());

export const OpenWorkspaceTextExternally = () => Task.where('#actor opens the exact TXT in the system editor and returns to the original directory',
  OpenOwnedWorkspace('workspace-file-open', PrepareWorkspaceTextFixture('file-open')), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(exactTextNode(), isVisible()),
  notes().set('workspaceTextPath', Attribute.called('data-path').of(exactTextNode())),
  notes().set('workspaceTextOpenedAt', WorkspaceActionTime()), Click.on(exactTextNode()),
  Wait.until(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  Wait.until(WorkspaceFilePage.previewOpenExternally, isEnabled()), OpenWorkspaceTextInDefaultEditor(),
  Ensure.that(WorkspaceFilePage.tabs.count(), equals(2)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  CloseOwnedFilePreview(), Ensure.that(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')),
  AuditWorkspaceFileReads('file-open'),
);

export const ReselectWorkspaceText = () => Task.where('#actor reselects an already open main-pane text preview from its exact tree row',
  OpenOwnedWorkspace('workspace-text-reselect', PrepareWorkspaceTextFixture('text-reselect')), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(exactTextNode(), isVisible()),
  notes().set('workspaceTextNode', WorkspaceFileTreeNode('workspaceFile')), notes().set('workspaceTextTab', WorkspaceFileTab()),
  notes().set('workspaceTextPath', Attribute.called('data-path').of(exactTextNode())),
  notes().set('workspaceTextOpenedAt', WorkspaceActionTime()), Click.on(exactTextNode()),
  Wait.until(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  Click.on(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), Press.the('Alt', 'Shift', 'ArrowLeft'), Wait.until(mainTextTab(), isActive()),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')),
  ReselectScrolledWorkspaceText(), Ensure.that(WorkspaceFilePage.tabs.count(), equals(2)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')),
  CloseOwnedFilePreview('workspaceFile', 'main'),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.chatTab), equals('true')),
  AuditWorkspaceFileReads('text-reselect'),
);

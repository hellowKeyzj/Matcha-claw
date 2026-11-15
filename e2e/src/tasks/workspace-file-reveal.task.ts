import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, isEnabled, isVisible } from '@serenity-js/web';
import { RevealWorkspaceTextInExplorer } from '../interactions/workspace-file-reveal.interaction.js';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { PrepareWorkspaceTextFixture } from '../interactions/workspace-text.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileTab, WorkspaceFileTreeNode } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

const file = () => WorkspaceFilePage.nodeAtPath(WorkspaceFileTreeNode('workspaceFile'));
const preview = () => WorkspaceTabsPage.sideTab(WorkspaceFileTab());

export const RevealOwnedWorkspaceFile = () => Task.where('#actor reveals the owned TXT from its preview and returns to the original directory',
  OpenOwnedWorkspace('workspace-file-reveal', PrepareWorkspaceTextFixture('file-reveal')), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(file(), isVisible()),
  notes().set('workspaceRevealPath', Attribute.called('data-path').of(file())),
  notes().set('workspaceRevealOpenedAt', WorkspaceActionTime()), Click.on(file()),
  Wait.until(Attribute.called('aria-selected').of(preview()), equals('true')),
  Wait.until(WorkspaceFilePage.previewReveal, isEnabled()), RevealWorkspaceTextInExplorer(),
  Ensure.that(WorkspaceFilePage.tabs.count(), equals(2)), Ensure.that(Attribute.called('aria-selected').of(preview()), equals('true')),
  CloseOwnedFilePreview(), Ensure.that(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')),
  AuditWorkspaceFileReads('file-reveal'),
);

import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, isVisible } from '@serenity-js/web';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { PrepareWorkspaceHtmlFixture, VerifyWorkspaceHtmlView } from '../interactions/workspace-html.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

export const PreviewWorkspaceHtml = () => Task.where('#actor opens an actual workspace webpage and sees both references to its local image',
  OpenOwnedWorkspace('workspace-html', PrepareWorkspaceHtmlFixture()), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.node('docs'), isVisible()), Click.on(WorkspaceFilePage.node('docs')),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(1)),
  notes().set('workspaceHtmlFileIdentity', Attribute.called('data-path').of(WorkspaceFilePage.node(WorkspaceFileName()))),
  notes().set('workspaceHtmlClickedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(WorkspaceFileName())),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.htmlFrames.count(), equals(1)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')), VerifyWorkspaceHtmlView(),
  CloseOwnedFilePreview(), Wait.until(WorkspaceFilePage.htmlFrames.count(), equals(0)), AuditWorkspaceFileReads('html'),
);

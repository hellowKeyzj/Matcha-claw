import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Press, Text, isActive, isVisible } from '@serenity-js/web';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { ObserveWorkspaceMarkdown, PrepareWorkspaceMarkdownFixture } from '../interactions/workspace-markdown-disclosure.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

export const ReadWorkspaceMarkdownDisclosure = () => Task.where('#actor reads an owned Markdown guide, reveals its checklist and closes it with the keyboard',
  OpenOwnedWorkspace('workspace-markdown-disclosure', PrepareWorkspaceMarkdownFixture()), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(1)),
  notes().set('workspaceMarkdownPath', Attribute.called('data-path').of(WorkspaceFilePage.node(WorkspaceFileName()))),
  notes().set('workspaceMarkdownOpenedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(WorkspaceFileName())),
  Wait.until(WorkspaceTabsPage.tabs(WorkspaceFileTab()).count(), equals(1)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  Wait.upTo(Duration.ofSeconds(15)).until(WorkspaceFilePage.markdownSummary, isVisible()),
  Ensure.that(Text.of(WorkspaceFilePage.markdownHeading), equals('茶室收班指南')),
  Ensure.that(Text.of(WorkspaceFilePage.markdownSummary), equals('交接清单')), ObserveWorkspaceMarkdown('initial'),
  Click.on(WorkspaceFilePage.markdownSummary), Wait.until(WorkspaceFilePage.openMarkdownDisclosures.count(), equals(1)),
  Ensure.that(Text.ofAll(WorkspaceFilePage.markdownChecklist), equals(['值班人核对抹茶罐', '最后一位关闭茶室'])),
  ObserveWorkspaceMarkdown('expanded'),
  Press.the('Enter').in(WorkspaceFilePage.markdownSummary), Wait.until(WorkspaceFilePage.openMarkdownDisclosures.count(), equals(0)),
  Ensure.that(WorkspaceFilePage.markdownSummary, isActive()), ObserveWorkspaceMarkdown('collapsed'),
  CloseOwnedFilePreview(), AuditWorkspaceFileReads('markdown'),
);

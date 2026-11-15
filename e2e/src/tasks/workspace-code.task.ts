import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Enter, Press, Text, isVisible } from '@serenity-js/web';
import { ObserveWorkspaceCode, PrepareWorkspaceCodeFixture } from '../interactions/workspace-code.interaction.js';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { WorkspaceCodePage } from '../pages/workspace-code.page.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

const ShowCodeMatch = (phase: 'first' | 'next' | 'previous', position: '1 of 2' | '2 of 2') => Task.where(`#actor finds ${position} in the exact JSON document`,
  Wait.until(Text.of(WorkspaceCodePage.matches), equals(position)), ObserveWorkspaceCode(phase),
);

export const SearchWorkspaceCode = () => Task.where('#actor searches the owned JSON preview without editing its source or sending a message',
  OpenOwnedWorkspace('workspace-code', PrepareWorkspaceCodeFixture()), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(1)),
  notes().set('workspaceCodePath', Attribute.called('data-path').of(WorkspaceFilePage.node(WorkspaceFileName()))),
  notes().set('workspaceCodeOpenedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(WorkspaceFileName())),
  Wait.until(WorkspaceTabsPage.tabs(WorkspaceFileTab()).count(), equals(1)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceCodePage.firstLine, isVisible()),
  ObserveWorkspaceCode('opened'), Click.on(WorkspaceCodePage.firstLine), Press.the('ControlOrMeta', 'f'),
  Wait.until(WorkspaceCodePage.search, isVisible()),
  Ensure.that(Attribute.called('aria-disabled').of(WorkspaceCodePage.replace), equals('true')),
  Enter.theValue('MATCHA_MARK').into(WorkspaceCodePage.search), ShowCodeMatch('first', '1 of 2'),
  Click.on(WorkspaceCodePage.next), ShowCodeMatch('next', '2 of 2'),
  Click.on(WorkspaceCodePage.previous), ShowCodeMatch('previous', '1 of 2'),
  Enter.theValue('NO_SUCH_MATCHA_MARK').into(WorkspaceCodePage.search),
  Wait.until(Text.of(WorkspaceCodePage.matches), equals('No results')),
  Ensure.that(Attribute.called('aria-disabled').of(WorkspaceCodePage.previous), equals('true')),
  Ensure.that(Attribute.called('aria-disabled').of(WorkspaceCodePage.next), equals('true')), ObserveWorkspaceCode('empty'),
  Press.the('Escape').in(WorkspaceCodePage.search), Wait.until(WorkspaceCodePage.findWidgets.count(), equals(0)),
  Press.the('x'), ObserveWorkspaceCode('closed'), CloseOwnedFilePreview(), AuditWorkspaceFileReads('code'),
);

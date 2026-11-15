import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Text } from '@serenity-js/web';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { PrepareWorkspaceSheetFixture, VerifyWorkspaceSheetView } from '../interactions/workspace-sheet.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceSheetPage } from '../pages/workspace-sheet.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

const ShowWorkbookPage = (control: Parameters<typeof Click.on>[0], phase: Parameters<typeof VerifyWorkspaceSheetView>[0], position: string) => Task.where(`#actor uses the workbook controls to show ${phase}`,
  notes().set('workspaceSheetClickedAt', WorkspaceActionTime()), Click.on(control),
  Wait.until(Text.of(WorkspaceSheetPage.position), equals(position)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  VerifyWorkspaceSheetView(phase),
);

export const PreviewWorkspaceSheet = () => Task.where('#actor opens the owned workbook, pages through its rows and switches worksheets without mixing their content',
  OpenOwnedWorkspace('workspace-sheet', PrepareWorkspaceSheetFixture()), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(1)),
  notes().set('workspaceSheetPath', Attribute.called('data-path').of(WorkspaceFilePage.node(WorkspaceFileName()))),
  ShowWorkbookPage(WorkspaceFilePage.node(WorkspaceFileName()), 'opened', '1 / 2'),
  Ensure.that(WorkspaceTabsPage.tabs(WorkspaceFileTab()).count(), equals(1)),
  ShowWorkbookPage(WorkspaceSheetPage.next, 'next', '2 / 2'),
  ShowWorkbookPage(WorkspaceSheetPage.sheet('库存汇总'), 'summary', '1 / 1'),
  ShowWorkbookPage(WorkspaceSheetPage.sheet('库存明细'), 'returned', '1 / 2'),
  ShowWorkbookPage(WorkspaceSheetPage.next, 'next-again', '2 / 2'),
  ShowWorkbookPage(WorkspaceSheetPage.previous, 'previous', '1 / 2'),
  CloseOwnedFilePreview(), AuditWorkspaceFileReads('sheet'),
  Ensure.that(notes<{ workspaceSheetHeaderFailures: string[] }>().get('workspaceSheetHeaderFailures'), equals([])),
);

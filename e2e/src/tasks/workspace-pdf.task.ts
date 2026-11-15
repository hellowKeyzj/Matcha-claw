import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click } from '@serenity-js/web';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { ObserveWorkspacePdf, PrepareWorkspacePdfFixture, VerifyWorkspacePdfReleased } from '../interactions/workspace-pdf.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

export const PreviewWorkspacePdf = () => Task.where('#actor reads the rendered PDF in the owned workspace and releases it on close',
  OpenOwnedWorkspace('workspace-pdf', PrepareWorkspacePdfFixture()), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(1)),
  notes().set('workspacePdfPath', Attribute.called('data-path').of(WorkspaceFilePage.node(WorkspaceFileName()))),
  notes().set('workspacePdfOpenedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(WorkspaceFileName())),
  Wait.until(WorkspaceTabsPage.tabs(WorkspaceFileTab()).count(), equals(1)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  ObserveWorkspacePdf(), CloseOwnedFilePreview(), VerifyWorkspacePdfReleased(), AuditWorkspaceFileReads('pdf'),
  Ensure.that(notes<{ workspacePdfRendered: boolean }>().get('workspacePdfRendered'), equals(true)),
);

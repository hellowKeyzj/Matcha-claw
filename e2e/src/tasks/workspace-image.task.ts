import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click } from '@serenity-js/web';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { PrepareWorkspaceImageFixture, VerifyWorkspaceImageView } from '../interactions/workspace-image.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

const OpenWorkspaceImage = (phase: 'opened' | 'reopened') => Task.where('#actor opens the exact PNG from the visible workspace tree',
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(1)),
  notes().set('workspaceImagePath', Attribute.called('data-path').of(WorkspaceFilePage.node(WorkspaceFileName()))),
  notes().set('workspaceImageClickedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(WorkspaceFileName())),
  Wait.until(WorkspaceTabsPage.tabs(WorkspaceFileTab()).count(), equals(1)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  VerifyWorkspaceImageView(phase),
);

export const PreviewWorkspaceImage = () => Task.where('#actor previews the owned PNG and decodes the same original again after closing and reopening',
  OpenOwnedWorkspace('workspace-image', PrepareWorkspaceImageFixture()), ExpandOwnedWorkspaceFolder(),
  OpenWorkspaceImage('opened'), CloseOwnedFilePreview(),
  Wait.until(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')),
  OpenWorkspaceImage('reopened'), CloseOwnedFilePreview(), AuditWorkspaceFileReads('image'),
);

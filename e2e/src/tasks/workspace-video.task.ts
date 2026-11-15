import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click } from '@serenity-js/web';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { PlayAndSeekWorkspaceVideo, PrepareWorkspaceVideoFixture, VerifyWorkspaceVideoReleased } from '../interactions/workspace-video.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

export const PreviewWorkspaceVideo = () => Task.where('#actor opens the owned WebM, plays and pauses it, then seeks to its second scene and closes it',
  OpenOwnedWorkspace('workspace-video', PrepareWorkspaceVideoFixture()), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(1)),
  notes().set('workspaceVideoPath', Attribute.called('data-path').of(WorkspaceFilePage.node(WorkspaceFileName()))),
  notes().set('workspaceVideoOpenedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(WorkspaceFileName())),
  Wait.until(WorkspaceTabsPage.tabs(WorkspaceFileTab()).count(), equals(1)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  PlayAndSeekWorkspaceVideo(), CloseOwnedFilePreview(), VerifyWorkspaceVideoReleased(), AuditWorkspaceFileReads('video'),
);

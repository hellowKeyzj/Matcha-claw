import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Question, Task, Wait, notes } from '@serenity-js/core';
import { Click, isEnabled } from '@serenity-js/web';
import { ObserveWorkspaceDirectoryRefresh, PrepareWorkspaceRename, RenameOwnedWorkspaceFile } from '../interactions/workspace-directory-refresh.interaction.js';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceExpandedAt, WorkspaceFileName, WorkspaceFolderName, WorkspaceNodePaths } from '../questions/workspace-file.question.js';
import { CloseOwnedWorkspace, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

const ObserveDirectory = (phase: 'before' | 'after') => Task.where(`#actor records both owned names ${phase} refresh`,
  notes().set('workspaceDirectoryPaths', Question.about('the full paths of both owned workspace names', async actor => ({
    original: await actor.answer(WorkspaceNodePaths(WorkspaceFileName())),
    renamed: await actor.answer(WorkspaceNodePaths(WorkspaceFileName('workspaceOtherFile'))),
  }))), ObserveWorkspaceDirectoryRefresh(phase),
);

export const RefreshChangedWorkspaceDirectory = () => Task.where('#actor refreshes a real directory after a file was renamed on disk',
  OpenOwnedWorkspace('workspace-directory-refresh', PrepareWorkspaceRename('directory-refresh')), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(1)),
  notes().set('workspaceDirectoryActedAt', WorkspaceExpandedAt()), ObserveDirectory('before'), RenameOwnedWorkspaceFile(),
  Wait.until(WorkspaceFilePage.refresh, isEnabled()), notes().set('workspaceDirectoryActedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.refresh),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.refresh, isEnabled()),
  Wait.until(WorkspaceFilePage.nodes(WorkspaceFolderName()).count(), equals(1)), Click.on(WorkspaceFilePage.node(WorkspaceFolderName())),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName('workspaceOtherFile')).count(), equals(1)),
  ObserveDirectory('after'), Ensure.that(WorkspaceFilePage.tabs.count(), equals(1)),
  CloseOwnedWorkspace(), AuditWorkspaceFileReads('directory-refresh'),
);

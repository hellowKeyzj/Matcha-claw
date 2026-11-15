import { Ensure, equals, matches } from '@serenity-js/assertions';
import { Duration, Question, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Text, isVisible } from '@serenity-js/web';
import { ChangeOwnedDirectoryForRetry, ObserveWorkspaceDirectoryRetry, PrepareWorkspaceDirectoryRetry } from '../interactions/workspace-directory-retry.interaction.js';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceFileName, WorkspaceFolderName } from '../questions/workspace-file.question.js';
import { OpenOwnedWorkspace, OpenWorkspaceDirectory } from './workspace-file.task.js';

const folder = () => WorkspaceFilePage.node(WorkspaceFolderName());
const file = () => WorkspaceFilePage.node(WorkspaceFileName());
const notDirectory = /^(工作区读取失败：不是文件夹|Workspace load failed: Not a directory|ワークスペースの読み込みに失敗しました: フォルダーではありません|Не удалось загрузить рабочую директорию: Не каталог)$/u;

export const RetryWorkspaceDirectory = () => Task.where('#actor retries a failed branch from its inline Refresh and sees the original file without opening it',
  OpenOwnedWorkspace('workspace-directory-retry', PrepareWorkspaceDirectoryRetry()), OpenWorkspaceDirectory(),
  Ensure.that(WorkspaceFilePage.directoryStatuses.count(), equals(0)), ChangeOwnedDirectoryForRetry('replace'),
  Click.on(folder()), Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.retryDirectory, isVisible()),
  Ensure.that(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(0)), Ensure.that(WorkspaceFilePage.tabs.count(), equals(1)),
  notes().set('directoryRetryUi', Question.about('the real workspace directory error', async actor => ({
    path: await actor.answer(Text.of(WorkspaceFilePage.directoryErrorPath)),
    message: await actor.answer(Text.of(WorkspaceFilePage.directoryErrorMessage)),
  }))), ObserveWorkspaceDirectoryRetry(),
  Ensure.that(Text.of(WorkspaceFilePage.directoryErrorMessage), matches(notDirectory)),
  ChangeOwnedDirectoryForRetry('restore'), Click.on(WorkspaceFilePage.retryDirectory),
  Wait.until(WorkspaceFilePage.directoryStatuses.count(), equals(0)),
  Wait.upTo(Duration.ofSeconds(25)).until(folder(), isVisible()), Ensure.that(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(0)),
  Click.on(folder()), Wait.upTo(Duration.ofSeconds(25)).until(file(), isVisible()),
  Ensure.that(WorkspaceFilePage.directoryStatuses.count(), equals(0)), Ensure.that(WorkspaceFilePage.tabs.count(), equals(1)),
  notes().set('directoryRetryUi', Question.about('the original file path after retry', async actor => ({
    filePath: await actor.answer(Attribute.called('data-path').of(file())),
  }))), ObserveWorkspaceDirectoryRetry(), AuditWorkspaceFileReads('directory-retry'),
);

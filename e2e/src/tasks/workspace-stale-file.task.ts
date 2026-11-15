import { Ensure, equals, matches } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, isEnabled, isVisible } from '@serenity-js/web';
import { PrepareWorkspaceRename, RenameOwnedWorkspaceFile } from '../interactions/workspace-directory-refresh.interaction.js';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { ObserveRenamedWorkspaceFile } from '../interactions/workspace-stale-file.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab, WorkspaceFileTreeNode } from '../questions/workspace-file.question.js';
import { ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

const saved = () => notes<{ workspaceStaleErrorTitle: string; workspaceStaleFileClickedAt: number; workspaceStaleFilePath: string | null }>();
const original = () => WorkspaceFilePage.nodeAtPath(WorkspaceFileTreeNode('workspaceFile'));
const renamed = () => WorkspaceFilePage.nodeAtPath(WorkspaceFileTreeNode('workspaceOtherFile'));
const recoveredTab = () => WorkspaceTabsPage.sideTab(WorkspaceFileTab('workspaceOtherFile'));

export const DismissOwnedWorkspaceOpenError = () => Task.where('#actor dismisses only the file-open error from the owned click, if still presented',
  Check.whether(saved().has('workspaceStaleFileClickedAt'), equals(true)).andIfSo(
    Check.whether(WorkspaceFilePage.openErrorToasts.count(), equals(1)).andIfSo(
      Click.on(WorkspaceFilePage.dismissOpenError), Wait.until(WorkspaceFilePage.openErrorToasts.count(), equals(0)),
    ),
  ),
);

export const RecoverFromStaleWorkspaceFile = () => Task.where('#actor rejects a vanished file without opening a tab, then opens the same file under its new name',
  OpenOwnedWorkspace('workspace-stale-file', PrepareWorkspaceRename('stale-file')), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(original(), isVisible()), Ensure.that(WorkspaceFilePage.tabs.count(), equals(1)),
  RenameOwnedWorkspaceFile(), Ensure.that(original(), isVisible()), Ensure.that(WorkspaceFilePage.nodes(WorkspaceFileName('workspaceOtherFile')).count(), equals(0)),
  Ensure.that(WorkspaceFilePage.openErrorToasts.count(), equals(0)),
  saved().set('workspaceStaleFilePath', Attribute.called('data-path').of(original())),
  saved().set('workspaceStaleFileClickedAt', WorkspaceActionTime()), Click.on(original()),
  Wait.upTo(Duration.ofSeconds(15)).until(WorkspaceFilePage.openErrorToasts.count(), equals(1)), ObserveRenamedWorkspaceFile('rejected'),
  DismissOwnedWorkspaceOpenError(),
  Wait.until(WorkspaceFilePage.refresh, isEnabled()), Click.on(WorkspaceFilePage.refresh),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.refresh, isEnabled()),
  Wait.upTo(Duration.ofSeconds(25)).until(renamed(), isVisible()), Ensure.that(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(0)),
  saved().set('workspaceStaleFilePath', Attribute.called('data-path').of(renamed())),
  saved().set('workspaceStaleFileClickedAt', WorkspaceActionTime()), Click.on(renamed()),
  Wait.until(Attribute.called('aria-selected').of(recoveredTab()), equals('true')),
  Wait.until(WorkspaceFilePage.activeTextPreview, isVisible()), ObserveRenamedWorkspaceFile('recovered'),
  Ensure.that(WorkspaceFilePage.tabs.count(), equals(2)), Ensure.that(WorkspaceFilePage.openErrorToasts.count(), equals(0)),
  AuditWorkspaceFileReads('stale-file'),
  Ensure.that(saved().get('workspaceStaleErrorTitle'), matches(/^(打开文件失败：文件或目录不存在[，。].*|Failed to open file: The file or folder does not exist\..*|ファイルを開けませんでした: ファイルまたはフォルダが見つかりません。.*|Не удалось открыть файл: Файл или папка не найдены\..*)$/u)),
);

import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Question, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Press, Text, isActive, isEnabled } from '@serenity-js/web';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { ChooseWorkspaceDirectory, DismissWorkspaceLauncher, OpenWorkspaceFolderInExplorer, ReadWorkspaceLauncherChoices, ReadWorkspaceLauncherDirectory } from '../interactions/workspace-launcher.interaction.js';
import { PrepareWorkspaceTextFixture } from '../interactions/workspace-text.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFolderName, WorkspaceOpenedAt } from '../questions/workspace-file.question.js';
import { OpenOwnedWorkspace, OpenWorkspaceDirectory, WorkspaceActionTime } from './workspace-file.task.js';

const trigger = WorkspaceTabsPage.launch;
const expanded = () => Attribute.called('aria-expanded').of(trigger);
const ownedFolder = () => WorkspaceFilePage.node(WorkspaceFolderName());

export const OpenDirectoryThroughWorkspaceMenu = () => Task.where('#actor cancels an open-page menu with Escape, then opens the workspace from the menu',
  OpenOwnedWorkspace('workspace-launcher', PrepareWorkspaceTextFixture('launcher')),
  Ensure.that(expanded(), equals('false')), notes().set('workspaceLauncherLabel', Text.of(WorkspaceFilePage.launcher)),
  Press.the('ArrowDown').in(trigger), Wait.until(expanded(), equals('true')), ReadWorkspaceLauncherChoices(),
  DismissWorkspaceLauncher(), Wait.until(expanded(), equals('false')), Wait.until(trigger, isActive()),
  Ensure.that(WorkspaceFilePage.tabs.count(), equals(0)),
  Click.on(trigger), Wait.until(expanded(), equals('true')),
  notes().set('workspaceOpenedAt', WorkspaceActionTime()), ChooseWorkspaceDirectory(), Wait.until(expanded(), equals('false')),
  Wait.until(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFolderName()).count(), equals(1)),
  Ensure.that(WorkspaceFilePage.tabs.count(), equals(1)),
  notes().set('workspaceLauncherDirectory', Question.about('the opened directory row and the time of selection', async actor => ({
    openedAt: await actor.answer(WorkspaceOpenedAt()), folderPath: await actor.answer(Attribute.called('data-path').of(ownedFolder())),
  }))), ReadWorkspaceLauncherDirectory(), AuditWorkspaceFileReads('launcher'),
);

export const OpenWorkspaceRootInFileManager = () => Task.where('#actor opens the confirmed Agent workspace root in Windows File Explorer',
  OpenOwnedWorkspace('workspace-folder-open', PrepareWorkspaceTextFixture('folder-open')), OpenWorkspaceDirectory(),
  notes().set('workspaceFolderPath', Attribute.called('data-path').of(ownedFolder())),
  Wait.until(WorkspaceFilePage.openInFileManager, isEnabled()), OpenWorkspaceFolderInExplorer(),
  Ensure.that(WorkspaceFilePage.tabs.count(), equals(1)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')),
  Ensure.that(WorkspaceFilePage.nodes(WorkspaceFolderName()).count(), equals(1)), AuditWorkspaceFileReads('folder-open'),
);

export const CloseWorkspaceLauncher = () => Task.where('#actor closes a test-opened launcher menu before restoring the workspace',
  DismissWorkspaceLauncher(),
);

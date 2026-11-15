import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Question, Task, Wait, notes } from '@serenity-js/core';
import { Click, isVisible } from '@serenity-js/web';
import { ObserveWorkspaceDirectoryTree, PrepareWorkspaceDirectoryTree, ReadWorkspaceDirectoryTree } from '../interactions/workspace-directory-tree.interaction.js';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceFileName, WorkspaceFolderName, WorkspaceNodePaths, WorkspaceOpenedAt } from '../questions/workspace-file.question.js';
import { OpenOwnedWorkspace, OpenWorkspaceDirectory, WorkspaceActionTime } from './workspace-file.task.js';

const nested = '班次';
const empty = '空目录';
const fileCount = () => WorkspaceFilePage.nodes(WorkspaceFileName()).count();
const ObserveTree = (phase: Parameters<typeof ObserveWorkspaceDirectoryTree>[0], actedAt = notes<{ workspaceTreeActedAt: number }>().get('workspaceTreeActedAt')) => Task.where(`#actor checks the ${phase} workspace tree`,
  Ensure.that(WorkspaceFilePage.tabs.count(), equals(1)),
  notes().set('workspaceTreeUi', Question.about('the exact test-owned tree rows after the action', async actor => ({
    actedAt: await actor.answer(actedAt),
    paths: {
      folder: await actor.answer(WorkspaceNodePaths(WorkspaceFolderName())),
      nested: await actor.answer(WorkspaceNodePaths(nested)),
      empty: await actor.answer(WorkspaceNodePaths(empty)),
      file: await actor.answer(WorkspaceNodePaths(WorkspaceFileName())),
    },
  }))), ObserveWorkspaceDirectoryTree(phase),
);

export const BrowseOwnedWorkspaceTree = () => Task.where('#actor expands a nested directory lazily and reopens its cached branch without opening a file',
  OpenOwnedWorkspace('workspace-directory-tree', PrepareWorkspaceDirectoryTree()), OpenWorkspaceDirectory(), ObserveTree('root-ready', WorkspaceOpenedAt()),
  notes().set('workspaceTreeActedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(WorkspaceFolderName())),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(nested).count(), equals(1)), ObserveTree('folder-expanded'),
  notes().set('workspaceTreeActedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(nested)),
  Wait.upTo(Duration.ofSeconds(25)).until(fileCount(), equals(1)), ObserveTree('nested-expanded'),
  notes().set('workspaceTreeActedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(WorkspaceFolderName())),
  Wait.until(fileCount(), equals(0)), ObserveTree('folder-collapsed'),
  notes().set('workspaceTreeActedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(WorkspaceFolderName())),
  Wait.until(fileCount(), equals(1)), ObserveTree('folder-reopened'),
  notes().set('workspaceTreeActedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(empty)),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.directoryWithoutChildren(empty), isVisible()), ObserveTree('empty-expanded'),
  ReadWorkspaceDirectoryTree(), AuditWorkspaceFileReads('directory-tree'),
);

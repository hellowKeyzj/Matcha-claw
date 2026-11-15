import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { BrowseOwnedWorkspaceTree } from '../../tasks/workspace-directory-tree.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';

test('工作区逐层展开嵌套目录，收起再展开保留分支，空目录没有子项，浏览不打开文件', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(BrowseOwnedWorkspaceTree());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-directory-tree-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace directory tree and independent cleanup failures are retained');
});

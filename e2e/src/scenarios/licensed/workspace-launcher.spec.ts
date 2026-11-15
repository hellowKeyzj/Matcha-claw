import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { CloseWorkspaceLauncher, OpenDirectoryThroughWorkspaceMenu } from '../../tasks/workspace-launcher.task.js';

test('工作区加号菜单可用键盘打开，Esc 关闭不新增页签，再打开并选择工作区后显示当前 Agent 的目录', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenDirectoryThroughWorkspaceMenu());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseWorkspaceLauncher(), CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-launcher-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace launcher and independent cleanup failures are retained');
});

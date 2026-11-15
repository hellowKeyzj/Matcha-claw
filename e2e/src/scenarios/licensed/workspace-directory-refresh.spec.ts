import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { RefreshChangedWorkspaceDirectory } from '../../tasks/workspace-directory-refresh.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';

test('工作区文件在磁盘改名后，刷新再展开能看到新名字，旧名字消失', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(RefreshChangedWorkspaceDirectory());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-directory-refresh-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace directory refresh and independent cleanup failures are retained');
});

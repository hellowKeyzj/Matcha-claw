import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { RetryWorkspaceDirectory } from '../../tasks/workspace-directory-retry.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';

test('工作区目录读取失败后用提示里的刷新恢复，重新展开看到原文件且不打开正文', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(RetryWorkspaceDirectory());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-directory-retry-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace directory retry and independent cleanup failures are retained');
});

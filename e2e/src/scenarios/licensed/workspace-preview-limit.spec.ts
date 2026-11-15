import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { CheckOversizedWorkspacePreview } from '../../tasks/workspace-preview-limit.task.js';

test('工作区文件超过内置预览上限时显示可用的替代操作，不读取正文，关闭后回到原目录', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CheckOversizedWorkspacePreview());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-preview-limit-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace preview limit and independent cleanup failures are retained');
});

import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedFilePreview, CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { DismissOwnedWorkspaceOpenError, RecoverFromStaleWorkspaceFile } from '../../tasks/workspace-stale-file.task.js';

test('工作区点击已改名的旧条目时说明文件不存在且不误开预览，刷新后可打开新名', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(RecoverFromStaleWorkspaceFile());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissOwnedWorkspaceOpenError(), CloseOwnedFilePreview('workspaceOtherFile'), CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-stale-file-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Stale workspace file and independent cleanup failures are retained');
});

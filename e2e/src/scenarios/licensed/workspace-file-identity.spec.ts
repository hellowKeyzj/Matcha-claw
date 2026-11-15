import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { KeepSameNamedWorkspaceFilesSeparate } from '../../tasks/workspace-file-identity.task.js';
import { CloseOwnedFilePreview, CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';

test('工作区同名文件各有独立预览，关闭后台目录不切换预览，随后关闭当前文件可回到另一个', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(KeepSameNamedWorkspaceFilesSeparate());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedFilePreview('workspaceOtherFile'), CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-file-identity-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace file identity and independent cleanup failures are retained');
});

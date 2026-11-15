import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedFilePreview, CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { ReselectWorkspaceText } from '../../tasks/workspace-text.task.js';

test('从工作区树再次点同一个 TXT，会回来原主区页签并保留阅读位置，不新增预览', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(ReselectWorkspaceText());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedFilePreview('workspaceFile', 'main'), CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-text-reselect-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace text reselection and independent cleanup failures are retained');
});

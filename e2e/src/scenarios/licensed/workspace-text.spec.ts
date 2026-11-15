import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { PreviewWorkspaceText } from '../../tasks/workspace-text.task.js';

test('从独立 Matcha 工作区打开真实 TXT，原样保留字符、缩进和换行，可滚动到最后一行', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(PreviewWorkspaceText());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-text-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace plain-text preview and independent cleanup failures are retained');
});

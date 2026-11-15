import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { OpenWorkspaceTextExternally } from '../../tasks/workspace-text.task.js';

test('工作区 TXT 预览点「系统打开」，系统默认记事本打开原文件并显示完整正文', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenWorkspaceTextExternally());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-file-open-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace system open and independent cleanup failures are retained');
});

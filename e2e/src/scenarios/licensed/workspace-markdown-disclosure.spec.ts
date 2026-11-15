import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { ReadWorkspaceMarkdownDisclosure } from '../../tasks/workspace-markdown-disclosure.task.js';

test('工作区 Markdown 交接清单默认折叠，点击可展开，回车收起后焦点仍留在摘要', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(ReadWorkspaceMarkdownDisclosure());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-markdown-disclosure-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace Markdown disclosure and independent cleanup failures are retained');
});

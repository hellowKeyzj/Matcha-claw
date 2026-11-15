import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { AuditWorkspaceTabOverflow, CloseOwnedOverflowWorkspace, ConfirmWorkspaceOverflowClosed, DismissOwnedWorkspaceOverflow, SelectFromWorkspaceTabOverflow } from '../../tasks/workspace-tab-overflow.task.js';

test('侧区超过 50 个页签后能用溢出菜单翻页，找回已有文件，取消不改变选中页', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(SelectFromWorkspaceTabOverflow());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [AuditWorkspaceTabOverflow(), DismissOwnedWorkspaceOverflow(), CloseOwnedOverflowWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-tab-overflow-ui'), ConfirmWorkspaceOverflowClosed(), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace overflow and independent cleanup failures are retained');
});

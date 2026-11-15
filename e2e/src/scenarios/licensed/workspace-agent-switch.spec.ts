import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { RestoreWorkspaceAgentSidebar, SwitchAgentWorkspaces } from '../../tasks/workspace-agent-switch.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';

test('从聊天侧栏切换 Agent，工作区目录跟随，返回后能重新打开各自的同名文件', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(SwitchAgentWorkspaces());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedWorkspace(), CleanUpMatchaAgent('peer'), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-agent-switch-ui'), RestoreWorkspaceAgentSidebar(), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace Agent switch and independent cleanup failures are retained');
});

import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { PreviewWorkspaceSheet } from '../../tasks/workspace-sheet.task.js';

test('从独立 Matcha 工作区打开真实 XLSX，分页保留原表头与数据，切换工作表重置页码', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(PreviewWorkspaceSheet());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-sheet-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace workbook preview and independent cleanup failures are retained');
});

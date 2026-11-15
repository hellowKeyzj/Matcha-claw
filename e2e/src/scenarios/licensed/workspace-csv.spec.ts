import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseWorkspaceCsvPages, OpenWorkspaceCsv, PreviewWorkspaceCsv, RestoreWorkspaceCsv } from '../../tasks/workspace-csv.task.js';

test('从独立 Matcha 工作区展开目录并预览真实 CSV，刷新重开后表格与原始文件一致', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenWorkspaceCsv(), PreviewWorkspaceCsv());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseWorkspaceCsvPages(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreWorkspaceCsv(), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace CSV failed; original and independent cleanup failures are retained');
});

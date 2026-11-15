import { test } from '../../fixtures/serenity.js';
import { ReleaseApplicationPluginFixture } from '../../tasks/application-plugin.task.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { CleanUpWorkspaceReader, CloseWorkspaceReaderManager, SwitchWorkspaceTextReader } from '../../tasks/workspace-reader.task.js';

test('导入和卸载阅读器时同一 TXT 即时切换预览，关闭重开后保持对应的阅读器', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(SwitchWorkspaceTextReader());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CleanUpWorkspaceReader(), CloseWorkspaceReaderManager(), CloseOwnedWorkspace(), ReleaseApplicationPluginFixture(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-reader-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace file reader and independent cleanup failures are retained');
});

import { test } from '../../fixtures/serenity.js';
import { BrowsePeerAgentDirectories, ConfirmAgentDirectoryFacts, OpenAgentDirectory, ReloadAgentDirectory, RestoreAgentDirectory } from '../../tasks/agent-directory.task.js';

test('双运行时Agent目录支持ID名称搜索、空结果清除及网格列表，切Tab保留筛选且重载重入后原生事实不变', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenAgentDirectory(), BrowsePeerAgentDirectories(), ReloadAgentDirectory());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreAgentDirectory(), ConfirmAgentDirectoryFacts()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Agent directory browsing failed; original and independent restoration failures are retained');
});

import { test } from '../../fixtures/serenity.js';
import { ConfirmAgentDirectoryFacts } from '../../tasks/agent-directory.task.js';
import { OpenAgentManagementFromSessions, ReturnFromSessionAgentManagement } from '../../tasks/session-add-agent.task.js';

test('会话侧栏添加 Agent 进入真实管理目录，返回后原会话、草稿、分组与显隐恢复且不创建 Agent', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenAgentManagementFromSessions());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReturnFromSessionAgentManagement(), ConfirmAgentDirectoryFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Session add-Agent navigation failed; original and independent cleanup failures are retained');
});

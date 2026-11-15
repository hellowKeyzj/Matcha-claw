import { test } from '../../fixtures/serenity.js';
import {
  CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, CreateIndependentMatchaAgent,
  RestoreMatchaAgentManagement, SaveMatchaAgentBasicInfo,
} from '../../tasks/matcha-agent-lifecycle.task.js';

test('独立Matcha Agent正常创建、名称简介保存重载保持，显式删除自有托管文件且双运行时原目录恢复', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateIndependentMatchaAgent(), SaveMatchaAgentBasicInfo());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Matcha Agent lifecycle failed; original and independent cleanup failures are retained');
});

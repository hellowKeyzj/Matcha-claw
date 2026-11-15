import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CreateMatchaToolTestAgent, RestoreMatchaToolInheritance, SaveAndReloadMatchaToolProfile } from '../../tasks/matcha-agent-tools.task.js';

test('独立Matcha Agent原生显式空工具配置保存重开重载保持，恢复默认继承后仅删除自有Agent及托管工作区', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateMatchaToolTestAgent(), SaveAndReloadMatchaToolProfile(), RestoreMatchaToolInheritance());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Native tool profile persistence failed; original and independent cleanup failures are retained');
});

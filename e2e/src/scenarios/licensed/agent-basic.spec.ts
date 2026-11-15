import { test } from '../../fixtures/serenity.js';
import { CleanUpBasicTestAgent, ConfirmAgentBasicFacts, CreateBasicTestAgent, SaveOwnedAgentBasic } from '../../tasks/agent-basic.task.js';
import { ConfirmSubagentNativeFacts, RestoreSubagentManagement } from '../../tasks/subagents.task.js';

test('独立OpenClaw Agent名称和多行简介正常保存、重开重载保持，模型工作区人设与技能工具不变且仅删除自有Agent', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateBasicTestAgent(), SaveOwnedAgentBasic());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CleanUpBasicTestAgent(), RestoreSubagentManagement(), ConfirmSubagentNativeFacts(), ConfirmAgentBasicFacts()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Agent basic-info persistence failed; original and independent cleanup failures are retained');
});

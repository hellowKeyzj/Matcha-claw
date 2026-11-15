import { test } from '../../fixtures/serenity.js';
import { ConfirmAgentAvatarFacts, CreateAvatarTestAgent, ReopenAndReloadOwnedAgentAvatar, SaveOwnedAgentAvatar } from '../../tasks/agent-avatar.task.js';
import { CleanUpIndependentSubagent, ConfirmSubagentNativeFacts, RestoreSubagentManagement } from '../../tasks/subagents.task.js';

test('独立OpenClaw Agent编辑头像三风格换批选择保存、重开与重载保持，原生配置不变且删除仅清自有头像', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateAvatarTestAgent(), SaveOwnedAgentAvatar(), ReopenAndReloadOwnedAgentAvatar());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CleanUpIndependentSubagent(), RestoreSubagentManagement(), ConfirmSubagentNativeFacts(), ConfirmAgentAvatarFacts()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Agent avatar persistence failed; original and independent cleanup failures are retained');
});

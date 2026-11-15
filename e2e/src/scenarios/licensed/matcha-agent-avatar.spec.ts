import { test } from '../../fixtures/serenity.js';
import { ConfirmAgentAvatarFacts, CreateAvatarTestAgent, ReopenAndReloadOwnedAgentAvatar, SaveOwnedAgentAvatar } from '../../tasks/agent-avatar.task.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';

test('独立Matcha Agent头像三风格换批保存、重开与重载保持，原生资料不变且仅删除自有头像和托管工作区', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      CreateAvatarTestAgent('matcha-agent'), SaveOwnedAgentAvatar('matcha-agent'), ReopenAndReloadOwnedAgentAvatar('matcha-agent'),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), ConfirmMatchaLifecycleFacts(), ConfirmAgentAvatarFacts()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Matcha avatar persistence failed; original and independent cleanup failures are retained');
});

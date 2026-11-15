import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { DismissEmptyMatchaGroupMenu, InspectEmptyMatchaGroup } from '../../tasks/session-cancellation.task.js';
import { RestoreSessionSearchUi } from '../../tasks/session-search.task.js';

test('没有会话的 Matcha 分组显示空态并禁用全部删除，关闭菜单后焦点回到原按钮', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(InspectEmptyMatchaGroup());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissEmptyMatchaGroupMenu(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreSessionSearchUi(), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Empty Matcha group failed; original and independent cleanup errors are retained');
});

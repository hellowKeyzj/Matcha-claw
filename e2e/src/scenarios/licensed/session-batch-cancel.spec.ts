import { test } from '../../fixtures/serenity.js';
import { CancelAgentSessionBatchDelete, DismissSessionBatchCancellation, RecheckSessionBatchCancellation } from '../../tasks/session-cancellation.task.js';
import { RestoreSessionSearchUi } from '../../tasks/session-search.task.js';

test('取消 Matcha 批量删除确认后，焦点回到该 Agent 的操作按钮且所有原生会话保持不变', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CancelAgentSessionBatchDelete());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissSessionBatchCancellation(), RecheckSessionBatchCancellation(), RestoreSessionSearchUi()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Batch cancellation failed; original and independent cleanup errors are retained');
});

import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { CloseRuntimeRepairConfirmation, RefreshRuntimeStatusAndCancelRepair, VerifyRuntimeStatusWithoutMutations } from '../../tasks/runtime-lifecycle.task.js';

test('运行状态页手动刷新 Matcha Agent 并核对原生状态，取消 OpenClaw 修复不提交任何启停或修复操作', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(EnterChat(), RefreshRuntimeStatusAndCancelRepair());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseRuntimeRepairConfirmation(), EnterChat(), VerifyRuntimeStatusWithoutMutations()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Runtime status verification failed; original and cleanup failures are retained');
});

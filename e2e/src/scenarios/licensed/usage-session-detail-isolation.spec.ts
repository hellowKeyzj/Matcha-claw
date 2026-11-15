import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { BrowseDashboardDetailIsolation, OpenDashboardUsage, RestoreDashboardUsage, StopDashboardResponseObservation } from '../../tasks/usage-history.task.js';

test('用量看板只展开选中的会话，筛选恢复原明细，切换运行时丢弃旧明细', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenDashboardUsage(), BrowseDashboardDetailIsolation());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreDashboardUsage(), StopDashboardResponseObservation(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Usage detail isolation failed; original and independent cleanup errors are retained');
});

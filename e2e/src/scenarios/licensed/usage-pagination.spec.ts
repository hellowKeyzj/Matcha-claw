import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { BrowseDashboardPagination, OpenDashboardUsage, RestoreDashboardUsage, StopDashboardResponseObservation } from '../../tasks/usage-history.task.js';

test('用量看板逐页核对真实记录，验证末页边界和分组、时间、运行时切换回到首页', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenDashboardUsage(), BrowseDashboardPagination());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreDashboardUsage(), StopDashboardResponseObservation(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Usage pagination failed; original and independent cleanup errors are retained');
});

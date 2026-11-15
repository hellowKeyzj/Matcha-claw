import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { BrowsePeerDashboardSessionDetails, OpenDashboardUsage, RestoreDashboardUsage, StopDashboardResponseObservation } from '../../tasks/usage-history.task.js';

test('用量看板双运行时展开、收起与重开真实会话明细，数值匹配同次公开响应和原生timeseries且切换不串账', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenDashboardUsage(), BrowsePeerDashboardSessionDetails());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreDashboardUsage(), StopDashboardResponseObservation(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Usage session details failed; original and independent cleanup errors are retained');
});

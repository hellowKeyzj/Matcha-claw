import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { OpenDashboardUsage, RestoreDashboardUsage, RevisitDashboardUsage, StopDashboardResponseObservation } from '../../tasks/usage-history.task.js';

test('从聊天返回用量看板保留筛选与页码，明细默认收起，手动重开仍对应原会话', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenDashboardUsage(), RevisitDashboardUsage());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreDashboardUsage(), StopDashboardResponseObservation(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Usage navigation failed; original and independent cleanup errors are retained');
});

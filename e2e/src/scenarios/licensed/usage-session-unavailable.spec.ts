import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { BrowseUnavailableDashboardDetail, OpenDashboardUsage, RestoreDashboardUsage, StopDashboardResponseObservation } from '../../tasks/usage-history.task.js';

test('用量看板旧会话明细读取失败只影响该行，收起重开会重试，统计与其他明细保持正确', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenDashboardUsage(), BrowseUnavailableDashboardDetail());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreDashboardUsage(), StopDashboardResponseObservation(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Unavailable usage detail scenario failed; original and independent cleanup errors are retained');
});

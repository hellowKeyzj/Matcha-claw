import { test } from '../../fixtures/serenity.js';
import { BrowsePeerDashboardUsage, OpenDashboardUsage, RestoreDashboardUsage } from '../../tasks/usage-history.task.js';
import { StopDashboardResponseObservation } from '../../tasks/usage-history.task.js';
import { EnterChat } from '../../tasks/chat.task.js';

test('用量看板按双运行时原生entries和coverage展示真实统计、筛选、分组与未知范围，切换不混账且恢复原选择', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenDashboardUsage(), BrowsePeerDashboardUsage());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreDashboardUsage(), StopDashboardResponseObservation(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Usage history verification failed; original and each independent cleanup failure are retained');
});

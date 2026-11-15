import { test } from '../../fixtures/serenity.js';
import {
  BrowseScheduledTaskStatuses, CleanupScheduledTask, DismissOwnedScheduledTaskDialog, OpenScheduledTaskStatuses,
  RestoreScheduledTaskRuntime, RestoreScheduledTaskNavigation, VerifyScheduledTaskStatusesRestored,
} from '../../tasks/scheduled-tasks.task.js';

test('定时任务按五种状态显示准确计数和任务，切换运行时清除筛选且不串数据', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenScheduledTaskStatuses(), BrowseScheduledTaskStatuses());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissOwnedScheduledTaskDialog(), CleanupScheduledTask(), RestoreScheduledTaskRuntime(), VerifyScheduledTaskStatusesRestored(), RestoreScheduledTaskNavigation()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Scheduled-task filtering failed; original and independent cleanup failures are retained');
});

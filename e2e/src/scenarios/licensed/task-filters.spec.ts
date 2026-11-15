import { test } from '../../fixtures/serenity.js';
import { BrowseTaskFilters, ConfirmTaskFiltersRestored, OpenTaskFilters, ReloadTaskFilters, RestoreTaskFilters } from '../../tasks/task-filters.task.js';
import { EnterChat } from '../../tasks/chat.task.js';

test('任务中心按固定Matcha Agent全部真实会话核状态、7日30日与自定义日期、清除和重载，任务及待办不变', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenTaskFilters(), BrowseTaskFilters(), ReloadTaskFilters());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ConfirmTaskFiltersRestored(), RestoreTaskFilters(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Task filtering failed; the original and each independent cleanup failure are retained');
});

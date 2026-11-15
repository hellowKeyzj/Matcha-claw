import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { BrowseNonemptyMatchaTasks, CleanupMatchaLifecycle, CreateMatchaLifecycle } from '../../tasks/matcha-task-lifecycle.task.js';
import { RestoreTaskFilters } from '../../tasks/task-filters.task.js';

test('公开接口创建固定Matcha会话专属任务，任务中心核非空状态日期、详情与重载，经UI删除后原生任务待办恢复', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateMatchaLifecycle(), BrowseNonemptyMatchaTasks());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CleanupMatchaLifecycle(), RestoreTaskFilters(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Matcha task lifecycle failed; original and independent cleanup failures are retained');
});

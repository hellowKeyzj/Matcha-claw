import { test } from '../../fixtures/serenity.js';
import {
  DismissOwnedScheduledTaskDialog, OpenScheduledTaskDraft, RestoreScheduledTaskNavigation, RestoreScheduledTaskRuntime,
  VerifyScheduledTaskDraft, VerifyScheduledTaskDraftUnchanged,
} from '../../tasks/scheduled-tasks.task.js';

test('定时任务草稿验证必填项，切换计划保留未提交的表达式，取消重开后恢复默认且不创建任务', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenScheduledTaskDraft(), VerifyScheduledTaskDraft());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissOwnedScheduledTaskDialog(), VerifyScheduledTaskDraftUnchanged(), RestoreScheduledTaskRuntime(), RestoreScheduledTaskNavigation()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Scheduled-task draft failed; original and independent cleanup failures are retained');
});

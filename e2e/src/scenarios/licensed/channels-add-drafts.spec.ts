import { test } from '../../fixtures/serenity.js';
import { ConfirmChannelAddDraftsRestored, ExerciseChannelAddDrafts, LeaveChannels, RestoreChannelAddDrafts } from '../../tasks/channels.task.js';

test('频道页按运行时提供不同新增入口，取消 Matcha 微信绑定草稿不保存或登录', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(ExerciseChannelAddDrafts());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreChannelAddDrafts(), LeaveChannels(), ConfirmChannelAddDraftsRestored()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Channel drafts failed; original and cleanup failures are retained');
});

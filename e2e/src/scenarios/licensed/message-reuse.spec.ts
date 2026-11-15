import { test } from '../../fixtures/serenity.js';
import { ClearOwnedMessageReuse, FillAndReplaceHistoricalMessage, OpenMessageReuseJourney, RestoreMessageReuseJourney, RestoreMessageReuseSidebar } from '../../tasks/message-reuse.task.js';

test('历史用户消息可精确填入输入框、替换自有编辑并重复填入而不叠加，焦点光标正确且不改原生历史或发送', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenMessageReuseJourney(), FillAndReplaceHistoricalMessage());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ClearOwnedMessageReuse(), RestoreMessageReuseJourney(), RestoreMessageReuseSidebar()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Historical message reuse failed; original and each cleanup error are retained');
});

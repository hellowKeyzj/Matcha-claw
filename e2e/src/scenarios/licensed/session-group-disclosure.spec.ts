import { test } from '../../fixtures/serenity.js';
import { RestoreMessageReuseJourney, RestoreMessageReuseSidebar, ToggleGroupKeepingHistory } from '../../tasks/message-reuse.task.js';

test('收起当前 Matcha 会话分组不丢历史，按回车重新展开后恢复原行和选中会话', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(ToggleGroupKeepingHistory());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreMessageReuseJourney(), RestoreMessageReuseSidebar()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Session group disclosure failed; the original and each cleanup error are retained');
});

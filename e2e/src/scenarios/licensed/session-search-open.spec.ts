import { test } from '../../fixtures/serenity.js';
import { CloseHistorySearch, CloseSearchKeepingHistory, OpenHistoryFromSessionSearch, RestoreMessageReuseJourney, RestoreMessageReuseSidebar } from '../../tasks/message-reuse.task.js';

test('会话搜索可打开匹配的既有 Matcha 历史，关闭搜索后保留选择和消息且不改变原生会话', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenHistoryFromSessionSearch(), CloseSearchKeepingHistory());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseHistorySearch(), RestoreMessageReuseJourney(), RestoreMessageReuseSidebar()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Opening search history failed; the original and each cleanup error are retained');
});

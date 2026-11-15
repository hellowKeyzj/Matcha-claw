import { test } from '../../fixtures/serenity.js';
import { ExerciseSessionSearch, OpenSessionSearch, RestoreSessionSearchUi } from '../../tasks/session-search.task.js';

test('会话列表按现有标题搜索支持大小写和首尾空格，无结果后清空恢复，Escape归还焦点且不创建会话', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenSessionSearch(), ExerciseSessionSearch());
  } catch (error) { failures.push(error); }
  finally {
    try { await actor.attemptsTo(RestoreSessionSearchUi()); } catch (error) { failures.push(error); }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Session search failed; original and disclosure restoration errors are retained');
});

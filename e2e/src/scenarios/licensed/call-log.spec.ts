import { test } from '../../fixtures/serenity.js';
import { BrowseRecordedCalls, OpenCallLog, RestoreCallLogFilters, ReturnFromCallLog } from '../../tasks/call-log.task.js';

test('设置调用记录按原生事实筛选翻页，详情核对同一调用的诊断结果、技术身份和变更历史，关闭恢复焦点', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenCallLog(), BrowseRecordedCalls());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreCallLogFilters(), ReturnFromCallLog()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Call Log verification failed; the original and restoration errors are retained');
});

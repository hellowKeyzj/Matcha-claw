import { test } from '../../fixtures/serenity.js';
import { CancelSessionRenameAndDelete, OpenSessionCancellation, RestoreSessionCancellation } from '../../tasks/session-cancellation.task.js';

test('会话重命名拒绝空标题，取消或Escape丢弃改名与删除确认，焦点归还且双运行时原目录和当前对话不变', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenSessionCancellation(), CancelSessionRenameAndDelete());
  } catch (error) { failures.push(error); }
  finally {
    try { await actor.attemptsTo(RestoreSessionCancellation()); } catch (error) { failures.push(error); }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Session cancellation failed; original and cleanup errors are retained');
});

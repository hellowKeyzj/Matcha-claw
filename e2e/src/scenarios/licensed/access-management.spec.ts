import { test } from '../../fixtures/serenity.js';
import {
  BrowseAccessManagement, CancelAccessManagementDrafts, OpenAccessManagement, ReloadAccessManagement, RestoreAccessManagement,
} from '../../tasks/access-management.task.js';
import { EnterChat } from '../../tasks/chat.task.js';

test('访问管理按原生目录浏览五个分区，搜索、详情、草稿校验取消与重载不改变共享授权、配对和网络', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenAccessManagement(), BrowseAccessManagement(), CancelAccessManagementDrafts(), ReloadAccessManagement());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreAccessManagement(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Access management browsing failed; original and each independent cleanup failure are retained');
});

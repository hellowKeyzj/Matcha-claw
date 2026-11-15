import { test } from '../../fixtures/serenity.js';
import { BrowsePeerPermissionMenus, OpenChatPermissionsJourney, RestoreChatPermissionsUi } from '../../tasks/chat-permissions.task.js';

test('双运行时聊天权限菜单呈现各自完整选项，Home和End只移动焦点，Escape取消和重载重开均不改权限或创建会话', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenChatPermissionsJourney(), BrowsePeerPermissionMenus(), RestoreChatPermissionsUi());
  } catch (error) { failures.push(error); }
  finally {
    try { await actor.attemptsTo(RestoreChatPermissionsUi()); } catch (error) { failures.push(error); }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Chat permission browsing failed; original and cleanup errors are retained');
});

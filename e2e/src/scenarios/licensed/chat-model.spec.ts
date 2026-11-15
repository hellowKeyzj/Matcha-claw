import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { ChatModelFactsUnchanged } from '../../questions/chat-model.question.js';
import { BrowsePeerChatModelMenus, OpenChatModelMenuJourney, ReloadChatModelDefault, RestoreChatModelMenu } from '../../tasks/chat-model.task.js';

test('双运行时聊天默认模型为 gpt-6-luna，模型菜单支持搜索、空结果和取消，重载后默认值保留且不创建会话', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenChatModelMenuJourney(), BrowsePeerChatModelMenus(), ReloadChatModelDefault(),
      Ensure.that(ChatModelFactsUnchanged(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    try { await actor.attemptsTo(RestoreChatModelMenu()); }
    catch (error) { failures.push(error); }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Chat model-menu browsing failed; original and restoration errors are retained');
});

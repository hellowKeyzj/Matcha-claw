import { test } from '../../fixtures/serenity.js';
import { ConfirmSessionsKeyboardLayout, ReleaseChatLayoutResources, ReloadSavedSessionsWidth, ResizeSessionsWithKeyboard, RestoreSessionsKeyboardDraft, RestoreSessionsKeyboardLayout } from '../../tasks/chat-layout.task.js';

test('可从聊天输入经键盘到达会话分隔条，调宽遵守边界、重载保留且不改变原生会话', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(ResizeSessionsWithKeyboard(), ReloadSavedSessionsWidth());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreSessionsKeyboardLayout(), RestoreSessionsKeyboardDraft(), ConfirmSessionsKeyboardLayout(), ReleaseChatLayoutResources()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Session-list resizing and independent cleanup failures are retained');
});

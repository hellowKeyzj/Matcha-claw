import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { ChatLayoutDragResult, ChatLayoutRestored } from '../../questions/chat-layout.question.js';
import {
  CloseAutoCollapsedWorkspace, ExerciseChatAutoCollapse, ExerciseManualChatCollapse, OpenChatLayout, ReleaseChatLayoutResources, RestoreChatLayout,
} from '../../tasks/chat-layout.task.js';

const correctDrag = { expanded: true, returned: true, originalComposer: true, preferenceUnchanged: true, mainAtLeast360: true };

test('聊天右栏同次拖宽自动收起会话列表、拖回恢复，保留手动收起偏好与原输入节点，关闭后清除临时状态', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenChatLayout(), ExerciseChatAutoCollapse(),
      Ensure.that(ChatLayoutDragResult(), equals(correctDrag)),
      ExerciseManualChatCollapse(),
      Ensure.that(ChatLayoutDragResult(), equals(correctDrag)),
      CloseAutoCollapsedWorkspace(),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreChatLayout(), ReleaseChatLayoutResources()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 0) await actor.attemptsTo(Ensure.that(ChatLayoutRestored(), equals(true)));
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Chat layout resizing failed; original and restoration errors are retained');
});

import { test } from '../../fixtures/serenity.js';
import { ConfirmSessionsVisibilityRestored, ReleaseChatLayoutResources, ReloadCollapsedSessions, RestoreSessionsVisibility, RestoreSessionsVisibilityDraft } from '../../tasks/chat-layout.task.js';

test('手动收起会话列表后重载仍收起，再展开保留原宽度且不修改原生会话', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(ReloadCollapsedSessions());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreSessionsVisibilityDraft(), RestoreSessionsVisibility(), ConfirmSessionsVisibilityRestored(), ReleaseChatLayoutResources()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Session-list visibility and independent cleanup failures are retained');
});

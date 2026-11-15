import { test } from '../../fixtures/serenity.js';
import { DismissThinkingDraftMenu, OpenThinkingDraftJourney, ResetThinkingDraftSelections, RestoreThinkingDraftJourney, RestoreThinkingDraftSidebar, SelectAndReopenPeerThinkingDrafts } from '../../tasks/thinking-drafts.task.js';

test('思考强度滑杆支持Home和End选档，双运行时草稿隔离，重载恢复原生默认且不写会话或发送消息', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenThinkingDraftJourney(), SelectAndReopenPeerThinkingDrafts());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissThinkingDraftMenu(), ResetThinkingDraftSelections(), RestoreThinkingDraftJourney(), RestoreThinkingDraftSidebar()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Thinking effort draft journey failed; original and each cleanup error are retained');
});

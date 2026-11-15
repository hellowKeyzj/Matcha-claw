import { test } from '../../fixtures/serenity.js';
import { ClearOwnedGoalDraft, EnterAndCancelGoalFromMenu, EnterAndCancelGoalFromSlash, OpenGoalDraftJourney, RestoreGoalDraftJourney, RestoreGoalDraftSidebar } from '../../tasks/goal-draft.task.js';

test('OpenClaw目标草稿从菜单或斜杠进入，取消保留正文，键盘选择不发送且原生会话目录不变', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenGoalDraftJourney(), EnterAndCancelGoalFromMenu(), EnterAndCancelGoalFromSlash());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ClearOwnedGoalDraft(), RestoreGoalDraftJourney(), RestoreGoalDraftSidebar()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Goal draft cancellation failed; original and cleanup errors are retained');
});

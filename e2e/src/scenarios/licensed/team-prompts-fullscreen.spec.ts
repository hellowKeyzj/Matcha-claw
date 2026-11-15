import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { CloseTeamPromptEditor, ConfirmTeamPromptDraftRestored, DiscardTeamPromptDraft, ExerciseTeamPromptFullscreen, OpenTeamPromptDraft, RestoreTeamPromptDeveloperMode } from '../../tasks/team-prompts.task.js';

test('从全屏收起团队提示词编辑器后，草稿仍在且键盘焦点回到展开按钮', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenTeamPromptDraft(), ExerciseTeamPromptFullscreen());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseTeamPromptEditor(), DiscardTeamPromptDraft(), RestoreTeamPromptDeveloperMode(), ConfirmTeamPromptDraftRestored(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team prompt fullscreen checks failed; original and independent cleanup failures are retained');
});

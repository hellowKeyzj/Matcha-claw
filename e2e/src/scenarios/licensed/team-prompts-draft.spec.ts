import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { CloseTeamPromptEditor, ConfirmTeamPromptDraftRestored, DiscardTeamPromptDraft, ExerciseTeamPromptDraft, OpenTeamPromptDraft, RestoreTeamPromptDeveloperMode } from '../../tasks/team-prompts.task.js';

test('团队提示词可从开发者设置进入，任务讨论预览与原生正文一致，无效草稿禁止保存且放弃后恢复', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenTeamPromptDraft(), ExerciseTeamPromptDraft());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseTeamPromptEditor(), DiscardTeamPromptDraft(), RestoreTeamPromptDeveloperMode(), ConfirmTeamPromptDraftRestored(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team prompts checks failed; original and independent cleanup failures are retained');
});

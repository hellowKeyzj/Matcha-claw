import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { ConfirmTeamPromptDraftRestored, DiscardTeamIntroductionDraft, ExerciseTeamIntroductionDraft, RestoreTeamPromptDeveloperMode } from '../../tasks/team-prompts.task.js';

test('成员介绍分别拼装规则和资料，保留程序填入项，放弃后恢复原文且不保存', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(ExerciseTeamIntroductionDraft());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DiscardTeamIntroductionDraft(), RestoreTeamPromptDeveloperMode(), ConfirmTeamPromptDraftRestored(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Member introduction examples failed; original and independent cleanup failures are retained');
});

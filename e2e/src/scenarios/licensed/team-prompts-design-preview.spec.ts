import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { ConfirmTeamPromptDraftRestored, DiscardTeamDesignDraft, ExerciseTeamDesignDefault, RestoreTeamPromptDeveloperMode } from '../../tasks/team-prompts.task.js';

test('工作流设计拼装示例使用当前草稿，恢复此项默认重新拼装且不保存', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(ExerciseTeamDesignDefault());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DiscardTeamDesignDraft(), RestoreTeamPromptDeveloperMode(), ConfirmTeamPromptDraftRestored(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workflow design examples failed; original and independent cleanup failures are retained');
});

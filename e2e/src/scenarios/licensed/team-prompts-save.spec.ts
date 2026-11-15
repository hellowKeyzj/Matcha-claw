import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { ConfirmTeamPromptSaveRestored, DiscardTeamPromptDraft, OpenTeamPromptDraft, RestoreOwnedTeamPrompt, RestoreTeamPromptDeveloperMode, SaveAndReopenTeamPrompt } from '../../tasks/team-prompts.task.js';

test('团队任务讨论提示词经实际保存和重载保留，恢复原文且其他提示词不变', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenTeamPromptDraft(), SaveAndReopenTeamPrompt());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreOwnedTeamPrompt(), DiscardTeamPromptDraft(), RestoreTeamPromptDeveloperMode(), ConfirmTeamPromptSaveRestored(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team prompt save failed; original and independent cleanup failures are retained');
});

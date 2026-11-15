import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { BrowseTeamRepairExamples, ConfirmTeamPromptDraftRestored, RestoreTeamPromptDeveloperMode, RestoreTeamRepairExamples } from '../../tasks/team-prompts.task.js';

test('切换团队完成补答的三种预览情形，原生拼装对应的规则和声明，不保存配置', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(BrowseTeamRepairExamples());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreTeamRepairExamples(), RestoreTeamPromptDeveloperMode(), ConfirmTeamPromptDraftRestored(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Repair examples failed; original and independent restoration failures are retained');
});

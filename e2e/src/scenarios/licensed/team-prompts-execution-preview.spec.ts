import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { BrowseTeamExecutionExamples, ConfirmTeamPromptDraftRestored, RestoreTeamExecutionExamples, RestoreTeamPromptDeveloperMode } from '../../tasks/team-prompts.task.js';

test('节点执行的工作、审核及各自续办示例按原生规则拼装，选预览不改编辑规则且不保存', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(BrowseTeamExecutionExamples());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreTeamExecutionExamples(), RestoreTeamPromptDeveloperMode(), ConfirmTeamPromptDraftRestored(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Execution examples failed; original and independent restoration failures are retained');
});

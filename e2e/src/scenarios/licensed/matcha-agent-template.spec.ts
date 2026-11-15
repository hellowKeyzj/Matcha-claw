import { test } from '../../fixtures/serenity.js';
import { ConfirmAgentTemplateFacts, RestoreAgentTemplateJourney } from '../../tasks/agent-templates.task.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts } from '../../tasks/matcha-agent-lifecycle.task.js';
import { ApplyOwnedMatchaTemplate, ReopenAndReloadMatchaTemplate } from '../../tasks/matcha-agent-template.task.js';

test('Matcha模板正常应用创建原生Agent并完整写入四份人设，重开重载保持且仅删除自有Agent及托管工作区', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(ApplyOwnedMatchaTemplate(), ReopenAndReloadMatchaTemplate());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CleanUpMatchaAgent(), RestoreAgentTemplateJourney(), ConfirmMatchaLifecycleFacts(), ConfirmAgentTemplateFacts()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Matcha template application failed; original and independent cleanup failures are retained');
});

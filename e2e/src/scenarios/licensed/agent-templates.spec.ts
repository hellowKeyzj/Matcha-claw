import { test } from '../../fixtures/serenity.js';
import {
  BrowseAgentTemplateLibrary, ConfirmAgentTemplateFacts, OpenAgentTemplateJourney, RestoreAgentTemplateJourney,
} from '../../tasks/agent-templates.task.js';

test('Agent模板库真实全目录、分类搜索与网格列表一致，双运行时预览取消重开且原生目录会话路由保持', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenAgentTemplateJourney(), BrowseAgentTemplateLibrary());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreAgentTemplateJourney(), ConfirmAgentTemplateFacts()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Agent template library failed; original and independent cleanup failures are retained');
});

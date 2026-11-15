import { test } from '../../fixtures/serenity.js';
import {
  BrowsePeerAgentDrafts, ConfirmAgentDraftFacts, OpenAgentDraftJourney, RestoreAgentDraftJourney,
} from '../../tasks/agent-drafts.task.js';

test('双运行时Agent创建草稿校验空白与重名、模型及头像风格换批，取消重开不残留且原生目录会话路由不变', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenAgentDraftJourney(), BrowsePeerAgentDrafts());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreAgentDraftJourney(), ConfirmAgentDraftFacts()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Agent create drafts failed; original and independent cleanup failures are retained');
});

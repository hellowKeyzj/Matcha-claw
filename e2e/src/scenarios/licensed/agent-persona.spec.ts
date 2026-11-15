import { test } from '../../fixtures/serenity.js';
import {
  BrowsePeerAgentPersona, ConfirmAgentPersonaFacts, OpenAgentPersonaJourney, RestoreAgentPersonaJourney,
} from '../../tasks/agent-persona.task.js';

test('双运行时Agent人设四文件完整只读查看、切换与重开重载保持，关闭不改原生文件目录会话及默认模型', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenAgentPersonaJourney(), BrowsePeerAgentPersona());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreAgentPersonaJourney(), ConfirmAgentPersonaFacts()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Agent persona viewing failed; original and independent cleanup failures are retained');
});

import { test } from '../../fixtures/serenity.js';
import {
  ConfirmAgentImportFacts, OpenAgentImportRejections, RejectInvalidPeerAgentImports, RestoreAgentImportPresentation,
} from '../../tasks/agent-import-rejections.task.js';

test('双运行时Agent导入通过真实文件选择拒绝错误schema、版本及空名称，Matcha另拒绝技能配置且原生事实不变', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenAgentImportRejections(), RejectInvalidPeerAgentImports());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreAgentImportPresentation(), ConfirmAgentImportFacts()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Agent import rejection failed; original and independent restoration failures are retained');
});

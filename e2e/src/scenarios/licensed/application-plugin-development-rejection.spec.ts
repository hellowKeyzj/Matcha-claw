import { test } from '../../fixtures/serenity.js';
import { CloseDevelopmentPreviewList, CloseOwnedDevelopmentPreview, ReleaseDevelopmentPreview, RestoreDevelopmentPreviewWorkspace, VerifyRejectedDevelopmentUpdate } from '../../tasks/application-plugin-development-preview.task.js';

test('插件开发新包缺少入口时，工作区保留原预览及其交互状态，关闭重开仍可使用', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(VerifyRejectedDevelopmentUpdate());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedDevelopmentPreview(), CloseDevelopmentPreviewList(), RestoreDevelopmentPreviewWorkspace(), ReleaseDevelopmentPreview()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Development update rejection and independent cleanup failures are retained');
});

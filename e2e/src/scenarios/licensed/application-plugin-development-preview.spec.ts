import { test } from '../../fixtures/serenity.js';
import { BrowseApplicationDevelopmentPreview, CloseDevelopmentPreviewList, CloseOwnedDevelopmentPreview, ReleaseDevelopmentPreview, RestoreDevelopmentPreviewWorkspace } from '../../tasks/application-plugin-development-preview.task.js';

test('从工作区打开实际插件开发实例，保持同一页签更新，关闭重开后仍是最新版且不安装插件', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(BrowseApplicationDevelopmentPreview());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedDevelopmentPreview(), CloseDevelopmentPreviewList(), RestoreDevelopmentPreviewWorkspace(), ReleaseDevelopmentPreview()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Development preview failed; original and independent cleanup failures are retained');
});

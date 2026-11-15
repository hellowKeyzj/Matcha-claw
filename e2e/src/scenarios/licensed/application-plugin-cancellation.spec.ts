import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { ApplicationPluginCatalogUnchanged, ApplicationPluginSurface } from '../../questions/application-plugin.question.js';
import {
  CancelApplicationPluginDisableAndUninstall, CancelApplicationPluginImport, DeleteOwnedApplicationPlugin,
  ImportApplicationPlugin, OpenApplicationPlugins, RejectInvalidApplicationPlugin, ReleaseApplicationPluginFixture, RestoreApplicationPluginUi,
} from '../../tasks/application-plugin.task.js';

test('应用插件拒绝无效包，首次导入及停用卸载可取消，取消后完整目录与版本不变且原应用可用', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenApplicationPlugins(), RejectInvalidApplicationPlugin(), CancelApplicationPluginImport(),
      ImportApplicationPlugin(), CancelApplicationPluginDisableAndUninstall(),
      Ensure.that(ApplicationPluginCatalogUnchanged(), equals(true)),
      Ensure.that(ApplicationPluginSurface(), equals({ version: '1.0.0', clicks: 1 })), DeleteOwnedApplicationPlugin(),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DeleteOwnedApplicationPlugin(), RestoreApplicationPluginUi(), ReleaseApplicationPluginFixture()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Application plugin cancellation failed; original and cleanup failures are retained');
});

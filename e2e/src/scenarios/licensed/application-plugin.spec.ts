import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { ApplicationPluginState, ApplicationPluginSurface } from '../../questions/application-plugin.question.js';
import {
  DeleteOwnedApplicationPlugin, ExerciseApplicationPlugin, ImportApplicationPlugin, OpenApplicationPlugins,
  ReloadApplicationPlugin, ReleaseApplicationPluginFixture, RestoreApplicationPluginUi, RollbackApplicationPlugin,
  ToggleApplicationPlugin, UpdateApplicationPlugin,
} from '../../tasks/application-plugin.task.js';

test('应用插件经真实 ZIP 导入，页面可操作，停用启用及重载保持同版，最终精确卸载且保留其他插件', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenApplicationPlugins(), ImportApplicationPlugin(),
      Ensure.that(ApplicationPluginState(), equals({ installed: true, enabled: true })),
      ExerciseApplicationPlugin(),
      Ensure.that(ApplicationPluginSurface(), equals({ version: '1.0.0', clicks: 1 })),
      ToggleApplicationPlugin(), ReloadApplicationPlugin(),
      Ensure.that(ApplicationPluginSurface(), equals({ version: '1.0.0', clicks: 1 })),
      DeleteOwnedApplicationPlugin(),
      Ensure.that(ApplicationPluginState(), equals({ installed: false, enabled: false })),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DeleteOwnedApplicationPlugin(), RestoreApplicationPluginUi(), ReleaseApplicationPluginFixture()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Application plugin lifecycle failed; original and cleanup failures are retained');
});

test('应用插件更新与恢复均可取消，确认更新后运行新版，重载后精确恢复原版且不能反向回滚', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenApplicationPlugins(), ImportApplicationPlugin(),
      UpdateApplicationPlugin(), ExerciseApplicationPlugin('1.1.0'),
      Ensure.that(ApplicationPluginSurface(), equals({ version: '1.1.0', clicks: 1 })),
      ReloadApplicationPlugin('1.1.0'),
      Ensure.that(ApplicationPluginSurface(), equals({ version: '1.1.0', clicks: 1 })),
      RollbackApplicationPlugin(), ReloadApplicationPlugin(),
      Ensure.that(ApplicationPluginSurface(), equals({ version: '1.0.0', clicks: 1 })),
      DeleteOwnedApplicationPlugin(),
      Ensure.that(ApplicationPluginState(), equals({ installed: false, enabled: false })),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DeleteOwnedApplicationPlugin(), RestoreApplicationPluginUi(), ReleaseApplicationPluginFixture()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Application plugin update and rollback failed; original and cleanup failures are retained');
});

import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { NativePluginCatalogUnchanged } from '../../questions/native-plugins.question.js';
import { BrowseMatchaPluginCatalog, BrowseNativePluginCatalog, ConfirmNativePluginsUnchanged, OpenNativePlugins, ReloadNativePluginCatalog, RestoreNativePluginUi } from '../../tasks/native-plugins.task.js';
import { EnterChat } from '../../tasks/chat.task.js';

test('双运行时原生插件页展示精确目录、搜索筛选、列表详情与重载，Matcha保持原生Agent范围且不修改配置', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenNativePlugins(), BrowseNativePluginCatalog(), BrowseMatchaPluginCatalog(), ReloadNativePluginCatalog(),
      Ensure.that(NativePluginCatalogUnchanged(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreNativePluginUi(), ConfirmNativePluginsUnchanged(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Native plugin browsing failed; original and cleanup failures are retained');
});

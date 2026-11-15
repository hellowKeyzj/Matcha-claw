import { test } from '../../fixtures/serenity.js';
import {
  BrowseInstalledApplicationPlugins, ConfirmApplicationPluginBrowseUnchanged, OpenApplicationPluginBrowse,
  RestoreApplicationPluginBrowse, RestoreApplicationPluginUi,
} from '../../tasks/application-plugin.task.js';

test('应用目录按真实名称、ID与描述检索，详情与原生完整目录一致，返回及清除空结果恢复筛选和焦点且不改插件', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenApplicationPluginBrowse(), BrowseInstalledApplicationPlugins());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreApplicationPluginBrowse(), ConfirmApplicationPluginBrowseUnchanged(), RestoreApplicationPluginUi()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Application browsing failed; original and independent restoration failures are retained');
});

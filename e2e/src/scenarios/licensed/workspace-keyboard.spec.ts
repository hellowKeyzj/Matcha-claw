import { test } from '../../fixtures/serenity.js';
import { DeleteOwnedApplicationPlugin, ReleaseApplicationPluginFixture, RestoreApplicationPluginUi } from '../../tasks/application-plugin.task.js';
import { CycleWorkspaceTabsWithKeyboard, RestoreWorkspaceKeyboardDraft } from '../../tasks/workspace-keyboard.task.js';
import { OpenWorkspaceTabsJourney, ReleaseWorkspaceTabs, RestoreWorkspaceTabs } from '../../tasks/workspace-tabs.task.js';

test('工作区主区页签支持Home和End及左右键循环切换，焦点跟随选择且未发送草稿和应用计数不丢', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenWorkspaceTabsJourney(), CycleWorkspaceTabsWithKeyboard(), RestoreWorkspaceKeyboardDraft(), RestoreWorkspaceTabs());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreWorkspaceKeyboardDraft(), RestoreWorkspaceTabs(), ReleaseWorkspaceTabs(), DeleteOwnedApplicationPlugin(), RestoreApplicationPluginUi(), ReleaseApplicationPluginFixture()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace keyboard navigation failed; original and cleanup failures are retained');
});

import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { WorkspaceTabsMatch, WorkspaceTabsRestored } from '../../questions/workspace-tabs.question.js';
import { DeleteOwnedApplicationPlugin, ReleaseApplicationPluginFixture, RestoreApplicationPluginUi } from '../../tasks/application-plugin.task.js';
import { MoveWorkspaceTabAcrossPanes, OpenWorkspaceTabsJourney, ReleaseWorkspaceTabs, RestoreWorkspaceTabs, ToggleWorkspaceVisibility } from '../../tasks/workspace-tabs.task.js';

test('工作区页签可用快捷键在主区和侧区移动，全屏及收起重开保留原页面状态，最后恢复原工作区', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenWorkspaceTabsJourney(), MoveWorkspaceTabAcrossPanes(), ToggleWorkspaceVisibility(),
      Ensure.that(WorkspaceTabsMatch(), equals(true)), RestoreWorkspaceTabs(), Ensure.that(WorkspaceTabsRestored(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreWorkspaceTabs(), ReleaseWorkspaceTabs(), DeleteOwnedApplicationPlugin(), RestoreApplicationPluginUi(), ReleaseApplicationPluginFixture()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace tabs failed; original and cleanup failures are retained');
});

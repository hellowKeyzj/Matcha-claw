import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait } from '@serenity-js/core';
import { Click, Press, isVisible } from '@serenity-js/web';
import { RememberApplicationPluginCatalog } from '../interactions/application-plugin.interaction.js';
import { ConfirmWorkspaceTabsRestored, ObserveWorkspaceApplication, ReleaseWorkspaceTabObservation, RememberWorkspaceTabs, UseWorkspaceApplication } from '../interactions/workspace-tabs.interaction.js';
import { ApplicationPluginPage } from '../pages/application-plugin.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { OwnedMainTabCount, OwnedMainTabIsActive, OwnedSideTabCount, OwnedSideTabIsActive, OwnedWorkspaceFrameCount, OwnedWorkspaceTab, OwnedWorkspaceTabCount, WorkspaceTabsApplicationWasSaved, WorkspaceTabsBaseline, WorkspaceTabsWasSaved } from '../questions/workspace-tabs.question.js';
import { ImportApplicationPlugin, OpenApplicationPlugins } from './application-plugin.task.js';
import { EnterChat } from './chat.task.js';

export const OpenWorkspaceTabsJourney = () => Task.where('#actor imports one owned application and opens it in the existing Chat workspace',
  EnterChat(), RememberWorkspaceTabs(), OpenApplicationPlugins('both'), ImportApplicationPlugin(), RememberApplicationPluginCatalog(),
  Click.on(ApplicationPluginPage.open), Wait.until(OwnedSideTabCount(), equals(1)),
  Ensure.that(OwnedSideTabIsActive(), equals('true')), UseWorkspaceApplication(), ObserveWorkspaceApplication('side'),
);
export const MoveWorkspaceTabAcrossPanes = () => Task.where('#actor moves the active tab to the main pane and back with the documented keyboard shortcuts',
  Click.on(WorkspaceTabsPage.sideTab(OwnedWorkspaceTab())), Press.the('Alt', 'Shift', 'ArrowLeft'),
  Wait.until(OwnedMainTabCount(), equals(1)), Ensure.that(OwnedSideTabCount(), equals(0)),
  Ensure.that(OwnedMainTabIsActive(), equals('true')), Ensure.that(OwnedWorkspaceFrameCount(), equals(1)), ObserveWorkspaceApplication('main'),
  Click.on(WorkspaceTabsPage.mainTab(OwnedWorkspaceTab())), Press.the('Alt', 'Shift', 'ArrowRight'),
  Wait.until(OwnedSideTabCount(), equals(1)), Ensure.that(OwnedMainTabCount(), equals(0)),
  Ensure.that(OwnedSideTabIsActive(), equals('true')), Ensure.that(OwnedWorkspaceFrameCount(), equals(1)), ObserveWorkspaceApplication('side'),
);
export const ToggleWorkspaceVisibility = () => Task.where('#actor enters full screen, restores it, hides and reopens the same live page without losing its counter',
  Click.on(WorkspaceTabsPage.fullscreen), Wait.until(WorkspaceTabsPage.restore, isVisible()), ObserveWorkspaceApplication('side'),
  Click.on(WorkspaceTabsPage.restore), Wait.until(WorkspaceTabsPage.fullscreen, isVisible()), ObserveWorkspaceApplication('side'),
  Click.on(WorkspaceTabsPage.hide), Wait.until(WorkspaceTabsPage.open, isVisible()),
  Ensure.that(OwnedWorkspaceTabCount(), equals(1)), Ensure.that(OwnedWorkspaceFrameCount(), equals(1)), ObserveWorkspaceApplication('hidden'),
  Click.on(WorkspaceTabsPage.open), Wait.until(WorkspaceTabsPage.hide, isVisible()),
  Ensure.that(OwnedSideTabIsActive(), equals('true')), ObserveWorkspaceApplication('side'),
);
export const ReleaseWorkspaceTabs = () => Task.where('#actor releases their original workspace iframe observation', ReleaseWorkspaceTabObservation());

export const RestoreWorkspaceTabs = () => Task.where('#actor closes only their own tab and restores the original empty workspace visibility',
  Check.whether(WorkspaceTabsWasSaved(), equals(true)).andIfSo(
    Check.whether(WorkspaceTabsPage.host, isVisible()).andIfSo().otherwise(EnterChat()),
    Check.whether(WorkspaceTabsApplicationWasSaved(), equals(true)).andIfSo(
      Check.whether(OwnedWorkspaceTabCount(), equals(0)).andIfSo().otherwise(
        Check.whether(WorkspaceTabsPage.restore, isVisible()).andIfSo(Click.on(WorkspaceTabsPage.restore)),
        Check.whether(OwnedMainTabCount(), equals(1)).andIfSo(
          Click.on(WorkspaceTabsPage.mainTab(OwnedWorkspaceTab())), Press.the('Alt', 'Shift', 'ArrowRight'), Wait.until(OwnedSideTabCount(), equals(1)),
        ),
        Check.whether(WorkspaceTabsPage.open, isVisible()).andIfSo(Click.on(WorkspaceTabsPage.open)),
        Click.on(WorkspaceTabsPage.closeSideTab(OwnedWorkspaceTab())), Wait.until(OwnedWorkspaceTabCount(), equals(0)),
        Ensure.that(OwnedWorkspaceFrameCount(), equals(0)),
      ),
    ),
    Check.whether(WorkspaceTabsBaseline().open, equals(true)).andIfSo(
      Check.whether(WorkspaceTabsPage.open, isVisible()).andIfSo(Click.on(WorkspaceTabsPage.open)),
      Wait.until(WorkspaceTabsPage.hide, isVisible()),
    ).otherwise(
      Check.whether(WorkspaceTabsPage.hide, isVisible()).andIfSo(Click.on(WorkspaceTabsPage.hide)),
      Wait.until(WorkspaceTabsPage.open, isVisible()),
    ),
    ConfirmWorkspaceTabsRestored(),
  ),
);

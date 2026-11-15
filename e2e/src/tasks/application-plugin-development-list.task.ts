import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, isEnabled, isVisible } from '@serenity-js/web';
import { BeginApplicationDevelopmentList, ObserveApplicationDevelopmentList, RefreshApplicationDevelopmentList } from '../interactions/application-plugin.interaction.js';
import { RememberWorkspaceTabs } from '../interactions/workspace-tabs.interaction.js';
import { ApplicationDevelopmentListPage as DevelopmentList } from '../pages/application-plugin-development-list.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { DevelopmentListActionTime, DevelopmentListHasBaseline, DevelopmentListIsEmpty, DevelopmentListView } from '../questions/application-plugin-development-list.question.js';
import { ChatInputValue } from '../questions/chat.question.js';
import { EnterChat } from './chat.task.js';
import { RestoreWorkspaceTabs } from './workspace-tabs.task.js';

const RecordDevelopmentList = (phase: 'opened' | 'refreshed' | 'reopened') => Task.where(`#actor verifies the real empty ${phase} development list`,
  Wait.upTo(Duration.ofSeconds(25)).until(DevelopmentList.refresh, isEnabled()), Wait.until(DevelopmentListIsEmpty(), equals(true)),
  Ensure.that(Attribute.called('aria-selected').of(DevelopmentList.tab), equals('true')),
  Ensure.that(DevelopmentList.alerts.count(), equals(0)), Ensure.that(DevelopmentList.rows.count(), equals(0)), Ensure.that(DevelopmentList.frames.count(), equals(0)),
  Ensure.that(ChatInputValue(), equals('')), notes().set('applicationDevelopmentListView', DevelopmentListView()), ObserveApplicationDevelopmentList(phase),
);

const OpenDevelopmentList = (phase: 'opened' | 'reopened') => Task.where('#actor opens the development preview list through the workspace launcher',
  Wait.until(DevelopmentList.launcher, isVisible()), notes().set('applicationDevelopmentListStartedAt', DevelopmentListActionTime()),
  Click.on(DevelopmentList.launcher), Wait.until(DevelopmentList.tabs.count(), equals(1)), RecordDevelopmentList(phase),
);

export const CloseApplicationDevelopmentList = () => Task.where('#actor closes only the development preview list opened by this scenario',
  Check.whether(DevelopmentListHasBaseline(), equals(true)).andIfSo(
    Check.whether(DevelopmentList.tabs.count(), equals(1)).andIfSo(Click.on(DevelopmentList.close)),
    Wait.until(DevelopmentList.tabs.count(), equals(0)),
  ),
);

export const BrowseApplicationDevelopmentList = () => Task.where('#actor opens, refreshes and reopens the actual development preview recovery list',
  EnterChat(), RememberWorkspaceTabs(), Ensure.that(ChatInputValue(), equals('')), BeginApplicationDevelopmentList(),
  Check.whether(WorkspaceTabsPage.open, isVisible()).andIfSo(Click.on(WorkspaceTabsPage.open)), Wait.until(WorkspaceTabsPage.hide, isVisible()),
  OpenDevelopmentList('opened'), notes().set('applicationDevelopmentListStartedAt', DevelopmentListActionTime()), RefreshApplicationDevelopmentList(), RecordDevelopmentList('refreshed'),
  CloseApplicationDevelopmentList(), OpenDevelopmentList('reopened'),
);

export const RestoreApplicationDevelopmentWorkspace = () => RestoreWorkspaceTabs();
export const ConfirmApplicationDevelopmentListUnchanged = () => Task.where('#actor independently verifies both application inventories after the UI is restored',
  Check.whether(DevelopmentListHasBaseline(), equals(true)).andIfSo(ObserveApplicationDevelopmentList('restored')),
);

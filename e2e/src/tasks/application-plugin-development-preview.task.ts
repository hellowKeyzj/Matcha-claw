import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, isEnabled, isVisible } from '@serenity-js/web';
import { ObserveApplicationDevelopmentPreview, PrepareApplicationDevelopmentPreview, StopApplicationDevelopmentPreview, SubmitIncompleteDevelopmentPackage } from '../interactions/application-plugin.interaction.js';
import { RememberWorkspaceTabs } from '../interactions/workspace-tabs.interaction.js';
import { ApplicationDevelopmentListPage as DevelopmentList } from '../pages/application-plugin-development-list.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { DevelopmentListActionTime } from '../questions/application-plugin-development-list.question.js';
import { DevelopmentPreviewFrameCount, DevelopmentPreviewInstance, DevelopmentPreviewTab, DevelopmentPreviewWasPrepared } from '../questions/application-plugin-development-preview.question.js';
import { ChatInputValue } from '../questions/chat.question.js';
import { WorkspaceTabsWasSaved } from '../questions/workspace-tabs.question.js';
import { EnterChat } from './chat.task.js';
import { RestoreWorkspaceTabs } from './workspace-tabs.task.js';

const MarkPreviewAction = () => notes().set('applicationDevelopmentPreviewStartedAt', DevelopmentListActionTime());
const VerifyPreviewTab = () => Task.where('#actor verifies the same owned development tab is selected',
  Wait.until(WorkspaceTabsPage.tabs(DevelopmentPreviewTab()).count(), equals(1)),
  Wait.until(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(DevelopmentPreviewTab())), equals('true')),
  Ensure.that(ChatInputValue(), equals('')),
);
const OpenOwnedPreview = (phase: 'opened' | 'reopened') => Task.where('#actor opens the exact active development from the real recovery list',
  Wait.upTo(Duration.ofSeconds(25)).until(DevelopmentList.refresh, isEnabled()), Ensure.that(DevelopmentList.alerts.count(), equals(0)),
  MarkPreviewAction(), Click.on(DevelopmentList.instance(DevelopmentPreviewInstance())), VerifyPreviewTab(), ObserveApplicationDevelopmentPreview(phase),
);

export const CloseOwnedDevelopmentPreview = () => Task.where('#actor closes only the owned preview tab and confirms that its frame is gone',
  Check.whether(DevelopmentPreviewWasPrepared(), equals(true)).andIfSo(
    Check.whether(WorkspaceTabsPage.tabs(DevelopmentPreviewTab()).count(), equals(1)).andIfSo(Click.on(WorkspaceTabsPage.closeSideTab(DevelopmentPreviewTab()))),
    Wait.until(WorkspaceTabsPage.tabs(DevelopmentPreviewTab()).count(), equals(0)), Wait.until(DevelopmentPreviewFrameCount(), equals(0)),
  ),
);
const OpenInitialDevelopmentPreview = () => Task.where('#actor opens the initial owned development revision from the workspace',
  EnterChat(), RememberWorkspaceTabs(), Ensure.that(ChatInputValue(), equals('')), PrepareApplicationDevelopmentPreview('1.0.0'),
  Check.whether(WorkspaceTabsPage.open, isVisible()).andIfSo(Click.on(WorkspaceTabsPage.open)), Wait.until(WorkspaceTabsPage.hide, isVisible()),
  Click.on(DevelopmentList.launcher), Wait.until(Attribute.called('aria-selected').of(DevelopmentList.tab), equals('true')), OpenOwnedPreview('opened'),
);
const ReopenDevelopmentPreview = () => Task.where('#actor closes the owned page and opens it again from the restored list',
  CloseOwnedDevelopmentPreview(), Wait.until(Attribute.called('aria-selected').of(DevelopmentList.tab), equals('true')), OpenOwnedPreview('reopened'),
);
export const BrowseApplicationDevelopmentPreview = () => Task.where('#actor previews and hot-updates one real uninstalled application in the existing workspace',
  OpenInitialDevelopmentPreview(), MarkPreviewAction(), PrepareApplicationDevelopmentPreview('1.1.0'), VerifyPreviewTab(), ObserveApplicationDevelopmentPreview('updated'),
  ReopenDevelopmentPreview(),
);
export const VerifyRejectedDevelopmentUpdate = () => Task.where('#actor keeps using the initial owned preview after the incomplete update is rejected and reopens that version',
  OpenInitialDevelopmentPreview(), MarkPreviewAction(), SubmitIncompleteDevelopmentPackage(), VerifyPreviewTab(), ReopenDevelopmentPreview(),
);
export const CloseDevelopmentPreviewList = () => Task.where('#actor closes the recovery list opened for this preview',
  Check.whether(WorkspaceTabsWasSaved(), equals(true)).andIfSo(
    Check.whether(DevelopmentList.tabs.count(), equals(1)).andIfSo(Click.on(DevelopmentList.close)),
    Wait.until(DevelopmentList.tabs.count(), equals(0)),
  ),
);
export const RestoreDevelopmentPreviewWorkspace = () => RestoreWorkspaceTabs();
export const ReleaseDevelopmentPreview = () => Task.where('#actor releases only the native development instance owned by this scenario', StopApplicationDevelopmentPreview());

import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Navigate, Press, Text, Value, isEnabled, isVisible } from '@serenity-js/web';
import {
  ArmApplicationPlugin, AttachApplicationPlugin, AttachInvalidApplicationPlugin, BeginApplicationPluginBrowse, CheckApplicationPluginCleanup, ConfirmApplicationPlugin,
  BeginApplicationPluginAuthoring, ClearApplicationPluginDraft, ConfirmApplicationPluginCatalogUnchanged, FinishApplicationPluginBrowse,
  ObserveApplicationPluginDraft, PrepareApplicationPlugin, PrepareApplicationPluginUpdate, RecordApplicationPluginBrowse, RememberApplicationPluginCatalog,
  ReleaseApplicationPlugin, UseApplicationPlugin,
} from '../interactions/application-plugin.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { ApplicationPluginPage } from '../pages/application-plugin.page.js';
import { AttachmentRemovalPage } from '../pages/attachment-removal.page.js';
import { ChatPage } from '../pages/chat.page.js';
import {
  ApplicationPluginAuthoringDraft, ApplicationPluginAuthoringWasPrepared, ApplicationPluginBrowseIdentity, ApplicationPluginBrowseObservation, ApplicationPluginBrowseWasPrepared,
  ApplicationPluginCleanupRequired, ApplicationPluginDetailMatches, ApplicationPluginIdentity, ApplicationPluginInvalidPackageMessage,
  ApplicationPluginReplacementMatches, ApplicationPluginRollbackTargetMatches,
  ApplicationPluginSidebarIsCollapsed, ApplicationPluginSidebarWasCollapsed, ApplicationPluginSidebarWasSaved,
} from '../questions/application-plugin.question.js';
import { ChatInputValue, ChatIsVisible } from '../questions/chat.question.js';
import { ChatModelIsReady } from '../questions/chat-model.question.js';
import { EnterChat } from './chat.task.js';

const CloseApplicationPluginMenu = () => Task.where('#actor dismisses an open modal menu with Escape before navigating',
  Check.whether(ApplicationPluginPage.menus.count(), equals(0)).andIfSo().otherwise(
    Press.the('Escape'),
    Wait.until(ApplicationPluginPage.menus.count(), equals(0)),
  ),
);

const GoToApplications = () => Task.where('#actor enters Applications through the real navigation',
  CloseApplicationPluginMenu(),
  EnterChat(),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(ApplicationPluginPage.navigation),
  Wait.upTo(Duration.ofSeconds(45)).until(ApplicationPluginPage.add, isEnabled()),
);

export const StageApplicationPluginDraft = () => Task.where('#actor uses the Applications menu to add a creation prompt to the same unsent Chat draft',
  EnterChat(), Wait.upTo(Duration.ofSeconds(45)).until(ChatModelIsReady(), equals(true)),
  Ensure.that(AttachmentRemovalPage.attachments.count(), equals(0)), Ensure.that(AttachmentRemovalPage.dialogs.count(), equals(0)),
  notes().set('applicationPluginSidebarCollapsed', ApplicationPluginSidebarIsCollapsed()), BeginApplicationPluginAuthoring(),
  Enter.theValue(ApplicationPluginAuthoringDraft()).into(ChatPage.input), Ensure.that(ChatInputValue(), equals(ApplicationPluginAuthoringDraft())),
  GoToApplications(), Click.on(ApplicationPluginPage.add), Wait.until(ApplicationPluginPage.menus.count(), equals(1)),
  Click.on(ApplicationPluginPage.make), Wait.until(ApplicationPluginPage.menus.count(), equals(0)),
  Wait.upTo(Duration.ofSeconds(45)).until(ChatIsVisible(), equals(true)), ObserveApplicationPluginDraft('staged'),
);

export const RestoreApplicationPluginDraft = () => Task.where('#actor clears only the owned unsent draft even if the Applications action failed',
  Check.whether(ApplicationPluginAuthoringWasPrepared(), equals(true)).andIfSo(
    CloseApplicationPluginMenu(), EnterChat(), ClearApplicationPluginDraft(), Wait.until(ChatInputValue(), equals('')),
  ),
);
export const ConfirmApplicationPluginDraftRestored = () => Task.where('#actor checks that cleanup preserved the original Chat and both application inventories',
  Check.whether(ApplicationPluginAuthoringWasPrepared(), equals(true)).andIfSo(ObserveApplicationPluginDraft('restored')),
);

const RecordApplicationBrowse = (phase: 'list' | 'id' | 'name' | 'description' | 'detail' | 'back' | 'absent' | 'cleared') => Task.where(`#actor records the ${phase} read-only application state`,
  notes().set('applicationPluginBrowseUi', ApplicationPluginBrowseObservation(phase === 'detail')), RecordApplicationPluginBrowse(phase),
);

export const OpenApplicationPluginBrowse = () => Task.where('#actor opens the installed application list without preparing a package',
  EnterChat(), notes().set('applicationPluginSidebarCollapsed', ApplicationPluginSidebarIsCollapsed()), GoToApplications(),
  BeginApplicationPluginBrowse(), Clear.theValueOf(ApplicationPluginPage.search), RecordApplicationBrowse('list'),
);

const SearchApplicationPluginBrowse = (field: 'id' | 'name' | 'description') => Task.where(`#actor searches installed applications by ${field}`,
  Clear.theValueOf(ApplicationPluginPage.search), Enter.theValue(ApplicationPluginBrowseIdentity().queries[field]).into(ApplicationPluginPage.search),
  Wait.until(ApplicationPluginPage.named(ApplicationPluginBrowseIdentity().name).count(), equals(1)), RecordApplicationBrowse(field),
);

export const BrowseInstalledApplicationPlugins = () => Task.where('#actor searches real names, IDs and descriptions, reads exact details, returns and clears a no-match query',
  SearchApplicationPluginBrowse('id'), SearchApplicationPluginBrowse('name'), SearchApplicationPluginBrowse('description'),
  Click.on(ApplicationPluginPage.plugin(ApplicationPluginBrowseIdentity().name)),
  Wait.until(Text.of(ApplicationPluginPage.detailId), equals(ApplicationPluginBrowseIdentity().id)), RecordApplicationBrowse('detail'),
  Click.on(ApplicationPluginPage.back), Wait.until(ApplicationPluginPage.search, isVisible()), RecordApplicationBrowse('back'),
  Clear.theValueOf(ApplicationPluginPage.search), Enter.theValue(ApplicationPluginBrowseIdentity().queries.absent).into(ApplicationPluginPage.search),
  Wait.until(ApplicationPluginPage.noMatches.count(), equals(1)), Ensure.that(ApplicationPluginPage.items.count(), equals(0)), RecordApplicationBrowse('absent'),
  Click.on(ApplicationPluginPage.clearSearch), Wait.until(ApplicationPluginPage.noMatches.count(), equals(0)), RecordApplicationBrowse('cleared'),
);

export const RestoreApplicationPluginBrowse = () => Task.where('#actor restores only the original plugin search and verifies the full catalog was untouched',
  Check.whether(ApplicationPluginBrowseWasPrepared(), equals(true)).andIfSo(
    Check.whether(ApplicationPluginPage.back, isVisible()).andIfSo(Click.on(ApplicationPluginPage.back)),
    Wait.until(ApplicationPluginPage.search, isVisible()), Clear.theValueOf(ApplicationPluginPage.search),
    Enter.theValue(ApplicationPluginBrowseIdentity().originalQuery).into(ApplicationPluginPage.search),
    Ensure.that(Value.of(ApplicationPluginPage.search), equals(ApplicationPluginBrowseIdentity().originalQuery)),
  ),
);

export const ConfirmApplicationPluginBrowseUnchanged = () => Task.where('#actor checks the original native application catalog independently of UI restoration', FinishApplicationPluginBrowse());

export const OpenApplicationPlugins = (placement: 'page' | 'both' = 'page') => Task.where('#actor enters the application plugin list and prepares one exclusive package',
  EnterChat(),
  notes().set('applicationPluginSidebarCollapsed', ApplicationPluginSidebarIsCollapsed()),
  GoToApplications(),
  PrepareApplicationPlugin(placement),
);

export const RejectInvalidApplicationPlugin = () => Task.where('#actor sees a malformed ZIP rejected without entering confirmation or changing any installed plugin',
  RememberApplicationPluginCatalog(), AttachInvalidApplicationPlugin(),
  Wait.upTo(Duration.ofSeconds(45)).until(ApplicationPluginInvalidPackageMessage(), equals(true)),
  Wait.until(ApplicationPluginPage.add, isEnabled()),
  Ensure.that(ApplicationPluginPage.confirmations.count(), equals(0)), ConfirmApplicationPluginCatalogUnchanged(),
);

export const CancelApplicationPluginImport = () => Task.where('#actor cancels a valid first import after checking its exact package identity',
  AttachApplicationPlugin(), Wait.until(ApplicationPluginPage.import, isEnabled()),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationName), equals(ApplicationPluginIdentity().name)),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationId), equals(ApplicationPluginIdentity().id)),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationVersion), equals('v1.0.0')),
  Click.on(ApplicationPluginPage.cancel), Wait.until(ApplicationPluginPage.confirmations.count(), equals(0)),
  Wait.until(ApplicationPluginPage.refresh, isEnabled()), Ensure.that(ApplicationPluginPage.errors.count(), equals(0)),
  Ensure.that(ApplicationPluginPage.named(ApplicationPluginIdentity().name).count(), equals(0)), ConfirmApplicationPluginCatalogUnchanged(),
);

export const CancelApplicationPluginDisableAndUninstall = () => Task.where('#actor cancels disablement and uninstallation and keeps the exact enabled application usable',
  RememberApplicationPluginCatalog(), Click.on(ApplicationPluginPage.enabled), Wait.until(ApplicationPluginPage.confirmDisable, isEnabled()),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationId), equals(ApplicationPluginIdentity().id)),
  Click.on(ApplicationPluginPage.cancel), Wait.until(ApplicationPluginPage.confirmations.count(), equals(0)),
  Wait.until(ApplicationPluginDetailMatches(true), equals(true)), ConfirmApplicationPluginCatalogUnchanged(),
  Click.on(ApplicationPluginPage.more), Click.on(ApplicationPluginPage.uninstall), Wait.until(ApplicationPluginPage.confirmUninstall, isEnabled()),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationId), equals(ApplicationPluginIdentity().id)),
  Click.on(ApplicationPluginPage.cancel), Wait.until(ApplicationPluginPage.confirmations.count(), equals(0)),
  Wait.until(ApplicationPluginDetailMatches(true), equals(true)), ConfirmApplicationPluginCatalogUnchanged(),
  ExerciseApplicationPlugin(), ConfirmApplicationPluginCatalogUnchanged(),
);

export const ImportApplicationPlugin = () => Task.where('#actor uploads the owned ZIP, checks its identity and confirms the real manual import',
  AttachApplicationPlugin(),
  Wait.until(ApplicationPluginPage.import, isEnabled()),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationName), equals(ApplicationPluginIdentity().name)),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationId), equals(ApplicationPluginIdentity().id)),
  ArmApplicationPlugin('import'),
  Click.on(ApplicationPluginPage.import),
  Wait.upTo(Duration.ofSeconds(45)).until(ApplicationPluginPage.update, isEnabled()),
  Wait.until(ApplicationPluginDetailMatches(true), equals(true)),
  ConfirmApplicationPlugin(),
  Ensure.that(ApplicationPluginPage.errors.count(), equals(0)),
);

export const ExerciseApplicationPlugin = (version = '1.0.0') => Task.where('#actor opens the real standalone application, interacts with its iframe and closes its tab',
  Click.on(ApplicationPluginPage.open),
  UseApplicationPlugin(),
  Click.on(ApplicationPluginPage.closeApplication),
  Wait.until(ApplicationPluginPage.frames.count(), equals(0)),
  Wait.until(ApplicationPluginPage.refresh, isEnabled()),
  Click.on(ApplicationPluginPage.plugin(ApplicationPluginIdentity().name)),
  Wait.until(ApplicationPluginDetailMatches(true, version), equals(true)),
);

export const ToggleApplicationPlugin = () => Task.where('#actor confirms package disablement and reenables the same exact installed version',
  Click.on(ApplicationPluginPage.enabled),
  Wait.until(ApplicationPluginPage.confirmDisable, isEnabled()),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationId), equals(ApplicationPluginIdentity().id)),
  ArmApplicationPlugin('disable'),
  Click.on(ApplicationPluginPage.confirmDisable),
  Wait.until(ApplicationPluginPage.update, isEnabled()),
  Wait.until(ApplicationPluginDetailMatches(false), equals(true)),
  ConfirmApplicationPlugin(),
  Ensure.that(ApplicationPluginPage.open.isPresent(), equals(false)),
  ArmApplicationPlugin('enable'),
  Click.on(ApplicationPluginPage.enabled),
  Wait.until(ApplicationPluginDetailMatches(true), equals(true)),
  Wait.until(ApplicationPluginPage.update, isEnabled()),
  ConfirmApplicationPlugin(),
);

export const ReloadApplicationPlugin = (version = '1.0.0') => Task.where('#actor reloads the same Renderer and reopens the exact persisted plugin details',
  Navigate.reloadPage(),
  GoToApplications(),
  Clear.theValueOf(ApplicationPluginPage.search),
  Enter.theValue(ApplicationPluginIdentity().id).into(ApplicationPluginPage.search),
  Wait.until(ApplicationPluginPage.named(ApplicationPluginIdentity().name).count(), equals(1)),
  Click.on(ApplicationPluginPage.plugin(ApplicationPluginIdentity().name)),
  Wait.until(ApplicationPluginDetailMatches(true, version), equals(true)),
  ExerciseApplicationPlugin(version),
);

export const UpdateApplicationPlugin = () => Task.where('#actor inspects the replacement ZIP, cancels once without changing the original, then confirms the update',
  PrepareApplicationPluginUpdate(),
  AttachApplicationPlugin(),
  Wait.until(ApplicationPluginPage.update, isEnabled()),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationName), equals(ApplicationPluginIdentity().name)),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationId), equals(ApplicationPluginIdentity().id)),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationVersion), equals('v1.1.0')),
  Ensure.that(ApplicationPluginReplacementMatches(), equals(true)),
  Click.on(ApplicationPluginPage.cancel),
  Wait.until(ApplicationPluginPage.confirmations.count(), equals(0)),
  Wait.until(ApplicationPluginDetailMatches(true), equals(true)),
  CheckApplicationPluginCleanup(),
  ExerciseApplicationPlugin(),
  AttachApplicationPlugin(),
  Wait.until(ApplicationPluginPage.update, isEnabled()),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationId), equals(ApplicationPluginIdentity().id)),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationVersion), equals('v1.1.0')),
  ArmApplicationPlugin('update'),
  Click.on(ApplicationPluginPage.update),
  Wait.until(ApplicationPluginDetailMatches(true, '1.1.0'), equals(true)),
  Wait.until(ApplicationPluginPage.update, isEnabled()),
  ConfirmApplicationPlugin(),
  Ensure.that(ApplicationPluginPage.errors.count(), equals(0)),
);

export const RollbackApplicationPlugin = () => Task.where('#actor cancels a restore once, then restores exactly the retained original and removes the one-way restore option',
  Click.on(ApplicationPluginPage.more),
  Click.on(ApplicationPluginPage.restorePrevious),
  Wait.until(ApplicationPluginPage.confirmRollback, isEnabled()),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationId), equals(ApplicationPluginIdentity().id)),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationVersion), equals('v1.1.0')),
  Ensure.that(ApplicationPluginRollbackTargetMatches(), equals(true)),
  Click.on(ApplicationPluginPage.cancel),
  Wait.until(ApplicationPluginPage.confirmations.count(), equals(0)),
  Wait.until(ApplicationPluginDetailMatches(true, '1.1.0'), equals(true)),
  CheckApplicationPluginCleanup(),
  Click.on(ApplicationPluginPage.more),
  Click.on(ApplicationPluginPage.restorePrevious),
  Wait.until(ApplicationPluginPage.confirmRollback, isEnabled()),
  Ensure.that(Text.of(ApplicationPluginPage.confirmationId), equals(ApplicationPluginIdentity().id)),
  Ensure.that(ApplicationPluginRollbackTargetMatches(), equals(true)),
  ArmApplicationPlugin('rollback'),
  Click.on(ApplicationPluginPage.confirmRollback),
  Wait.until(ApplicationPluginDetailMatches(true), equals(true)),
  Wait.until(ApplicationPluginPage.update, isEnabled()),
  ConfirmApplicationPlugin(),
  Ensure.that(ApplicationPluginPage.errors.count(), equals(0)),
  Click.on(ApplicationPluginPage.more),
  Wait.until(ApplicationPluginPage.menus.count(), equals(1)),
  Wait.until(ApplicationPluginPage.uninstall, isEnabled()),
  Ensure.that(ApplicationPluginPage.rollbackOptions.count(), equals(0)),
  Press.the('Escape'),
  Wait.until(ApplicationPluginPage.menus.count(), equals(0)),
);

export const DeleteOwnedApplicationPlugin = () => Task.where('#actor uninstalls only a confirmed owned package and verifies the original installed list is restored',
  CheckApplicationPluginCleanup(),
  Check.whether(ApplicationPluginCleanupRequired(), equals(true)).andIfSo(
    GoToApplications(),
    Clear.theValueOf(ApplicationPluginPage.search),
    Enter.theValue(ApplicationPluginIdentity().id).into(ApplicationPluginPage.search),
    Wait.until(ApplicationPluginPage.named(ApplicationPluginIdentity().name).count(), equals(1)),
    Click.on(ApplicationPluginPage.plugin(ApplicationPluginIdentity().name)),
    Click.on(ApplicationPluginPage.more),
    Click.on(ApplicationPluginPage.uninstall),
    Wait.until(ApplicationPluginPage.confirmUninstall, isEnabled()),
    Ensure.that(Text.of(ApplicationPluginPage.confirmationId), equals(ApplicationPluginIdentity().id)),
    ArmApplicationPlugin('uninstall'),
    Click.on(ApplicationPluginPage.confirmUninstall),
    Wait.until(ApplicationPluginPage.refresh, isEnabled()),
    Wait.until(ApplicationPluginPage.named(ApplicationPluginIdentity().name).count(), equals(0)),
    ConfirmApplicationPlugin(),
  ),
);

export const ReleaseApplicationPluginFixture = () => Task.where('#actor releases the settled owned package fixture', ReleaseApplicationPlugin());

export const RestoreApplicationPluginUi = () => Task.where('#actor leaves the plugin list and restores the application sidebar',
  CloseApplicationPluginMenu(),
  Check.whether(ApplicationPluginPage.cancel, isVisible()).andIfSo(Click.on(ApplicationPluginPage.cancel)),
  EnterChat(),
  Check.whether(ApplicationPluginSidebarWasSaved(), equals(true)).andIfSo(
    Check.whether(ApplicationPluginSidebarWasCollapsed(), equals(true)).andIfSo(
      Check.whether(AccountPage.collapseSidebar, isVisible()).andIfSo(Click.on(AccountPage.collapseSidebar)),
    ),
  ),
);

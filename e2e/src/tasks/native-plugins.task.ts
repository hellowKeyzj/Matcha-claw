import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Clear, Click, Enter, Navigate, Select, Selected, Text, Value, isEnabled, isVisible } from '@serenity-js/web';
import { ConfirmNativePluginCatalogUnchanged, ObserveNativePlugins, ReadNativePluginCatalog } from '../interactions/native-plugins.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { AgentPage } from '../pages/agent.page.js';
import { NativePluginsPage } from '../pages/native-plugins.page.js';
import { OpenClawManagementIsAvailable, OpenClawManagementIsSelected } from '../questions/agent.question.js';
import {
  MatchaPluginCount, MatchaPluginTarget, NativePluginCatalogMatchesUi, NativePluginNoMatch, NativePluginObservation, NativePluginPeerNamesMatch,
  NativePluginSelectedRuntime, NativePluginSidebarCollapsed, NativePluginTarget,
  NativePluginTargetCount, NativePluginTargetMatchesUi, NativePluginUi, NativePluginUiState, NativePluginUiWasSaved,
} from '../questions/native-plugins.question.js';
import { EnterChat } from './chat.task.js';

const RecordPlugins = (phase: string) => Task.where(`#actor records ${phase} with exact native peer facts`,
  notes().set('nativePluginObservation', NativePluginObservation()), ObserveNativePlugins(phase),
);
const ResetPluginFilters = () => Task.where('#actor clears the current plugin search and status through normal controls',
  Clear.theValueOf(NativePluginsPage.search), Select.value('all').from(NativePluginsPage.statusFilter),
  Wait.until(Value.of(NativePluginsPage.search), equals('')), Wait.until(Selected.valueOf(NativePluginsPage.statusFilter), equals('all')),
);

export const OpenNativePlugins = () => Task.where('#actor opens the current OpenClaw plugin page and remembers its original UI and peer facts',
  EnterChat(),
  notes().set('nativePluginSidebarWasCollapsed', NativePluginSidebarCollapsed()),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(AgentPage.navigation),
  Wait.upTo(Duration.ofSeconds(45)).until(OpenClawManagementIsAvailable(), equals(true)),
  notes().set('nativePluginPreviousRuntime', NativePluginSelectedRuntime()),
  Check.whether(AgentPage.openClawRuntime, isVisible()).andIfSo(Click.on(AgentPage.openClawRuntime)),
  Wait.until(OpenClawManagementIsSelected(), equals(true)),
  Click.on(NativePluginsPage.navigation),
  Wait.until(NativePluginsPage.kindFilter, isVisible()),
  notes().set('nativePluginUi', NativePluginUiState()),
  ReadNativePluginCatalog(),
  Clear.theValueOf(NativePluginsPage.search),
  Select.value('all').from(NativePluginsPage.kindFilter),
  Select.value('all').from(NativePluginsPage.statusFilter),
  Click.on(NativePluginsPage.grid),
  Wait.upTo(Duration.ofSeconds(45)).until(NativePluginCatalogMatchesUi(), equals(true)),
  Wait.until(NativePluginsPage.enabled(NativePluginTarget().name), isEnabled()),
  Wait.until(Attribute.called('aria-pressed').of(NativePluginsPage.grid), equals('true')), RecordPlugins('openclaw-all-grid'),
);

export const BrowseNativePluginCatalog = () => Task.where('#actor searches a real plugin, exercises both filter outcomes and switches views without toggling it',
  Enter.theValue(NativePluginTarget().id.as(id => `  ${id.toUpperCase()}  `)).into(NativePluginsPage.search),
  Wait.until(NativePluginTargetCount(), equals(1)),
  Ensure.that(Text.of(NativePluginsPage.identity(NativePluginTarget().name, 'world-tools')), equals('world-tools')),
  Ensure.that(NativePluginTargetMatchesUi(), equals(true)), RecordPlugins('openclaw-identity-search'),
  Select.value(NativePluginTarget().kind).from(NativePluginsPage.kindFilter),
  Wait.until(Selected.valueOf(NativePluginsPage.kindFilter), equals(NativePluginTarget().kind)),
  Check.whether(NativePluginTarget().enabled, equals(true))
    .andIfSo(Select.value('enabled').from(NativePluginsPage.statusFilter))
    .otherwise(Select.value('disabled').from(NativePluginsPage.statusFilter)),
  Wait.until(Selected.valueOf(NativePluginsPage.statusFilter), equals(NativePluginTarget().enabled.as(enabled => enabled ? 'enabled' : 'disabled'))),
  Wait.until(NativePluginTargetCount(), equals(1)), RecordPlugins('openclaw-matching-status'),
  Check.whether(NativePluginTarget().enabled, equals(true))
    .andIfSo(Select.value('disabled').from(NativePluginsPage.statusFilter))
    .otherwise(Select.value('enabled').from(NativePluginsPage.statusFilter)),
  Wait.until(NativePluginsPage.names.count(), equals(0)),
  Wait.until(NativePluginsPage.noResults, isVisible()), RecordPlugins('openclaw-opposite-status'),
  Select.value('all').from(NativePluginsPage.statusFilter),
  Click.on(NativePluginsPage.list),
  Wait.until(Attribute.called('aria-pressed').of(NativePluginsPage.list), equals('true')),
  Wait.until(NativePluginTargetMatchesUi(), equals(true)), RecordPlugins('openclaw-collapsed'),
  Click.on(NativePluginsPage.disclosure(NativePluginTarget().name)),
  Wait.until(Attribute.called('open').of(NativePluginsPage.details(NativePluginTarget().name)), equals('')), RecordPlugins('openclaw-expanded'),
  Click.on(NativePluginsPage.disclosure(NativePluginTarget().name)),
  Wait.until(Attribute.called('open').of(NativePluginsPage.details(NativePluginTarget().name)), equals(null)), RecordPlugins('openclaw-recollapsed'),
  Ensure.that(NativePluginsPage.errors.count(), equals(0)),
);

export const BrowseMatchaPluginCatalog = () => Task.where('#actor browses the actual default-Agent Matcha plugin catalog without borrowing OpenClaw semantics',
  Click.on(NativePluginsPage.runtime('Matcha Agent')), Wait.until(NativePluginSelectedRuntime(), equals('Matcha Agent')),
  Wait.until(NativePluginsPage.kindFilter.isPresent(), equals(false)), ResetPluginFilters(), Click.on(NativePluginsPage.grid),
  Wait.until(Attribute.called('aria-pressed').of(NativePluginsPage.grid), equals('true')),
  Wait.upTo(Duration.ofSeconds(45)).until(NativePluginPeerNamesMatch('matcha-agent'), equals(true)),
  Wait.upTo(Duration.ofSeconds(45)).until(Text.of(NativePluginsPage.catalogCount), equals(MatchaPluginCount().as(String))), RecordPlugins('matcha-all-grid'),
  Select.value('enabled').from(NativePluginsPage.statusFilter), Wait.until(Selected.valueOf(NativePluginsPage.statusFilter), equals('enabled')),
  Wait.until(NativePluginPeerNamesMatch('matcha-agent', 'enabled'), equals(true)), RecordPlugins('matcha-enabled'),
  Select.value('disabled').from(NativePluginsPage.statusFilter), Wait.until(Selected.valueOf(NativePluginsPage.statusFilter), equals('disabled')),
  Wait.until(NativePluginPeerNamesMatch('matcha-agent', 'disabled'), equals(true)), RecordPlugins('matcha-disabled'),
  Select.value('all').from(NativePluginsPage.statusFilter),
  Check.whether(MatchaPluginTarget(), equals('')).andIfSo().otherwise(
    Enter.theValue(MatchaPluginTarget()).into(NativePluginsPage.search),
    Wait.until(NativePluginsPage.named(MatchaPluginTarget()).count(), equals(1)), RecordPlugins('matcha-existing-search'), Clear.theValueOf(NativePluginsPage.search),
  ),
  Enter.theValue(NativePluginNoMatch()).into(NativePluginsPage.search), Wait.until(Value.of(NativePluginsPage.search), equals(NativePluginNoMatch())),
  Wait.until(NativePluginsPage.cards.count(), equals(0)),
  Wait.until(NativePluginsPage.emptyMessages.count(), equals(1)), RecordPlugins('matcha-no-match'),
  Clear.theValueOf(NativePluginsPage.search), Wait.until(NativePluginPeerNamesMatch('matcha-agent'), equals(true)),
  Wait.until(Value.of(NativePluginsPage.search), equals('')),
  Click.on(NativePluginsPage.list), Wait.until(Attribute.called('aria-pressed').of(NativePluginsPage.list), equals('true')), RecordPlugins('matcha-all-list'),
  Click.on(NativePluginsPage.runtime('OpenClaw')), Wait.until(NativePluginSelectedRuntime(), equals('OpenClaw')),
  Wait.until(NativePluginsPage.kindFilter, isVisible()), Select.value('all').from(NativePluginsPage.kindFilter),
  Wait.until(Selected.valueOf(NativePluginsPage.kindFilter), equals('all')),
  Wait.upTo(Duration.ofSeconds(45)).until(NativePluginPeerNamesMatch('openclaw'), equals(true)), RecordPlugins('openclaw-returned'),
);

export const ReloadNativePluginCatalog = () => Task.where('#actor reloads the same Renderer and checks both unchanged native plugin catalogs through normal local entry',
  Navigate.reloadPage(), EnterChat(),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(AgentPage.navigation),
  Wait.upTo(Duration.ofSeconds(45)).until(OpenClawManagementIsAvailable(), equals(true)),
  Check.whether(AgentPage.openClawRuntime, isVisible()).andIfSo(Click.on(AgentPage.openClawRuntime)),
  Wait.until(OpenClawManagementIsSelected(), equals(true)),
  Click.on(NativePluginsPage.navigation),
  Clear.theValueOf(NativePluginsPage.search),
  Enter.theValue(NativePluginTarget().id).into(NativePluginsPage.search),
  Select.value(NativePluginTarget().kind).from(NativePluginsPage.kindFilter),
  Select.value('all').from(NativePluginsPage.statusFilter),
  Click.on(NativePluginsPage.list),
  Wait.until(Attribute.called('aria-pressed').of(NativePluginsPage.list), equals('true')),
  Wait.upTo(Duration.ofSeconds(45)).until(NativePluginTargetMatchesUi(), equals(true)),
  Wait.until(NativePluginsPage.enabled(NativePluginTarget().name), isEnabled()), RecordPlugins('openclaw-reloaded'),
  Click.on(NativePluginsPage.runtime('Matcha Agent')), Wait.until(NativePluginSelectedRuntime(), equals('Matcha Agent')),
  Wait.until(NativePluginsPage.kindFilter.isPresent(), equals(false)), ResetPluginFilters(),
  Wait.upTo(Duration.ofSeconds(45)).until(NativePluginPeerNamesMatch('matcha-agent'), equals(true)), RecordPlugins('matcha-reloaded'),
  ConfirmNativePluginCatalogUnchanged(),
);

export const ConfirmNativePluginsUnchanged = () => Task.where('#actor checks both native plugin catalogs independently of UI restoration',
  EnterChat(), ConfirmNativePluginCatalogUnchanged(),
);

export const RestoreNativePluginUi = () => Task.where('#actor restores plugin filters, view and runtime without modifying plugin enablement',
  Check.whether(NativePluginUiWasSaved(), equals(true)).andIfSo(
    EnterChat(),
    Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
    Click.on(AgentPage.navigation),
    Wait.upTo(Duration.ofSeconds(45)).until(OpenClawManagementIsAvailable(), equals(true)),
    Check.whether(AgentPage.openClawRuntime, isVisible()).andIfSo(Click.on(AgentPage.openClawRuntime)),
    Wait.until(OpenClawManagementIsSelected(), equals(true)),
    Click.on(NativePluginsPage.navigation),
    Clear.theValueOf(NativePluginsPage.search), Enter.theValue(NativePluginUi().search).into(NativePluginsPage.search),
    Select.value(NativePluginUi().kind).from(NativePluginsPage.kindFilter),
    Select.value(NativePluginUi().status).from(NativePluginsPage.statusFilter),
    Check.whether(NativePluginUi().list, equals(true)).andIfSo(Click.on(NativePluginsPage.list)).otherwise(Click.on(NativePluginsPage.grid)),
    Wait.until(Value.of(NativePluginsPage.search), equals(NativePluginUi().search)),
    Wait.until(Selected.valueOf(NativePluginsPage.kindFilter), equals(NativePluginUi().kind)),
    Wait.until(Selected.valueOf(NativePluginsPage.statusFilter), equals(NativePluginUi().status)),
    Wait.until(Attribute.called('aria-pressed').of(NativePluginsPage.list), equals(NativePluginUi().list.as(String))),
    Check.whether(NativePluginsPage.runtime(NativePluginUi().runtime), isVisible()).andIfSo(Click.on(NativePluginsPage.runtime(NativePluginUi().runtime))),
    Wait.until(NativePluginSelectedRuntime(), equals(NativePluginUi().runtime)),
    EnterChat(),
    Check.whether(NativePluginUi().sidebarCollapsed, equals(true)).andIfSo(
      Check.whether(AccountPage.collapseSidebar, isVisible()).andIfSo(Click.on(AccountPage.collapseSidebar)),
    ),
  ),
);

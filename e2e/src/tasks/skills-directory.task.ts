import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Clear, Click, Enter, Navigate, Select, Selected, Value, isVisible } from '@serenity-js/web';
import { ConfirmSkillsDirectoryUnchanged, ObserveSkillsDirectory, ObserveSkillsDirectoryDetail, PrepareSkillsDirectory, ReadExpectedSkillsDirectory } from '../interactions/skills-directory.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { AgentPage } from '../pages/agent.page.js';
import { SkillsDirectoryPage } from '../pages/skills-directory.page.js';
import { OpenClawManagementIsAvailable, OpenClawManagementIsSelected } from '../questions/agent.question.js';
import { SkillsDirectoryDetailObservation, SkillsDirectoryExpectedNames, SkillsDirectoryNames, SkillsDirectoryNoMatch, SkillsDirectoryObservation, SkillsDirectorySelectedRuntime, SkillsDirectorySidebarCollapsed, SkillsDirectoryTarget, SkillsDirectoryUi, SkillsDirectoryUiSaved, SkillsDirectoryUiState } from '../questions/skills-directory.question.js';
import { EnterChat } from './chat.task.js';

const RecordDirectory = (runtime: 'openclaw' | 'matcha-agent', phase: string, source = 'all', status: string | null = runtime === 'openclaw' ? 'all' : null) => Task.where(`#actor checks the complete ${phase} native Skills projection`,
  notes().set('skillsDirectorySearch', Value.of(SkillsDirectoryPage.search)), ReadExpectedSkillsDirectory(runtime, source, status),
  Wait.upTo(Duration.ofSeconds(45)).until(SkillsDirectoryNames(), equals(SkillsDirectoryExpectedNames())),
  notes().set('skillsDirectoryObservation', SkillsDirectoryObservation()), ObserveSkillsDirectory(phase),
);
const ResetDirectoryFilters = (openClaw: boolean) => Task.where('#actor resets Skills filters using normal controls',
  Clear.theValueOf(SkillsDirectoryPage.search), Select.value('all').from(SkillsDirectoryPage.source),
  Wait.until(Value.of(SkillsDirectoryPage.search), equals('')), Wait.until(Selected.valueOf(SkillsDirectoryPage.source), equals('all')),
  Check.whether(openClaw, equals(true)).andIfSo(
    Select.value('all').from(SkillsDirectoryPage.status), Wait.until(Selected.valueOf(SkillsDirectoryPage.status), equals('all')),
  ),
);
const OpenSkillsPage = () => Task.where('#actor opens the real OpenClaw Skills directory through normal Agent navigation',
  EnterChat(), Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(OpenClawManagementIsAvailable(), equals(true)),
  Check.whether(AgentPage.openClawRuntime, isVisible()).andIfSo(Click.on(AgentPage.openClawRuntime)),
  Wait.until(OpenClawManagementIsSelected(), equals(true)), Click.on(SkillsDirectoryPage.navigation),
  Wait.until(SkillsDirectoryPage.installed, isVisible()), Click.on(SkillsDirectoryPage.installed),
  Wait.until(SkillsDirectoryPage.status, isVisible()),
);

export const OpenSkillsDirectory = () => Task.where('#actor opens Skills and freezes the original native and UI facts',
  EnterChat(), notes().set('skillsDirectorySidebar', SkillsDirectorySidebarCollapsed()),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(OpenClawManagementIsAvailable(), equals(true)),
  notes().set('skillsDirectoryPreviousRuntime', SkillsDirectorySelectedRuntime()),
  Check.whether(AgentPage.openClawRuntime, isVisible()).andIfSo(Click.on(AgentPage.openClawRuntime)),
  Wait.until(OpenClawManagementIsSelected(), equals(true)), Click.on(SkillsDirectoryPage.navigation),
  Wait.until(SkillsDirectoryPage.installed, isVisible()), Click.on(SkillsDirectoryPage.installed),
  Wait.until(SkillsDirectoryPage.status, isVisible()), notes().set('skillsDirectoryUi', SkillsDirectoryUiState()), PrepareSkillsDirectory(),
  ResetDirectoryFilters(true), Click.on(SkillsDirectoryPage.grid), Wait.until(Attribute.called('aria-pressed').of(SkillsDirectoryPage.grid), equals('true')),
  RecordDirectory('openclaw', 'openclaw-all-grid'),
);

export const BrowseSkillsDirectory = (runtime: 'openclaw' | 'matcha-agent') => Task.where(`#actor searches, filters and opens a real ${runtime} Skills detail without mutation`,
  notes().set('skillsDirectoryTarget', SkillsDirectoryTarget(runtime)),
  Enter.theValue(SkillsDirectoryTarget(runtime).id.as(id => `  ${id.toUpperCase()}  `)).into(SkillsDirectoryPage.search),
  Wait.until(Value.of(SkillsDirectoryPage.search), equals(SkillsDirectoryTarget(runtime).id.as(id => `  ${id.toUpperCase()}  `))),
  RecordDirectory(runtime, `${runtime}-identity-search`),
  Enter.theValue(SkillsDirectoryTarget(runtime).name).into(SkillsDirectoryPage.search), RecordDirectory(runtime, `${runtime}-name-search`),
  Enter.theValue(SkillsDirectoryNoMatch()).into(SkillsDirectoryPage.search), Wait.until(Value.of(SkillsDirectoryPage.search), equals(SkillsDirectoryNoMatch())),
  RecordDirectory(runtime, `${runtime}-no-match`), Clear.theValueOf(SkillsDirectoryPage.search),
  Select.value('built-in').from(SkillsDirectoryPage.source), Wait.until(Selected.valueOf(SkillsDirectoryPage.source), equals('built-in')),
  RecordDirectory(runtime, `${runtime}-built-in`, 'built-in'),
  Select.value('managed').from(SkillsDirectoryPage.source), Wait.until(Selected.valueOf(SkillsDirectoryPage.source), equals('managed')),
  RecordDirectory(runtime, `${runtime}-managed`, 'managed'), Select.value('all').from(SkillsDirectoryPage.source),
  Check.whether(runtime, equals('openclaw')).andIfSo(
    ...['enabled', 'disabled', 'eligible', 'missing', 'unselectable', 'unknown'].map(status => Task.where(`#actor verifies the actual ${status} availability subset`,
      Select.value(status).from(SkillsDirectoryPage.status), Wait.until(Selected.valueOf(SkillsDirectoryPage.status), equals(status)),
      RecordDirectory(runtime, `${runtime}-${status}`, 'all', status),
    )), Select.value('all').from(SkillsDirectoryPage.status), Wait.until(Selected.valueOf(SkillsDirectoryPage.status), equals('all')),
  ),
  Click.on(SkillsDirectoryPage.list), Wait.until(Attribute.called('aria-pressed').of(SkillsDirectoryPage.list), equals('true')),
  RecordDirectory(runtime, `${runtime}-all-list`), Ensure.that(SkillsDirectoryPage.details.count(), equals(0)),
  Click.on(SkillsDirectoryPage.open(SkillsDirectoryTarget(runtime).name)), Wait.until(SkillsDirectoryPage.details.count(), equals(1)),
  notes().set('skillsDirectoryDetail', SkillsDirectoryDetailObservation()), ObserveSkillsDirectoryDetail(runtime),
  Click.on(SkillsDirectoryPage.detailClose), Wait.until(SkillsDirectoryPage.details.count(), equals(0)),
);

export const BrowseMatchaSkillsDirectory = () => Task.where('#actor keeps Matcha Skills scoped to the real default Agent without OpenClaw status controls',
  Click.on(SkillsDirectoryPage.runtime('Matcha Agent')), Wait.until(SkillsDirectorySelectedRuntime(), equals('Matcha Agent')),
  Wait.until(SkillsDirectoryPage.status.isPresent(), equals(false)), ResetDirectoryFilters(false),
  Click.on(SkillsDirectoryPage.grid), Wait.until(Attribute.called('aria-pressed').of(SkillsDirectoryPage.grid), equals('true')),
  RecordDirectory('matcha-agent', 'matcha-agent-all-grid'), BrowseSkillsDirectory('matcha-agent'),
);

export const ReloadSkillsDirectory = () => Task.where('#actor reloads the same Renderer and re-enters both real native Skills directories',
  Navigate.reloadPage(), OpenSkillsPage(), ResetDirectoryFilters(true), Click.on(SkillsDirectoryPage.grid),
  Wait.until(Attribute.called('aria-pressed').of(SkillsDirectoryPage.grid), equals('true')), RecordDirectory('openclaw', 'openclaw-reloaded'),
  Click.on(SkillsDirectoryPage.runtime('Matcha Agent')), Wait.until(SkillsDirectorySelectedRuntime(), equals('Matcha Agent')),
  Wait.until(SkillsDirectoryPage.status.isPresent(), equals(false)), ResetDirectoryFilters(false), RecordDirectory('matcha-agent', 'matcha-agent-reloaded'),
  ConfirmSkillsDirectoryUnchanged(),
);

export const CloseSkillsDirectoryDetail = () => Task.where('#actor closes only the native Skills detail without editing it',
  Ensure.that(SkillsDirectoryPage.details.count().as(count => count <= 1), equals(true)),
  Check.whether(SkillsDirectoryPage.details.count(), equals(1)).andIfSo(Click.on(SkillsDirectoryPage.detailClose)),
  Wait.until(SkillsDirectoryPage.details.count(), equals(0)),
);
export const RestoreSkillsDirectoryUi = () => Task.where('#actor restores the original Skills filters, view, runtime and sidebar',
  Check.whether(SkillsDirectoryUiSaved(), equals(true)).andIfSo(
    OpenSkillsPage(), Enter.theValue(SkillsDirectoryUi().search).into(SkillsDirectoryPage.search),
    Select.value(SkillsDirectoryUi().source).from(SkillsDirectoryPage.source), Select.value(SkillsDirectoryUi().status).from(SkillsDirectoryPage.status),
    Wait.until(Value.of(SkillsDirectoryPage.search), equals(SkillsDirectoryUi().search)),
    Wait.until(Selected.valueOf(SkillsDirectoryPage.source), equals(SkillsDirectoryUi().source)),
    Wait.until(Selected.valueOf(SkillsDirectoryPage.status), equals(SkillsDirectoryUi().status)),
    Check.whether(SkillsDirectoryUi().list, equals(true)).andIfSo(Click.on(SkillsDirectoryPage.list)).otherwise(Click.on(SkillsDirectoryPage.grid)),
    Wait.until(Attribute.called('aria-pressed').of(SkillsDirectoryPage.list), equals(SkillsDirectoryUi().list.as(String))),
    Click.on(SkillsDirectoryPage.runtime(SkillsDirectoryUi().runtime)), Wait.until(SkillsDirectorySelectedRuntime(), equals(SkillsDirectoryUi().runtime)),
    EnterChat(), Check.whether(SkillsDirectoryUi().sidebarCollapsed, equals(true)).andIfSo(
      Check.whether(AccountPage.collapseSidebar, isVisible()).andIfSo(Click.on(AccountPage.collapseSidebar)),
    ),
  ),
);
export const ConfirmSkillsUnchanged = () => Task.where('#actor checks native facts independently of UI restoration', EnterChat(), ConfirmSkillsDirectoryUnchanged());

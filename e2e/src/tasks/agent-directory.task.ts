import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Clear, Click, Enter, Text, Value, isEnabled, isVisible } from '@serenity-js/web';
import { ConfirmAgentDirectoryUnchanged, ObserveAgentDirectory, PrepareAgentDirectory } from '../interactions/agent-directory.interaction.js';
import { ReloadSubagentProjection } from '../interactions/subagents.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { AgentPage } from '../pages/agent.page.js';
import { SubagentsPage } from '../pages/subagents.page.js';
import { AgentDirectoryIds, AgentDirectoryNoMatch, AgentDirectoryObservation, AgentDirectoryTarget } from '../questions/agent-directory.question.js';
import { AgentDraftRuntime, AgentDraftSidebarCollapsed, AgentDraftUiState } from '../questions/subagents.question.js';
import { EnterChat } from './chat.task.js';
import { RestoreSubagentManagement } from './subagents.task.js';

const RecordDirectory = (runtime: 'openclaw' | 'matcha-agent', phase: string) => Task.where(`#actor records the complete ${runtime} ${phase} directory projection`,
  notes().set('agentDirectoryObservation', AgentDirectoryObservation()), ObserveAgentDirectory(runtime, phase),
);
const BrowseDirectory = (runtime: 'openclaw' | 'matcha-agent', label: string) => Task.where(`#actor searches the real ${label} directory and checks both presentations without a native mutation`,
  Click.on(AgentPage.runtime(label)), Wait.until(AgentDraftRuntime(), equals(label)),
  Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.search, isVisible()), Clear.theValueOf(AgentPage.search), Click.on(SubagentsPage.gridView),
  Wait.upTo(Duration.ofSeconds(45)).until(Text.ofAll(AgentPage.ids), equals(AgentDirectoryIds(runtime))), RecordDirectory(runtime, 'all-grid'),
  Click.on(AgentPage.listView), Wait.until(Attribute.called('aria-pressed').of(AgentPage.listView), equals('true')), RecordDirectory(runtime, 'all-list'),
  Enter.theValue(AgentDirectoryTarget(runtime).id.as(id => `  ${id.toUpperCase()}  `)).into(AgentPage.search),
  Wait.until(Text.ofAll(AgentPage.ids), equals(AgentDirectoryTarget(runtime).id.as(id => [id]))), RecordDirectory(runtime, 'identity-search'),
  Clear.theValueOf(AgentPage.search), Enter.theValue(AgentDirectoryTarget(runtime).name).into(AgentPage.search),
  Wait.until(Text.ofAll(AgentPage.ids), equals(AgentDirectoryTarget(runtime).id.as(id => [id]))), RecordDirectory(runtime, 'name-search'),
  Click.on(SubagentsPage.templatesTab), Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateSearch, isVisible()),
  Click.on(AgentPage.myAgentsTab), Wait.until(AgentPage.search, isVisible()), Ensure.that(Value.of(AgentPage.search), equals(AgentDirectoryTarget(runtime).name)),
  Wait.until(Attribute.called('aria-pressed').of(AgentPage.listView), equals('true')),
  Wait.until(Text.ofAll(AgentPage.ids), equals(AgentDirectoryTarget(runtime).id.as(id => [id]))), RecordDirectory(runtime, 'tab-return'),
  Clear.theValueOf(AgentPage.search), Enter.theValue(AgentDirectoryNoMatch()).into(AgentPage.search), Wait.until(AgentPage.directoryCards.count(), equals(0)),
  Wait.until(AgentPage.emptyResults.count(), equals(1)), RecordDirectory(runtime, 'no-match'),
  Clear.theValueOf(AgentPage.search), Wait.until(Text.ofAll(AgentPage.ids), equals(AgentDirectoryIds(runtime))), RecordDirectory(runtime, 'cleared-list'),
  Click.on(SubagentsPage.gridView), Wait.until(Attribute.called('aria-pressed').of(SubagentsPage.gridView), equals('true')), RecordDirectory(runtime, 'restored-grid'),
);

export const OpenAgentDirectory = () => Task.where('#actor saves Agent presentation and native facts before independent directory browsing',
  EnterChat(), notes().set('agentDraftSidebarCollapsed', AgentDraftSidebarCollapsed()),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.myAgentsTab, isVisible()),
  notes().set('subagentOriginalTab', Attribute.called('data-state').of(AgentPage.myAgentsTab)), Click.on(AgentPage.myAgentsTab),
  Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.search, isVisible()), notes().set('agentDraftUi', AgentDraftUiState()), PrepareAgentDirectory(),
);
export const BrowsePeerAgentDirectories = () => Task.where('#actor checks independent peer directory searches, grid/list views and same-page tab return',
  BrowseDirectory('openclaw', 'OpenClaw'), BrowseDirectory('matcha-agent', 'Matcha Agent'),
);
export const ReloadAgentDirectory = () => Task.where('#actor reloads once and normally re-enters local Agent management with current default query and view',
  ReloadSubagentProjection(), EnterChat(), Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.myAgentsTab, isVisible()),
  Click.on(AgentPage.myAgentsTab),
  ...(['OpenClaw', 'Matcha Agent'] as const).map((label, index) => Task.where(`#actor reads the ${label} native directory after normal local re-entry`,
    Click.on(AgentPage.runtime(label)), Wait.until(AgentDraftRuntime(), equals(label)), Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.search, isVisible()),
    Ensure.that(Value.of(AgentPage.search), equals('')), Wait.until(Attribute.called('aria-pressed').of(SubagentsPage.gridView), equals('true')),
    Wait.upTo(Duration.ofSeconds(45)).until(Text.ofAll(AgentPage.ids), equals(AgentDirectoryIds(index === 0 ? 'openclaw' : 'matcha-agent'))),
    RecordDirectory(index === 0 ? 'openclaw' : 'matcha-agent', 'reloaded'),
  )),
);
export const RestoreAgentDirectory = () => Task.where('#actor restores the original Agent query, presentation, tab, runtime and sidebar',
  EnterChat(), Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.myAgentsTab, isVisible()), Click.on(AgentPage.myAgentsTab),
  Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.newAgent, isEnabled()), RestoreSubagentManagement(),
);
export const ConfirmAgentDirectoryFacts = () => Task.where('#actor checks original native facts independently of Agent presentation restoration',
  EnterChat(), ConfirmAgentDirectoryUnchanged(),
);

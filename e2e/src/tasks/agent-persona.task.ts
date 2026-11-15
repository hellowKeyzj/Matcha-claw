import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Clear, Click, Enter, Text, isEnabled, isVisible } from '@serenity-js/web';
import { ConfirmAgentPersonaUnchanged, ObserveAgentPersona, PrepareAgentPersona, ReloadSubagentProjection } from '../interactions/subagents.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { AgentPage } from '../pages/agent.page.js';
import { SubagentsPage } from '../pages/subagents.page.js';
import {
  AgentDraftOriginalUi, AgentDraftRuntime, AgentDraftSidebarCollapsed, AgentDraftUiState, AgentDraftUiWasSaved,
  AgentPersonaBasic, AgentPersonaCard, AgentPersonaExpected, AgentPersonaObservation,
} from '../questions/subagents.question.js';
import { EnterChat } from './chat.task.js';

const files = ['AGENTS.md', 'SOUL.md', 'USER.md', 'MEMORY.md'];
const ReadPersonaFile = (runtime: 'openclaw' | 'matcha-agent', phase: string, name: string) => Task.where(`#actor selects and reads the complete ${runtime} ${name} in ${phase}`,
  Click.on(SubagentsPage.personaFile(name)), Ensure.that(Text.of(SubagentsPage.personaHeading), equals(name)),
  Wait.upTo(Duration.ofSeconds(45)).until(Text.of(SubagentsPage.personaContent), equals(AgentPersonaExpected(runtime, name))),
  notes().set('agentPersonaObservation', AgentPersonaObservation()), ObserveAgentPersona(runtime, phase, name),
);
const ViewPersona = (runtime: 'openclaw' | 'matcha-agent', label: string, phase: string) => Task.where(`#actor checks all four ${label} persona files in ${phase} and closes without saving`,
  EnterChat(), Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.myAgentsTab, isVisible()),
  Click.on(AgentPage.myAgentsTab), Click.on(AgentPage.runtime(label)), Wait.until(AgentDraftRuntime(), equals(label)),
  Clear.theValueOf(AgentPage.search), Click.on(SubagentsPage.gridView),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.edit(AgentPersonaCard(runtime)), isEnabled()),
  Click.on(SubagentsPage.edit(AgentPersonaCard(runtime))), Wait.until(SubagentsPage.editDialogs.count(), equals(1)),
  Wait.until(SubagentsPage.editName, isVisible()),
  Check.whether(phase, equals('opened')).andIfSo(notes().set('agentPersonaBasic', AgentPersonaBasic())).otherwise(
    Ensure.that(AgentPersonaBasic(), equals(notes().get('agentPersonaBasic'))),
  ),
  Click.on(SubagentsPage.personaTab), Wait.until(SubagentsPage.personaFiles.count(), equals(4)),
  Ensure.that(Text.ofAll(SubagentsPage.personaFiles), equals(files)),
  Ensure.that(Text.of(SubagentsPage.personaHeading), equals('AGENTS.md')),
  ...files.map(name => ReadPersonaFile(runtime, phase, name)),
  Click.on(SubagentsPage.basicTab), Ensure.that(AgentPersonaBasic(), equals(notes().get('agentPersonaBasic'))),
  Click.on(SubagentsPage.close), Wait.until(SubagentsPage.editDialogs.count(), equals(0)),
);
const BrowseRuntime = (runtime: 'openclaw' | 'matcha-agent', label: string) => Task.where(`#actor verifies ${label} persona browsing, reopening and same-Electron reload`,
  ViewPersona(runtime, label, 'opened'), ViewPersona(runtime, label, 'reopened'),
  ReloadSubagentProjection(), ViewPersona(runtime, label, 'reloaded'),
);

export const OpenAgentPersonaJourney = () => Task.where('#actor saves Agent presentation and real peer file baselines before read-only browsing',
  EnterChat(), notes().set('agentDraftSidebarCollapsed', AgentDraftSidebarCollapsed()),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.myAgentsTab, isVisible()),
  notes().set('agentPersonaOriginalTab', Attribute.called('data-state').of(AgentPage.myAgentsTab)), Click.on(AgentPage.myAgentsTab),
  notes().set('agentDraftUi', AgentDraftUiState()), PrepareAgentPersona(),
);
export const BrowsePeerAgentPersona = () => Task.where('#actor reads each existing peer Agent persona without creating, editing or deleting resources',
  BrowseRuntime('openclaw', 'OpenClaw'), BrowseRuntime('matcha-agent', 'Matcha Agent'),
);
export const RestoreAgentPersonaJourney = () => Task.where('#actor closes its persona viewer and restores Agent runtime, search, view, tab and sidebar',
  Check.whether(SubagentsPage.editDialogs.count(), equals(1)).andIfSo(
    Click.on(SubagentsPage.close), Wait.until(SubagentsPage.editDialogs.count(), equals(0)),
  ),
  Check.whether(AgentDraftUiWasSaved(), equals(true)).andIfSo(
    EnterChat(), Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.myAgentsTab, isVisible()), Click.on(AgentPage.myAgentsTab),
    Click.on(AgentPage.runtime(AgentDraftOriginalUi().runtime)), Wait.until(AgentDraftRuntime(), equals(AgentDraftOriginalUi().runtime)),
    Clear.theValueOf(AgentPage.search), Enter.theValue(AgentDraftOriginalUi().search).into(AgentPage.search),
    Check.whether(AgentDraftOriginalUi().list, equals(true)).andIfSo(Click.on(AgentPage.listView)).otherwise(Click.on(SubagentsPage.gridView)),
    Ensure.that(AgentDraftUiState(), equals(AgentDraftOriginalUi())),
    Check.whether(notes().get('agentPersonaOriginalTab'), equals('active')).andIfSo().otherwise(Click.on(SubagentsPage.templatesTab)),
  ),
  EnterChat(), Check.whether(AgentDraftUiWasSaved(), equals(true)).andIfSo(
    Check.whether(AgentDraftOriginalUi().sidebarCollapsed, equals(true)).andIfSo(Click.on(AccountPage.collapseSidebar)),
    Ensure.that(AgentDraftSidebarCollapsed(), equals(AgentDraftOriginalUi().sidebarCollapsed)),
  ),
);
export const ConfirmAgentPersonaFacts = () => Task.where('#actor independently verifies final native files and directories even if viewer cleanup failed',
  EnterChat(), ConfirmAgentPersonaUnchanged(),
);

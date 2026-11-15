import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Clear, Click, Enter, Value, isEnabled, isVisible } from '@serenity-js/web';
import {
  ConfirmMatchaAgent, ConfirmMatchaAgentFacts, ObserveMatchaAgentLifecycle, PrepareMatchaAgentLifecycle,
  ReconcileMatchaAgentResults, RecoverMatchaAgent, ReloadSubagentProjection, SubmitMatchaAgentCreate, SubmitMatchaAgentDelete,
} from '../interactions/subagents.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { AgentPage } from '../pages/agent.page.js';
import { SubagentsPage } from '../pages/subagents.page.js';
import {
  AgentDraftRuntime, AgentDraftSidebarCollapsed, AgentDraftUiState, AgentPersonaBasic, MatchaAgentCard,
  MatchaAgentDescription, MatchaAgentEditedName, MatchaAgentName, MatchaAgentWasConfirmed, MatchaDeleteDialogMatches,
} from '../questions/subagents.question.js';
import { EnterChat } from './chat.task.js';
import { RestoreSubagentManagement } from './subagents.task.js';

const OpenMatchaAgents = () => Task.where('#actor opens the real Matcha Agent management owner',
  EnterChat(), Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.myAgentsTab, isVisible()),
  Click.on(AgentPage.myAgentsTab), Click.on(AgentPage.runtime('Matcha Agent')), Wait.until(AgentDraftRuntime(), equals('Matcha Agent')),
  Clear.theValueOf(AgentPage.search), Click.on(SubagentsPage.gridView), Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.newAgent, isEnabled()),
);
export const OpenOwnedMatchaEditor = () => Task.where('#actor opens only the confirmed new Matcha Agent editor',
  OpenMatchaAgents(), Click.on(SubagentsPage.edit(MatchaAgentCard())), Wait.until(SubagentsPage.editDialogs.count(), equals(1)),
  Wait.until(SubagentsPage.editName, isVisible()), Ensure.that(Attribute.called('readonly').of(SubagentsPage.editWorkspace), equals('')),
);
const CheckEditedBasic = (phase: 'saved' | 'reloaded') => Task.where(`#actor checks exact persisted Matcha basic fields in ${phase}`,
  Ensure.that(Value.of(SubagentsPage.editName), equals(MatchaAgentEditedName())),
  Ensure.that(Value.of(SubagentsPage.editDescription), equals(MatchaAgentDescription())), Ensure.that(Value.of(SubagentsPage.editModel), equals('')),
  notes().set('matchaBasic', AgentPersonaBasic()), ObserveMatchaAgentLifecycle(phase, true),
);

export const CreateIndependentMatchaAgent = (purpose: Parameters<typeof PrepareMatchaAgentLifecycle>[0] = 'basic', slot: 'primary' | 'peer' = 'primary') => Task.where('#actor creates one unique native-managed Matcha Agent without model execution',
  ...(slot === 'primary' ? [
    EnterChat(), notes().set('agentDraftSidebarCollapsed', AgentDraftSidebarCollapsed()),
    Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
    Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.myAgentsTab, isVisible()),
    notes().set('subagentOriginalTab', Attribute.called('data-state').of(AgentPage.myAgentsTab)), Click.on(AgentPage.myAgentsTab),
    notes().set('agentDraftUi', AgentDraftUiState()),
  ] : []), OpenMatchaAgents(), PrepareMatchaAgentLifecycle(purpose, slot),
  Ensure.that(AgentPage.namedCards(MatchaAgentName(slot)).count(), equals(0)), Click.on(AgentPage.newAgent), Wait.until(AgentPage.createDialogs.count(), equals(1)),
  Wait.until(AgentPage.name, isVisible()), Ensure.that(Attribute.called('readonly').of(AgentPage.workspace), equals('')),
  Ensure.that(Value.of(AgentPage.model), equals('')), Enter.theValue(MatchaAgentName(slot)).into(AgentPage.name),
  Wait.until(AgentPage.create, isEnabled()), SubmitMatchaAgentCreate(slot),
  Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.createDialogs.count(), equals(0)),
  Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.namedCards(MatchaAgentName(slot)).count(), equals(1)), ConfirmMatchaAgent(slot), ObserveMatchaAgentLifecycle('created', false, slot),
);
export const SaveMatchaAgentBasicInfo = () => Task.where('#actor edits the owned Matcha name and multiline description without changing its managed workspace or native default model',
  OpenOwnedMatchaEditor(), Clear.theValueOf(SubagentsPage.editName), Enter.theValue(MatchaAgentEditedName()).into(SubagentsPage.editName),
  Enter.theValue(MatchaAgentDescription()).into(SubagentsPage.editDescription), Wait.until(SubagentsPage.save, isEnabled()), Click.on(SubagentsPage.save),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.editDialogs.count(), equals(0)), OpenOwnedMatchaEditor(), CheckEditedBasic('saved'),
  Click.on(SubagentsPage.close), Wait.until(SubagentsPage.editDialogs.count(), equals(0)), ReloadSubagentProjection(),
  OpenOwnedMatchaEditor(), CheckEditedBasic('reloaded'), Click.on(SubagentsPage.close), Wait.until(SubagentsPage.editDialogs.count(), equals(0)),
);
export const CleanUpMatchaAgent = (slot: 'primary' | 'peer' = 'primary') => Task.where('#actor resolves only its original create and explicitly deletes only the owned Matcha Agent and its managed files',
  Check.whether(SubagentsPage.editDialogs.count(), equals(1)).andIfSo(Click.on(SubagentsPage.close), Wait.until(SubagentsPage.editDialogs.count(), equals(0))),
  Check.whether(AgentPage.createDialogs.count(), equals(1)).andIfSo(Click.on(AgentPage.closeCreate), Wait.until(AgentPage.createDialogs.count(), equals(0))),
  RecoverMatchaAgent(slot), ...(slot === 'primary' ? [ReconcileMatchaAgentResults()] : []), Check.whether(MatchaAgentWasConfirmed(slot), equals(true)).andIfSo(
    OpenMatchaAgents(), Ensure.that(AgentPage.cards(MatchaAgentCard(slot)).count(), equals(1)), Click.on(AgentPage.more(MatchaAgentCard(slot))),
    Click.on(AgentPage.deleteMenuItem), Wait.until(AgentPage.deleteDialogs.count(), equals(1)), Ensure.that(MatchaDeleteDialogMatches(slot), equals(true)),
    Ensure.that(AgentPage.deleteFiles.isSelected(), equals(false)), Click.on(AgentPage.deleteFiles),
    Ensure.that(AgentPage.deleteFiles.isSelected(), equals(true)), SubmitMatchaAgentDelete(slot),
    Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.deleteDialogs.count(), equals(0)), Wait.until(AgentPage.cards(MatchaAgentCard(slot)).count(), equals(0)), ObserveMatchaAgentLifecycle('deleted', false, slot),
  ),
);
export const RestoreMatchaAgentManagement = () => Task.where('#actor restores original Agent page presentation after Matcha cleanup',
  RestoreSubagentManagement(),
);
export const ConfirmMatchaLifecycleFacts = () => Task.where('#actor checks final native Matcha and peer facts independently of UI cleanup',
  EnterChat(), ConfirmMatchaAgentFacts(),
);

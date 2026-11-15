import { Ensure, equals, matches } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Select, Value, isEnabled, isVisible } from '@serenity-js/web';
import { ConfirmAgentDraftsUnchanged, ObserveAgentDraft, PrepareAgentDrafts } from '../interactions/subagents.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { AgentPage } from '../pages/agent.page.js';
import { ChatPage } from '../pages/chat.page.js';
import { SubagentsPage } from '../pages/subagents.page.js';
import {
  AgentDraftAvatarLabel, AgentDraftDescription, AgentDraftExistingId, AgentDraftImageHasChanged, AgentDraftImageSource,
  AgentDraftModel, AgentDraftName, AgentDraftObservation, AgentDraftOriginalUi, AgentDraftRuntime,
  AgentDraftSelectedAvatar, AgentDraftSidebarCollapsed, AgentDraftUiState, AgentDraftUiWasSaved, AgentDraftWasPrepared,
} from '../questions/subagents.question.js';
import { EnterChat } from './chat.task.js';

const OpenDraft = () => Task.where('#actor opens the current runtime create form without submitting it',
  Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.newAgent, isEnabled()), Click.on(AgentPage.newAgent),
  Wait.until(AgentPage.createDialogs.count(), equals(1)), Wait.until(AgentPage.name, isVisible()),
  Wait.until(AgentPage.avatarOptions.count(), equals(15)),
);
const CancelDraft = () => Task.where('#actor cancels rather than submitting the Agent draft',
  Click.on(AgentPage.closeCreate), Wait.until(AgentPage.createDialogs.count(), equals(0)),
);
const RecordDraft = (runtime: 'openclaw' | 'matcha-agent', phase: string) => Task.where(`#actor records the ${runtime} ${phase} draft and independent facts`,
  notes().set('agentDraftObservation', AgentDraftObservation()), ObserveAgentDraft(runtime, phase),
);
const AssertEmptyDraft = () => Task.where('#actor verifies a newly opened draft has no previous name, description or avatar batch',
  Ensure.that(Value.of(AgentPage.name), equals('')), Ensure.that(Value.of(AgentPage.description), equals('')),
  Ensure.that(AgentPage.create.isEnabled(), equals(false)),
  Ensure.that(AgentDraftAvatarLabel(0), equals('pick-avatar-picker:agent:page:0:option:0')),
  Ensure.that(AgentDraftSelectedAvatar(), equals(AgentDraftAvatarLabel(0))),
);
const BrowseDraft = (runtime: 'openclaw' | 'matcha-agent', name: string) => Task.where(`#actor checks ${name} name validation, avatar styles, next batch and cancellation`,
  Click.on(AgentPage.runtime(name)), Wait.until(AgentDraftRuntime(), equals(name)),
  Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.newAgent, isEnabled()), Wait.until(AgentPage.grid, isVisible()),
  OpenDraft(),
  Check.whether(runtime, equals('openclaw')).andIfSo(
    Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.model, isEnabled()),
    notes().set('agentDraftInitialModel', Value.of(AgentPage.model)), Select.value(AgentDraftModel()).from(AgentPage.model),
  ).otherwise(Ensure.that(Value.of(AgentPage.model), equals('')), notes().set('agentDraftInitialModel', Value.of(AgentPage.model))),
  AssertEmptyDraft(), RecordDraft(runtime, 'empty'),
  Enter.theValue('   ').into(AgentPage.name), Ensure.that(AgentPage.create.isEnabled(), equals(false)),
  Clear.theValueOf(AgentPage.name), Enter.theValue(AgentDraftExistingId(runtime)).into(AgentPage.name),
  Wait.until(AgentPage.duplicateNames.count(), equals(1)), Ensure.that(AgentPage.create.isEnabled(), equals(false)), RecordDraft(runtime, 'duplicate'),
  Clear.theValueOf(AgentPage.name), Enter.theValue(AgentDraftName()).into(AgentPage.name),
  Enter.theValue(AgentDraftDescription()).into(AgentPage.description), Wait.until(AgentPage.duplicateNames.count(), equals(0)),
  Check.whether(runtime, equals('openclaw')).andIfSo(
    Select.value('').from(AgentPage.model), Ensure.that(AgentPage.create.isEnabled(), equals(false)), Select.value(AgentDraftModel()).from(AgentPage.model),
  ),
  Wait.until(AgentPage.create, isEnabled()),
  notes().set('agentDraftPixelImage', AgentDraftImageSource()), RecordDraft(runtime, 'pixel-art'),
  Click.on(AgentPage.avatarStyle('bottts')), Wait.until(AgentDraftImageHasChanged('agentDraftPixelImage'), equals(true)),
  notes().set('agentDraftBotttsImage', AgentDraftImageSource()), RecordDraft(runtime, 'bottts'),
  Click.on(AgentPage.avatarStyle('botttsNeutral')), Wait.until(AgentDraftImageHasChanged('agentDraftBotttsImage'), equals(true)), RecordDraft(runtime, 'neutral'),
  Click.on(AgentPage.refreshAvatars), Wait.until(AgentDraftAvatarLabel(0), matches(/:page:1:option:0$/)),
  Click.on(AgentPage.avatarOption(4)), Ensure.that(AgentDraftSelectedAvatar(), equals(AgentDraftAvatarLabel(4))),
  Ensure.that(Value.of(AgentPage.name), equals(AgentDraftName())), Ensure.that(Value.of(AgentPage.description), equals(AgentDraftDescription())),
  RecordDraft(runtime, 'selected-next-batch'), CancelDraft(),
  OpenDraft(), AssertEmptyDraft(),
  Ensure.that(Value.of(AgentPage.model), equals(notes<{ agentDraftInitialModel: string }>().get('agentDraftInitialModel'))),
  RecordDraft(runtime, 'reopened'), CancelDraft(),
);

export const OpenAgentDraftJourney = () => Task.where('#actor saves current management presentation and both runtime facts before changing only drafts',
  EnterChat(),
  Check.whether(ChatPage.switchboard, isVisible()).andIfSo(Click.on(ChatPage.switchboardBackdrop)),
  Check.whether(ChatPage.fullscreenPanel, isVisible()).andIfSo(Click.on(ChatPage.closeSidePanel)),
  notes().set('agentDraftSidebarCollapsed', AgentDraftSidebarCollapsed()),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.myAgentsTab, isVisible()),
  Click.on(AgentPage.myAgentsTab), notes().set('agentDraftUi', AgentDraftUiState()), PrepareAgentDrafts(),
  Clear.theValueOf(AgentPage.search), Click.on(SubagentsPage.gridView),
);
export const BrowsePeerAgentDrafts = () => Task.where('#actor checks both peer runtime create drafts without a mutation',
  BrowseDraft('openclaw', 'OpenClaw'), BrowseDraft('matcha-agent', 'Matcha Agent'),
);
export const RestoreAgentDraftJourney = () => Task.where('#actor cancels only its current draft and restores management presentation',
  Check.whether(AgentPage.createDialogs.count(), equals(1)).andIfSo(CancelDraft()),
  Check.whether(AgentDraftUiWasSaved(), equals(true)).andIfSo(
    Click.on(AgentPage.runtime(AgentDraftOriginalUi().runtime)), Wait.until(AgentDraftRuntime(), equals(AgentDraftOriginalUi().runtime)),
    Clear.theValueOf(AgentPage.search), Enter.theValue(AgentDraftOriginalUi().search).into(AgentPage.search),
    Check.whether(AgentDraftOriginalUi().list, equals(true)).andIfSo(Click.on(AgentPage.listView)).otherwise(Click.on(SubagentsPage.gridView)),
    Ensure.that(AgentPage.createDialogs.count(), equals(0)), Ensure.that(AgentDraftUiState(), equals(AgentDraftOriginalUi())),
  ),
  EnterChat(),
  Check.whether(AgentDraftUiWasSaved(), equals(true)).andIfSo(
    Check.whether(AgentDraftOriginalUi().sidebarCollapsed, equals(true)).andIfSo(
      Check.whether(AccountPage.collapseSidebar, isVisible()).andIfSo(Click.on(AccountPage.collapseSidebar)),
    ),
    Ensure.that(AgentDraftSidebarCollapsed(), equals(AgentDraftOriginalUi().sidebarCollapsed)),
  ),
);
export const ConfirmAgentDraftFacts = () => Task.where('#actor verifies final native Agent and session rosters and model routing independently of UI cleanup',
  Check.whether(AgentDraftWasPrepared(), equals(true)).andIfSo(EnterChat(), ConfirmAgentDraftsUnchanged()),
);

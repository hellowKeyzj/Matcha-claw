import { Ensure, equals, matches } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Text, Value, isEnabled, isVisible } from '@serenity-js/web';
import { ObserveAgentDirectory, PrepareAgentDirectory } from '../interactions/agent-directory.interaction.js';
import { AgentPage } from '../pages/agent.page.js';
import { SessionSearchPage } from '../pages/session-search.page.js';
import { AgentDirectoryIds, AgentDirectoryObservation } from '../questions/agent-directory.question.js';
import { AgentDraftRuntime } from '../questions/subagents.question.js';
import { EnterChat } from './chat.task.js';
import { RememberUnfilteredSessionList, RestoreSessionSearchUi } from './session-search.task.js';

export const OpenAgentManagementFromSessions = () => Task.where('#actor opens Agent management through the session sidebar add entry without creating an Agent',
  RememberUnfilteredSessionList(), PrepareAgentDirectory(),
  Ensure.that(AgentPage.createDialogs.count(), equals(0)),
  Wait.until(SessionSearchPage.addAgent, isEnabled()), Click.on(SessionSearchPage.addAgent),
  Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.myAgentsTab, isVisible()),
  Ensure.that(Attribute.called('data-state').of(AgentPage.myAgentsTab), equals('active')),
  Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.newAgent, isEnabled()), Wait.until(AgentPage.grid, isVisible()),
  Ensure.that(AgentDraftRuntime(), matches(/^(OpenClaw|Matcha Agent)$/)),
  Ensure.that(Value.of(AgentPage.search), equals('')), Ensure.that(AgentPage.createDialogs.count(), equals(0)),
  Check.whether(AgentDraftRuntime(), equals('OpenClaw')).andIfSo(
    Wait.until(Text.ofAll(AgentPage.ids), equals(AgentDirectoryIds('openclaw'))),
    notes().set('agentDirectoryObservation', AgentDirectoryObservation()), ObserveAgentDirectory('openclaw', 'sidebar-entry'),
  ).otherwise(
    Wait.until(Text.ofAll(AgentPage.ids), equals(AgentDirectoryIds('matcha-agent'))),
    notes().set('agentDirectoryObservation', AgentDirectoryObservation()), ObserveAgentDirectory('matcha-agent', 'sidebar-entry'),
  ),
);
export const ReturnFromSessionAgentManagement = () => Task.where('#actor returns through Chat navigation and restores the original session sidebar and conversation',
  EnterChat(), RestoreSessionSearchUi(),
);

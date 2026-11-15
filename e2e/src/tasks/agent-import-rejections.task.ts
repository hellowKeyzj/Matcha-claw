import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, isEnabled, isVisible } from '@serenity-js/web';
import {
  ConfirmAgentImportFactsUnchanged, ObserveRejectedAgentImport, PrepareAgentImportRejections, SelectRejectedAgentImport,
} from '../interactions/subagents.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { AgentPage } from '../pages/agent.page.js';
import { SubagentsPage } from '../pages/subagents.page.js';
import {
  AgentDraftRuntime, AgentDraftSidebarCollapsed, AgentDraftUiState, AgentImportExpectedError, AgentImportRejectionsWerePrepared,
} from '../questions/subagents.question.js';
import { EnterChat } from './chat.task.js';
import { RestoreSubagentManagement } from './subagents.task.js';

const RejectImport = (id: string, runtime: 'openclaw' | 'matcha-agent') => Task.where(`#actor rejects the exact ${runtime} ${id} file through the normal import button`,
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.importErrors.count(), equals(0)),
  Wait.until(SubagentsPage.importAgent, isEnabled()), SelectRejectedAgentImport(id, runtime),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.importError(AgentImportExpectedError(id)), isVisible()),
  Ensure.that(SubagentsPage.editDialogs.count(), equals(0)), Ensure.that(AgentPage.createDialogs.count(), equals(0)), ObserveRejectedAgentImport(id, runtime),
);
const RejectPeerImports = (runtime: 'openclaw' | 'matcha-agent', label: string) => Task.where(`#actor verifies ${label} schema, version and required-name import validation`,
  Click.on(AgentPage.runtime(label)), Wait.until(AgentDraftRuntime(), equals(label)), Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.importAgent, isEnabled()),
  RejectImport('schema', runtime), RejectImport('version', runtime), RejectImport('name', runtime),
);

export const OpenAgentImportRejections = () => Task.where('#actor records Agent presentation and both native baselines before selecting invalid files',
  EnterChat(), notes().set('agentDraftSidebarCollapsed', AgentDraftSidebarCollapsed()),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.myAgentsTab, isVisible()),
  notes().set('subagentOriginalTab', Attribute.called('data-state').of(AgentPage.myAgentsTab)), Click.on(AgentPage.myAgentsTab),
  notes().set('agentDraftUi', AgentDraftUiState()), PrepareAgentImportRejections(),
);
export const RejectInvalidPeerAgentImports = () => Task.where('#actor checks both native runtimes reject invalid config packages before any create, plus unsupported Matcha skill import',
  RejectPeerImports('openclaw', 'OpenClaw'), RejectPeerImports('matcha-agent', 'Matcha Agent'), RejectImport('native-skills', 'matcha-agent'),
);
export const RestoreAgentImportPresentation = () => Task.where('#actor restores original Agent presentation without deleting any files or native resource',
  RestoreSubagentManagement(),
);
export const ConfirmAgentImportFacts = () => Task.where('#actor independently checks original Agent files, configuration, catalogs, routing and avatars after rejected imports',
  Check.whether(AgentImportRejectionsWerePrepared(), equals(true)).andIfSo(EnterChat(), ConfirmAgentImportFactsUnchanged()),
);

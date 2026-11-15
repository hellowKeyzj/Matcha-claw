import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Clear, Click, Enter, Value, isEnabled, isVisible } from '@serenity-js/web';
import { ConfirmAgentBasicRestored, ObserveOwnedAgentBasic, ObserveOwnedAgentJourney, ReconcileOwnedAgentBasicName, ReloadSubagentProjection } from '../interactions/subagents.interaction.js';
import { SubagentsPage } from '../pages/subagents.page.js';
import { WorkspaceAgentCardSelector, WorkspaceAgentWasCreated } from '../questions/agent.question.js';
import { AgentPersonaBasic } from '../questions/subagents.question.js';
import { EnterChat } from './chat.task.js';
import { CleanUpIndependentSubagent, CreateIndependentSubagent, OpenSubagents } from './subagents.task.js';

const Expected = () => notes<{ agentBasicExpected: { name: string; description: string } }>().get('agentBasicExpected');
const OpenOwnedBasicEditor = () => Task.where('#actor opens only its confirmed non-default OpenClaw Agent editor',
  OpenSubagents(), Click.on(SubagentsPage.edit(WorkspaceAgentCardSelector())), Wait.until(SubagentsPage.editDialogs.count(), equals(1)),
  Wait.until(SubagentsPage.editName, isVisible()), Ensure.that(Attribute.called('readonly').of(SubagentsPage.editName), equals(null)),
);
const RecordBasic = (phase: 'created' | 'saved' | 'reloaded') => Task.where(`#actor records ${phase} fields and independent native basic-info facts`,
  notes().set('agentBasicFields', AgentPersonaBasic()), ObserveOwnedAgentBasic(phase), ObserveOwnedAgentJourney(`basic-${phase}`),
);
const CheckSaved = (phase: 'saved' | 'reloaded') => Task.where(`#actor checks exact ${phase} name and multiline description`,
  Ensure.that(Value.of(SubagentsPage.editName), equals(Expected().name)),
  Ensure.that(Value.of(SubagentsPage.editDescription), equals(Expected().description)), RecordBasic(phase),
  Click.on(SubagentsPage.close), Wait.until(SubagentsPage.editDialogs.count(), equals(0)),
);

export const CreateBasicTestAgent = () => Task.where('#actor creates one owned OpenClaw Agent with the authorized luna model and records its basic baseline',
  CreateIndependentSubagent('basic'), OpenOwnedBasicEditor(), RecordBasic('created'),
);
export const SaveOwnedAgentBasic = () => Task.where('#actor saves only the owned Agent name and multiline description through its normal form',
  Clear.theValueOf(SubagentsPage.editName), Enter.theValue(Expected().name).into(SubagentsPage.editName),
  Enter.theValue(Expected().description).into(SubagentsPage.editDescription), Wait.until(SubagentsPage.save, isEnabled()), Click.on(SubagentsPage.save),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.editDialogs.count(), equals(0)),
  notes().set('workspaceAgentName', Expected().name), OpenOwnedBasicEditor(), CheckSaved('saved'),
  ReloadSubagentProjection(), OpenOwnedBasicEditor(), CheckSaved('reloaded'),
);
export const ConfirmAgentBasicFacts = () => Task.where('#actor confirms original native display configuration and avatar stores independently of UI cleanup',
  EnterChat(), ConfirmAgentBasicRestored(),
);
export const CleanUpBasicTestAgent = () => Task.where('#actor resolves exact same-call basic-info results before deleting only its originally confirmed Agent',
  Check.whether(WorkspaceAgentWasCreated(), equals(true)).andIfSo(ReconcileOwnedAgentBasicName()), CleanUpIndependentSubagent(),
);

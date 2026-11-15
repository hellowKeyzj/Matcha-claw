import { Ensure, equals, matches } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, isEnabled, isVisible } from '@serenity-js/web';
import { ConfirmAgentAvatarsRestored, ObserveMatchaAgentAvatar, ObserveOwnedAgentAvatar, ReloadSubagentProjection } from '../interactions/subagents.interaction.js';
import { SubagentsPage } from '../pages/subagents.page.js';
import { WorkspaceAgentCardSelector } from '../questions/agent.question.js';
import { AgentEditAvatarObservation } from '../questions/subagents.question.js';
import { CreateIndependentMatchaAgent, OpenOwnedMatchaEditor } from './matcha-agent-lifecycle.task.js';
import { CreateIndependentSubagent, OpenSubagents } from './subagents.task.js';

const OpenOwnedAvatarEditor = (runtime: 'openclaw' | 'matcha-agent') => Task.where('#actor opens only its confirmed new Agent avatar editor',
  ...(runtime === 'openclaw' ? [OpenSubagents(), Click.on(SubagentsPage.edit(WorkspaceAgentCardSelector()))] : [OpenOwnedMatchaEditor()]),
  Wait.until(SubagentsPage.editDialogs.count(), equals(1)),
  Wait.until(SubagentsPage.editName, isVisible()), Wait.until(SubagentsPage.editAvatarOptions.count(), equals(12)),
);
const RecordAvatar = (phase: string, runtime: 'openclaw' | 'matcha-agent') => Task.where(`#actor records the exact ${phase} avatar choice and native no-write evidence`,
  notes().set('agentEditAvatar', AgentEditAvatarObservation()), runtime === 'openclaw' ? ObserveOwnedAgentAvatar(phase) : ObserveMatchaAgentAvatar(phase),
);
const RevealPersistedChoice = () => Task.where('#actor shows the saved avatar batch without changing the selection',
  Click.on(SubagentsPage.editRefreshAvatars),
  Wait.until(Attribute.called('aria-label').of(SubagentsPage.editAvatarOption(0)), matches(/:page:1:option:0$/)),
);

export const CreateAvatarTestAgent = (runtime: 'openclaw' | 'matcha-agent' = 'openclaw') => Task.where('#actor creates a unique owned Agent without model execution',
  runtime === 'openclaw' ? CreateIndependentSubagent('avatar') : CreateIndependentMatchaAgent('avatar'),
  runtime === 'openclaw' ? ObserveOwnedAgentAvatar('created', false) : ObserveMatchaAgentAvatar('created', false),
);
export const SaveOwnedAgentAvatar = (runtime: 'openclaw' | 'matcha-agent' = 'openclaw') => Task.where('#actor changes three edit styles, next batch and a non-first avatar, then saves only local presentation',
  OpenOwnedAvatarEditor(runtime), RecordAvatar('initial', runtime),
  Click.on(SubagentsPage.editAvatarStyle('bottts')), RecordAvatar('bottts', runtime),
  Click.on(SubagentsPage.editAvatarStyle('botttsNeutral')), RevealPersistedChoice(),
  Click.on(SubagentsPage.editAvatarOption(4)), RecordAvatar('draft-selected', runtime),
  Wait.until(SubagentsPage.save, isEnabled()), Click.on(SubagentsPage.save),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.editDialogs.count(), equals(0)),
  runtime === 'openclaw' ? ObserveOwnedAgentAvatar('saved', false) : ObserveMatchaAgentAvatar('saved', false),
);
export const ReopenAndReloadOwnedAgentAvatar = (runtime: 'openclaw' | 'matcha-agent' = 'openclaw') => Task.where('#actor verifies the saved style, seed and decoded preview on reopen and the same-Electron reload',
  OpenOwnedAvatarEditor(runtime), RevealPersistedChoice(), RecordAvatar('reopened', runtime),
  Click.on(SubagentsPage.close), Wait.until(SubagentsPage.editDialogs.count(), equals(0)),
  ReloadSubagentProjection(), OpenOwnedAvatarEditor(runtime), RevealPersistedChoice(), RecordAvatar('reloaded', runtime),
  Click.on(SubagentsPage.close), Ensure.that(SubagentsPage.editDialogs.count(), equals(0)),
);
export const ConfirmAgentAvatarFacts = () => Task.where('#actor checks runtime-scoped avatar storage restoration independently of native cleanup',
  ConfirmAgentAvatarsRestored(),
);

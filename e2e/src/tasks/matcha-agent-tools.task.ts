import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Select, isEnabled } from '@serenity-js/web';
import { ObserveMatchaAgentTools, ReloadSubagentProjection } from '../interactions/subagents.interaction.js';
import { SubagentsPage } from '../pages/subagents.page.js';
import { MatchaAgentToolObservation } from '../questions/subagents.question.js';
import { CreateIndependentMatchaAgent, OpenOwnedMatchaEditor } from './matcha-agent-lifecycle.task.js';

const OpenTools = () => Task.where('#actor opens the confirmed owned Matcha Agent native tool-availability configuration',
  OpenOwnedMatchaEditor(), Click.on(SubagentsPage.toolsTab), Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.nativeToolsInherit, isEnabled()),
);
const RecordTools = (phase: 'created' | 'configured' | 'reloaded' | 'restored') => Task.where(`#actor records ${phase} complete native tool view and original basic information`,
  notes().set('matchaToolsUi', MatchaAgentToolObservation()), ObserveMatchaAgentTools(phase),
);
const SaveTools = () => Task.where('#actor saves the current native tool-availability configuration only once through the normal form',
  Wait.until(SubagentsPage.save, isEnabled()), Click.on(SubagentsPage.save),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.editDialogs.count(), equals(0)),
);
const CloseTools = () => Task.where('#actor closes the owned editor without any additional write',
  Click.on(SubagentsPage.close), Wait.until(SubagentsPage.editDialogs.count(), equals(0)),
);

export const CreateMatchaToolTestAgent = () => Task.where('#actor creates one native-managed Matcha Agent and records inherited tool defaults without model execution',
  CreateIndependentMatchaAgent('tools'), OpenTools(), RecordTools('created'),
);
export const SaveAndReloadMatchaToolProfile = () => Task.where('#actor saves an explicit empty native tool list, then verifies reopen and same-Renderer reload',
  Ensure.that(Attribute.called('aria-checked').of(SubagentsPage.nativeToolsInherit), equals('true')),
  Click.on(SubagentsPage.nativeToolsInherit), Select.value('native').from(SubagentsPage.nativeToolProfile), SaveTools(),
  OpenTools(), RecordTools('configured'), CloseTools(), ReloadSubagentProjection(), OpenTools(), RecordTools('reloaded'),
);
export const RestoreMatchaToolInheritance = () => Task.where('#actor restores native default tool inheritance and verifies it after another same-Renderer reload',
  Ensure.that(Attribute.called('aria-checked').of(SubagentsPage.nativeToolsInherit), equals('false')),
  Click.on(SubagentsPage.nativeToolsInherit), SaveTools(), ReloadSubagentProjection(), OpenTools(), RecordTools('restored'), CloseTools(),
);

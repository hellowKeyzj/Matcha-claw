import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Select, Text, Value, isEnabled, isVisible } from '@serenity-js/web';
import {
  ObserveMatchaAgentTemplate, ObserveMatchaAgentTemplatePreview, RecoverMatchaAgent,
  ReloadSubagentProjection, SubmitMatchaAgentTemplate,
} from '../interactions/subagents.interaction.js';
import { AgentPage } from '../pages/agent.page.js';
import { SubagentsPage } from '../pages/subagents.page.js';
import {
  AgentDraftRuntime, AgentPersonaBasic, AgentPersonaObservation, AgentTemplatePreviewObservation,
  MatchaAgentName, MatchaAgentWasConfirmed, MatchaTemplateContent, MatchaTemplateId,
} from '../questions/subagents.question.js';
import { OpenAgentTemplateJourney } from './agent-templates.task.js';
import { OpenOwnedMatchaEditor } from './matcha-agent-lifecycle.task.js';

const ReadTemplateFile = (phase: 'opened' | 'reopened' | 'reloaded', name: string) => Task.where(`#actor reads the full applied ${name} in ${phase}`,
  Click.on(SubagentsPage.personaFile(name)), Ensure.that(Text.of(SubagentsPage.personaHeading), equals(name)),
  Wait.upTo(Duration.ofSeconds(45)).until(Text.of(SubagentsPage.personaContent), equals(MatchaTemplateContent(name))),
  notes().set('agentPersonaObservation', AgentPersonaObservation()), ObserveMatchaAgentTemplate(phase, name),
);
const ViewAppliedTemplate = (phase: 'opened' | 'reopened' | 'reloaded') => Task.where(`#actor verifies four exact template files in ${phase} and closes without saving`,
  Click.on(SubagentsPage.basicTab), notes().set('agentPersonaBasic', AgentPersonaBasic()),
  Ensure.that(Value.of(SubagentsPage.editName), equals(MatchaAgentName())), Ensure.that(Value.of(SubagentsPage.editModel), equals('')),
  Click.on(SubagentsPage.personaTab), Wait.until(SubagentsPage.personaFiles.count(), equals(4)),
  ...['AGENTS.md', 'SOUL.md', 'USER.md', 'MEMORY.md'].map(name => ReadTemplateFile(phase, name)),
  Click.on(SubagentsPage.basicTab), Ensure.that(AgentPersonaBasic(), equals(notes().get('agentPersonaBasic'))),
  Click.on(SubagentsPage.close), Wait.until(SubagentsPage.editDialogs.count(), equals(0)),
);

export const ApplyOwnedMatchaTemplate = () => Task.where('#actor applies a real unowned template once and confirms the native UUID and complete persona content',
  OpenAgentTemplateJourney('matcha-application'), Click.on(AgentPage.runtime('Matcha Agent')), Wait.until(AgentDraftRuntime(), equals('Matcha Agent')),
  Select.value('all').from(SubagentsPage.templateCategory), Clear.theValueOf(SubagentsPage.templateSearch),
  Enter.theValue(MatchaTemplateId()).into(SubagentsPage.templateSearch), Wait.until(SubagentsPage.templateCards.count(), equals(1)),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateView(0), isEnabled()), Click.on(SubagentsPage.templateView(0)),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateDialog, isVisible()), Wait.until(SubagentsPage.templateModel, isEnabled()),
  Ensure.that(Value.of(SubagentsPage.templateModel), equals('')), Wait.until(SubagentsPage.templateApply, isEnabled()),
  notes().set('agentTemplatePreview', AgentTemplatePreviewObservation()), ObserveMatchaAgentTemplatePreview(), SubmitMatchaAgentTemplate(),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateDialogs.count(), equals(0)),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.editDialogs.count(), equals(1)), RecoverMatchaAgent(), Ensure.that(MatchaAgentWasConfirmed(), equals(true)),
  ViewAppliedTemplate('opened'),
);
export const ReopenAndReloadMatchaTemplate = () => Task.where('#actor verifies the applied template after reopening and same-Electron Renderer reload',
  OpenOwnedMatchaEditor(), ViewAppliedTemplate('reopened'), ReloadSubagentProjection(), OpenOwnedMatchaEditor(), ViewAppliedTemplate('reloaded'),
);

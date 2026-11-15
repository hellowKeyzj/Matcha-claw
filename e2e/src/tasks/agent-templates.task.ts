import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Clear, Click, Enter, Select, isEnabled, isVisible } from '@serenity-js/web';
import {
  ConfirmAgentTemplatesUnchanged, ExpandTemplateCatalog, ObserveTemplateCatalog,
  ObserveTemplatePreview, PrepareAgentTemplates, PrepareMatchaAgentTemplate,
} from '../interactions/subagents.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { AgentPage } from '../pages/agent.page.js';
import { SubagentsPage } from '../pages/subagents.page.js';
import {
  AgentDraftRuntime, AgentDraftSidebarCollapsed, AgentTemplateFilteredCount, AgentTemplateObservation, AgentTemplateOriginalRuntime,
  AgentTemplateOriginalTab, AgentTemplateOriginalUi, AgentTemplatePreviewObservation, AgentTemplateSelectedTab, AgentTemplateSidebarWasCollapsed,
  AgentTemplateTarget, AgentTemplateUiState, AgentTemplateUiWasSaved, AgentTemplatesWerePrepared,
} from '../questions/subagents.question.js';
import { EnterChat } from './chat.task.js';

const RecordCatalog = (phase: string) => Task.where(`#actor records the complete ${phase} template projection`,
  notes().set('agentTemplateObservation', AgentTemplateObservation()), Ensure.that(SubagentsPage.templateErrors.count(), equals(0)), ObserveTemplateCatalog(phase),
);
const SelectRuntime = (name: string) => Task.where(`#actor selects the current ${name} template owner`,
  Click.on(AgentPage.runtime(name)), Wait.until(AgentDraftRuntime(), equals(name)),
  Wait.upTo(Duration.ofSeconds(45)).until(AgentPage.myAgentsTab, isEnabled()),
);
const PreviewTemplate = (runtime: 'openclaw' | 'matcha-agent', phase: string) => Task.where(`#actor opens and cancels the exact ${runtime} template preview`,
  Click.on(SubagentsPage.templateView(0)), Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateDialog, isVisible()),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateModel, isEnabled()),
  Check.whether(runtime, equals('openclaw')).andIfSo(Select.value(AgentTemplateTarget().model).from(SubagentsPage.templateModel)),
  Wait.until(SubagentsPage.templateApply, isEnabled()), notes().set('agentTemplatePreview', AgentTemplatePreviewObservation()), ObserveTemplatePreview(runtime, phase),
  Click.on(SubagentsPage.templateCancel), Wait.until(SubagentsPage.templateDialogs.count(), equals(0)),
);

export const OpenAgentTemplateJourney = (purpose: 'preview' | 'matcha-application' = 'preview') => Task.where('#actor saves template presentation and native baselines through normal Agent navigation',
  EnterChat(), notes().set('agentTemplateSidebarCollapsed', AgentDraftSidebarCollapsed()),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templatesTab, isVisible()),
  notes().set('agentTemplateOriginalTab', AgentTemplateSelectedTab()), notes().set('agentTemplateOriginalRuntime', AgentDraftRuntime()),
  Click.on(SubagentsPage.templatesTab), Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateSearch, isVisible()),
  notes().set('agentTemplateOriginalUi', AgentTemplateUiState()),
  Check.whether(purpose, equals('preview')).andIfSo(PrepareAgentTemplates()).otherwise(PrepareMatchaAgentTemplate()),
);
export const BrowseAgentTemplateLibrary = () => Task.where('#actor browses the full catalog, categories, exact and empty searches and both runtime previews without applying',
  SelectRuntime('OpenClaw'), Select.value('all').from(SubagentsPage.templateCategory), Clear.theValueOf(SubagentsPage.templateSearch),
  Click.on(SubagentsPage.templateGrid), Wait.upTo(Duration.ofSeconds(45)).until(AgentTemplateFilteredCount(), equals(AgentTemplateTarget().total)),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateView(0), isEnabled()), ExpandTemplateCatalog(),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateCards.count(), equals(AgentTemplateTarget().total)), RecordCatalog('all-grid'),
  Click.on(SubagentsPage.templateList), Ensure.that(Attribute.called('aria-pressed').of(SubagentsPage.templateList), equals('true')), RecordCatalog('all-list'),
  Select.value(AgentTemplateTarget().category).from(SubagentsPage.templateCategory),
  Wait.upTo(Duration.ofSeconds(45)).until(AgentTemplateFilteredCount(), equals(AgentTemplateTarget().categoryCount)), ExpandTemplateCatalog(),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateCards.count(), equals(AgentTemplateTarget().categoryCount)), RecordCatalog('category'),
  Select.value('all').from(SubagentsPage.templateCategory), Enter.theValue(AgentTemplateTarget().id).into(SubagentsPage.templateSearch),
  Wait.until(SubagentsPage.templateCards.count(), equals(1)), RecordCatalog('exact-id'),
  PreviewTemplate('openclaw', 'opened'), PreviewTemplate('openclaw', 'reopened'),
  SelectRuntime('Matcha Agent'), Wait.until(SubagentsPage.templateCards.count(), equals(1)),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateView(0), isEnabled()), RecordCatalog('matcha-exact-id'),
  PreviewTemplate('matcha-agent', 'opened'), PreviewTemplate('matcha-agent', 'reopened'),
  Clear.theValueOf(SubagentsPage.templateSearch), Enter.theValue('e2e-template-no-match-8c91fca0').into(SubagentsPage.templateSearch),
  Wait.until(SubagentsPage.templateCards.count(), equals(0)), RecordCatalog('empty-search'),
  Clear.theValueOf(SubagentsPage.templateSearch), Wait.upTo(Duration.ofSeconds(45)).until(AgentTemplateFilteredCount(), equals(AgentTemplateTarget().total)), ExpandTemplateCatalog(),
  Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateCards.count(), equals(AgentTemplateTarget().total)), RecordCatalog('cleared-search'),
);
export const RestoreAgentTemplateJourney = () => Task.where('#actor cancels previews and restores template UI, tab, runtime and sidebar',
  Check.whether(SubagentsPage.templateDialogs.count(), equals(1)).andIfSo(
    Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateCancel, isEnabled()), Click.on(SubagentsPage.templateCancel),
    Wait.until(SubagentsPage.templateDialogs.count(), equals(0)),
  ),
  Check.whether(AgentTemplateUiWasSaved(), equals(true)).andIfSo(
    EnterChat(), Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templatesTab, isVisible()),
    Click.on(SubagentsPage.templatesTab), Wait.until(SubagentsPage.templateSearch, isVisible()),
    Select.value(AgentTemplateOriginalUi().category).from(SubagentsPage.templateCategory), Clear.theValueOf(SubagentsPage.templateSearch),
    Enter.theValue(AgentTemplateOriginalUi().search).into(SubagentsPage.templateSearch),
    Check.whether(AgentTemplateOriginalUi().list, equals(true)).andIfSo(Click.on(SubagentsPage.templateList)).otherwise(Click.on(SubagentsPage.templateGrid)),
    Ensure.that(AgentTemplateUiState(), equals(AgentTemplateOriginalUi())), Click.on(AgentPage.runtime(AgentTemplateOriginalRuntime())),
    Wait.until(AgentDraftRuntime(), equals(AgentTemplateOriginalRuntime())),
    Check.whether(AgentTemplateOriginalTab(), equals('active')).andIfSo().otherwise(Click.on(AgentPage.myAgentsTab)),
    Ensure.that(AgentTemplateSelectedTab(), equals(AgentTemplateOriginalTab())),
  ),
  EnterChat(),
  Check.whether(AgentTemplateUiWasSaved(), equals(true)).andIfSo(
    Check.whether(AgentTemplateSidebarWasCollapsed(), equals(true)).andIfSo(Click.on(AccountPage.collapseSidebar)),
    Ensure.that(AgentDraftSidebarCollapsed(), equals(AgentTemplateSidebarWasCollapsed())),
  ),
);
export const ConfirmAgentTemplateFacts = () => Task.where('#actor independently verifies final native facts even if UI cleanup failed',
  Check.whether(AgentTemplatesWerePrepared(), equals(true)).andIfSo(EnterChat(), ConfirmAgentTemplatesUnchanged()),
);

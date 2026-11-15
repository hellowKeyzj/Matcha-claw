import { Duration, Interaction, Wait, notes } from '@serenity-js/core';
import { equals, isGreaterThan } from '@serenity-js/assertions';
import { Attribute, Click, Scroll, Text } from '@serenity-js/web';
import { Subagents, type MatchaAgentSlot } from '../abilities/subagents.ability.js';
import { AgentPage } from '../pages/agent.page.js';
import { SubagentsPage } from '../pages/subagents.page.js';

export const PrepareAgentTemplates = () => Interaction.where('#actor reads the complete public template catalog and native facts before previewing', async actor => {
  await notes().set('agentTemplates', await actor.abilityTo(Subagents).prepareTemplates()).performAs(actor);
});
export const ExpandTemplateCatalog = () => Interaction.where('#actor scrolls the last real template card to trigger the native infinite-scroll boundary', async actor => {
  const total = await actor.answer(notes<{ agentTemplates: { total: number } }>().get('agentTemplates').total);
  for (let attempt = 0; attempt < Math.ceil(total / 18) + 1; attempt += 1) {
    if (await actor.answer(SubagentsPage.templateMoreButtons.count()) === 0) return;
    const count = await actor.answer(SubagentsPage.templateCards.count());
    await Scroll.to(SubagentsPage.templateCard(count - 1)).performAs(actor);
    await Wait.upTo(Duration.ofSeconds(45)).until(SubagentsPage.templateCards.count(), isGreaterThan(count)).performAs(actor);
  }
  await Wait.until(SubagentsPage.templateMoreButtons.count(), equals(0)).performAs(actor);
});
export const ObserveTemplateCatalog = (phase: string) => Interaction.where(`#actor verifies ${phase} template cards and unchanged native facts`, async actor => {
  const ui = await actor.answer(notes<{ agentTemplateObservation: Parameters<Subagents['observeTemplates']>[1] }>().get('agentTemplateObservation'));
  await actor.abilityTo(Subagents).observeTemplates(phase, ui);
});
export const ObserveTemplatePreview = (runtime: 'openclaw' | 'matcha-agent', phase: string) => Interaction.where(`#actor verifies ${runtime} ${phase} preview against the exact public detail`, async actor => {
  const ui = await actor.answer(notes<{ agentTemplatePreview: Parameters<Subagents['observeTemplatePreview']>[2] }>().get('agentTemplatePreview'));
  await actor.abilityTo(Subagents).observeTemplatePreview(runtime, phase, ui);
});
export const ConfirmAgentTemplatesUnchanged = () => Interaction.where('#actor verifies final native Agent/session rosters and routing after template browsing', actor =>
  actor.abilityTo(Subagents).confirmTemplatesUnchanged(),
);

export const PrepareAgentPersona = () => Interaction.where('#actor reads both native persona file sets before opening the real viewers', async actor => {
  await notes().set('agentPersona', await actor.abilityTo(Subagents).preparePersona()).performAs(actor);
});
export const ObserveAgentPersona = (runtime: 'openclaw' | 'matcha-agent', phase: string, name: string) => Interaction.where(`#actor verifies ${runtime} ${phase} ${name} against complete native content`, async actor => {
  const ui = await actor.answer(notes<{ agentPersonaObservation: Parameters<Subagents['observePersona']>[3] }>().get('agentPersonaObservation'));
  await actor.abilityTo(Subagents).observePersona(runtime, phase, name, ui);
});
export const ConfirmAgentPersonaUnchanged = () => Interaction.where('#actor independently verifies persona files, directories and routing after closing the viewers', actor =>
  actor.abilityTo(Subagents).confirmPersonaUnchanged(),
);

export const PrepareAgentImportRejections = () => Interaction.where('#actor creates owned invalid import files and records all native facts before selection', async actor => {
  await notes().set('agentImportRejections', await actor.abilityTo(Subagents).prepareImportRejections()).performAs(actor);
});
export const SelectRejectedAgentImport = (id: string, runtime: 'openclaw' | 'matcha-agent') => Interaction.where(`#actor arms the owned OS picker before normally clicking import for the exact ${runtime} ${id} input`, actor =>
  actor.abilityTo(Subagents).selectRejectedImport(id, runtime, () => Click.on(SubagentsPage.importAgent).performAs(actor)),
);
export const ObserveRejectedAgentImport = (id: string, runtime: 'openclaw' | 'matcha-agent') => Interaction.where(`#actor verifies the exact ${runtime} ${id} rejection without any native mutation`, async actor => {
  const input = await actor.answer(notes<{ agentImportRejections: { inputs: { id: string; expectedError: string }[] } }>().get('agentImportRejections'));
  const expected = input.inputs.find(value => value.id === id)?.expectedError;
  if (!expected) throw new Error('The rejected import input must be prepared before observing its error');
  const message = await actor.answer(Text.of(SubagentsPage.importError(expected)));
  await actor.abilityTo(Subagents).observeRejectedImport(runtime, id, message);
});
export const ConfirmAgentImportFactsUnchanged = () => Interaction.where('#actor independently checks all native facts and files after rejected imports', actor =>
  actor.abilityTo(Subagents).confirmImportRejectionsUnchanged(),
);

export const PrepareMatchaAgentTemplate = () => Interaction.where('#actor reads a real unowned four-file template and records both native peer baselines', async actor => {
  const prepared = await actor.abilityTo(Subagents).prepareMatchaTemplate();
  await notes().set('agentTemplates', prepared).performAs(actor);
  await notes().set('matchaLifecycle', prepared).performAs(actor);
  await notes().set('matchaTemplate', prepared).performAs(actor);
});
export const ObserveMatchaAgentTemplatePreview = () => Interaction.where('#actor verifies the exact native-managed template preview before applying it', async actor => {
  const ui = await actor.answer(notes<{ agentTemplatePreview: Parameters<Subagents['observeMatchaTemplatePreview']>[0] }>().get('agentTemplatePreview'));
  await actor.abilityTo(Subagents).observeMatchaTemplatePreview(ui);
});
export const SubmitMatchaAgentTemplate = () => Interaction.where('#actor applies the exact template once through the normal confirmation button', async actor => {
  await actor.abilityTo(Subagents).submitMatchaCreate();
  await Click.on(SubagentsPage.templateApply).performAs(actor);
});
export const ObserveMatchaAgentTemplate = (phase: 'opened' | 'reopened' | 'reloaded', name: string) => Interaction.where(`#actor verifies all exact template file bytes and the ${phase} ${name} viewer`, async actor => {
  const ui = await actor.answer(notes<{ agentPersonaObservation: Parameters<Subagents['observeMatchaTemplate']>[2] }>().get('agentPersonaObservation'));
  await actor.abilityTo(Subagents).observeMatchaTemplate(phase, name, ui);
});

export const PrepareMatchaAgentLifecycle = (purpose: Exclude<Parameters<Subagents['prepareMatchaLifecycle']>[0], 'template'> = 'basic', slot: MatchaAgentSlot = 'primary') => Interaction.where('#actor records both peer directories before creating one unique Matcha Agent', async actor => {
  await notes().set(slot === 'primary' ? 'matchaLifecycle' : 'matchaPeerLifecycle', await actor.abilityTo(Subagents).prepareMatchaLifecycle(purpose, slot)).performAs(actor);
});
export const SubmitMatchaAgentCreate = (slot: MatchaAgentSlot = 'primary') => Interaction.where('#actor submits the owned Matcha create exactly once through the real form', async actor => {
  await actor.abilityTo(Subagents).submitMatchaCreate(slot);
  await Click.on(AgentPage.create).performAs(actor);
});
export const ConfirmMatchaAgent = (slot: MatchaAgentSlot = 'primary') => Interaction.where('#actor confirms the newly created Matcha UUID against its exact native call result', async actor => {
  const name = await actor.answer(notes<Record<'matchaLifecycle' | 'matchaPeerLifecycle', { name: string }>>().get(slot === 'primary' ? 'matchaLifecycle' : 'matchaPeerLifecycle').name);
  const id = await actor.abilityTo(Subagents).confirmMatchaAgent(await actor.answer(Text.of(AgentPage.idForName(name))), slot);
  if (!id) throw new Error('The Matcha form closed without a confirmed owned Agent');
  await notes().set(slot === 'primary' ? 'matchaOwnedAgentId' : 'matchaPeerAgentId', id).performAs(actor);
});
export const RecoverMatchaAgent = (slot: MatchaAgentSlot = 'primary') => Interaction.where('#actor reconciles only the original Matcha create before precise cleanup, without resending', async actor => {
  const saved = notes<Record<'matchaOwnedAgentId' | 'matchaPeerAgentId', string>>();
  const key = slot === 'primary' ? 'matchaOwnedAgentId' : 'matchaPeerAgentId';
  if (await actor.answer(saved.has(key))) return;
  const id = await actor.abilityTo(Subagents).confirmMatchaAgent(undefined, slot);
  if (id) await saved.set(key, id).performAs(actor);
});
export const SubmitMatchaAgentDelete = (slot: MatchaAgentSlot = 'primary') => Interaction.where('#actor submits deletion only for its exact confirmed Matcha Agent, once', async actor => {
  const id = await actor.answer(notes<Record<'matchaOwnedAgentId' | 'matchaPeerAgentId', string>>().get(slot === 'primary' ? 'matchaOwnedAgentId' : 'matchaPeerAgentId'));
  await actor.abilityTo(Subagents).submitMatchaDelete(id, slot);
  await Click.on(AgentPage.delete).performAs(actor);
});
export const ObserveMatchaAgentLifecycle = (phase: 'created' | 'saved' | 'reloaded' | 'deleted', withEditor = false, slot: MatchaAgentSlot = 'primary') => Interaction.where(`#actor verifies Matcha ${phase} native results, persisted basic information and peer isolation`, async actor => {
  const ui = withEditor ? await actor.answer(notes<{ matchaBasic: Parameters<Subagents['observeMatchaLifecycle']>[1] }>().get('matchaBasic')) : undefined;
  await actor.abilityTo(Subagents).observeMatchaLifecycle(phase, ui, slot);
});
export const ObserveMatchaAgentTools = (phase: 'created' | 'configured' | 'reloaded' | 'restored') => Interaction.where(`#actor verifies exact persisted native tool configuration at ${phase}`, async actor => {
  const ui = await actor.answer(notes<{ matchaToolsUi: Parameters<Subagents['observeMatchaTools']>[1] }>().get('matchaToolsUi'));
  await actor.abilityTo(Subagents).observeMatchaTools(phase, ui);
});
export const ReconcileMatchaAgentResults = () => Interaction.where('#actor resolves original same-call native mutations before any owned-Agent deletion', actor =>
  actor.abilityTo(Subagents).reconcileMatchaMutations(),
);
export const ObserveEmptyMatchaSessionGroup = () => Interaction.where('#actor confirms that the exact new Matcha Agent has no native sessions and did not change either catalog or routing', actor =>
  actor.abilityTo(Subagents).observeEmptyMatchaSessionGroup(),
);
export const ConfirmMatchaAgentFacts = () => Interaction.where('#actor independently verifies original native Agent/session/configuration and avatar facts after cleanup', actor =>
  actor.abilityTo(Subagents).confirmMatchaLifecycleRestored(),
);

export const PrepareAgentDrafts = () => Interaction.where('#actor records both native Agent and session rosters plus the authorized model before drafting', async actor => {
  await notes().set('agentDraft', await actor.abilityTo(Subagents).prepareDrafts()).performAs(actor);
});

export const ObserveAgentDraft = (runtime: 'openclaw' | 'matcha-agent', phase: string) => Interaction.where(`#actor independently verifies ${runtime} ${phase} did not mutate native facts`, async actor => {
  const ui = await actor.answer(notes<{ agentDraftObservation: Parameters<Subagents['observeDraft']>[2] }>().get('agentDraftObservation'));
  await actor.abilityTo(Subagents).observeDraft(runtime, phase, ui);
});

export const ConfirmAgentDraftsUnchanged = () => Interaction.where('#actor verifies both native Agent and session rosters and routing after cancelling all drafts', actor =>
  actor.abilityTo(Subagents).confirmDraftsUnchanged(),
);

export const ObserveOpenClawSubagentBoundary = () => Interaction.where('#actor reads the public OpenClaw roster and a unique missing Agent configuration', async actor => {
  await notes().set('subagentsBoundary', await actor.abilityTo(Subagents).inspectOpenClawBoundary()).performAs(actor);
});

export const ObserveNativeSubagentsAndRejection = () => Interaction.where('#actor reads the supported native roster and exact invalid-request rejection', async actor => {
  await notes().set('subagentsNative', await actor.abilityTo(Subagents).inspectNativeAndInvalidRequest()).performAs(actor);
});

export const ObserveDeletedSubagentRoute = () => Interaction.where('#actor probes only the deleted public Subagent route', async actor => {
  await notes().set('subagentsDeletedRoute', await actor.abilityTo(Subagents).inspectDeletedRoute()).performAs(actor);
});

export const ObserveKnownSubagentTemplate = () => Interaction.where('#actor reads a real catalog ID and the same public template detail without private fields', async actor => {
  await notes().set('subagentsTemplate', await actor.abilityTo(Subagents).inspectKnownTemplate()).performAs(actor);
});

export const RememberSubagentRoster = (purpose: 'configuration' | 'avatar' | 'basic' = 'configuration') => Interaction.where('#actor records the pre-creation public Agent identities', async actor => {
  await notes().set('subagentsPreviousIds', await actor.abilityTo(Subagents).rememberRoster(purpose)).performAs(actor);
});

export const ObserveOwnedAgentJourney = (phase: string) => Interaction.where(`#actor verifies ${phase} with exact Agent call results and unchanged peer facts`, async actor => {
  const saved = notes<{ workspaceAgentId: string; workspaceAgentName: string }>();
  await actor.abilityTo(Subagents).observeConfigurationJourney(await actor.answer(saved.get('workspaceAgentId')), phase, await actor.answer(saved.get('workspaceAgentName')));
});
export const ConfirmAgentConfigurationRestored = () => Interaction.where('#actor independently checks final Agent/session directories and model routing after cleanup', actor =>
  actor.abilityTo(Subagents).confirmConfigurationJourney(),
);

export const ObserveOwnedAgentBasic = (phase: 'created' | 'saved' | 'reloaded') => Interaction.where(`#actor verifies ${phase} basic information against native files, settings and presentation`, async actor => {
  const saved = notes<{ workspaceAgentId: string; agentBasicFields: Parameters<Subagents['observeBasic']>[2] }>();
  const expected = await actor.abilityTo(Subagents).observeBasic(await actor.answer(saved.get('workspaceAgentId')), phase, await actor.answer(saved.get('agentBasicFields')));
  await notes().set('agentBasicExpected', expected).performAs(actor);
});
export const ReconcileOwnedAgentBasicName = () => Interaction.where('#actor resolves the current native name only for the originally confirmed Agent before cleanup', async actor => {
  const saved = notes<{ workspaceAgentId: string }>();
  const name = await actor.abilityTo(Subagents).reconcileBasicName(await actor.answer(saved.get('workspaceAgentId')));
  await notes().set('workspaceAgentName', name).performAs(actor);
});
export const ConfirmAgentBasicRestored = () => Interaction.where('#actor independently verifies native display and avatar restoration after basic-info cleanup', actor =>
  actor.abilityTo(Subagents).confirmBasicRestored(),
);

export const ObserveOwnedAgentAvatar = (phase: string, withEditor = true) => Interaction.where(`#actor verifies the owned Agent avatar at ${phase} without a native configuration write`, async actor => {
  const saved = notes<{ workspaceAgentId: string; workspaceAgentName: string; agentEditAvatar: Parameters<Subagents['observeAvatar']>[2] }>();
  const agentId = await actor.answer(saved.get('workspaceAgentId'));
  await actor.abilityTo(Subagents).observeConfigurationJourney(agentId, `avatar-${phase}`, await actor.answer(saved.get('workspaceAgentName')));
  await actor.abilityTo(Subagents).observeAvatar(agentId, phase, withEditor ? await actor.answer(saved.get('agentEditAvatar')) : undefined);
});
export const ObserveMatchaAgentAvatar = (phase: string, withEditor = true) => Interaction.where(`#actor verifies the owned Matcha avatar at ${phase} and unchanged native facts`, async actor => {
  const ui = withEditor ? await actor.answer(notes<{ agentEditAvatar: Parameters<Subagents['observeAvatar']>[2] }>().get('agentEditAvatar')) : undefined;
  await actor.abilityTo(Subagents).observeMatchaAvatar(phase, ui);
});
export const ConfirmAgentAvatarsRestored = () => Interaction.where('#actor independently verifies only the temporary Agent avatar entry was removed', actor =>
  actor.abilityTo(Subagents).confirmAvatarRestored(),
);

export const ObserveOwnedSubagentConfiguration = () => Interaction.where('#actor reads only the owned Agent public skill and tool settings', async actor => {
  const agentId = await actor.answer(notes<{ workspaceAgentId: string }>().get('workspaceAgentId'));
  await notes().set('subagentsConfiguration', await actor.abilityTo(Subagents).inspectConfiguration(agentId)).performAs(actor);
});

export const ChooseExistingSubagentSkill = () => Interaction.where('#actor selects one already-installed Skill from the public options', async actor => {
  const agentId = await actor.answer(notes<{ workspaceAgentId: string }>().get('workspaceAgentId'));
  const choice = await actor.abilityTo(Subagents).chooseExistingSkill(agentId);
  await notes().set('subagentsSkillKey', choice.skillKey).performAs(actor);
  await notes().set('subagentsSkillName', choice.skillName).performAs(actor);
});

export const BoundSubagentSkillSelection = () => Interaction.where('#actor bounds its own Agent to exactly one existing Skill using the UI', async actor => {
  const displayName = await actor.answer(notes<{ subagentsSkillName: string }>().get('subagentsSkillName'));
  const switches = await actor.answer(SubagentsPage.skillSwitches);
  let selectedLabel: string | undefined;
  for (const skill of switches) {
    const label = await actor.answer(Attribute.called('aria-label').of(skill));
    if (await actor.answer(Attribute.called('aria-checked').of(skill)) === 'true') await Click.on(skill).performAs(actor);
    if (label === `切换技能 ${displayName}` || label === `Toggle skill ${displayName}`) selectedLabel = label;
  }
  if (!selectedLabel) throw new Error('The publicly selected existing Skill is missing from the real Agent editor');
  await notes().set('subagentsSkillLabel', selectedLabel).performAs(actor);
  await Click.on(SubagentsPage.skill(selectedLabel)).performAs(actor);
});

export const ReloadSubagentProjection = () => Interaction.where('#actor reloads the same Renderer without restarting Electron', actor =>
  actor.abilityTo(Subagents).reloadProjection(),
);

export const RecoverUnconfirmedSubagent = () => Interaction.where('#actor resolves only its unique new Agent before UI cleanup', async actor => {
  const notepad = notes<{ workspaceAgentName: string; workspaceAgentId: string; subagentsPreviousIds: string[] }>();
  if (!await actor.answer(notepad.has('workspaceAgentName')) || await actor.answer(notepad.has('workspaceAgentId'))) return;
  const name = await actor.answer(notepad.get('workspaceAgentName'));
  const id = await actor.abilityTo(Subagents).findCreatedAgent(name, await actor.answer(notepad.get('subagentsPreviousIds')));
  if (id) await notes().set('subagentsRecoveryId', id).performAs(actor);
});

import { Interaction, notes } from '@serenity-js/core';
import type { Answerable, AnswersQuestions } from '@serenity-js/core';
import { Attribute, Selected, Text } from '@serenity-js/web';
import { TeamPrompts } from '../abilities/team-prompts.ability.js';
import type { ExecutionExample, RepairExample, TeamPromptEditPhase } from '../abilities/team-prompts.ability.js';
import { AdvancedSettingsPage } from '../pages/advanced-settings.page.js';
import { TeamPromptsPage } from '../pages/team-prompts.page.js';

async function gate(actor: AnswersQuestions) {
  return {
    mode: await actor.answer(Attribute.called('data-state').of(AdvancedSettingsPage.toggle)),
    navigation: await actor.answer(TeamPromptsPage.navigationEntries.count()),
  };
}

export const PrepareTeamPromptDraft = () => Interaction.where('#actor captures the native prompt catalog and the original settings gate', async actor => {
  await notes().set('teamPromptBaseline', await actor.abilityTo(TeamPrompts).prepare(await gate(actor))).performAs(actor);
});
export const ObserveTeamPromptEditor = (phase: TeamPromptEditPhase, view: Answerable<Parameters<TeamPrompts['observeEditor']>[1]>) =>
  Interaction.where(`#actor checks the ${phase} prompt editor and save controls`, async actor => actor.abilityTo(TeamPrompts).observeEditor(phase, await actor.answer(view)));
export const ObserveTeamPromptPreview = (phase: 'original' | 'edited') => Interaction.where(`#actor matches the full ${phase} preview to its expected text and new native call`,
  actor => actor.abilityTo(TeamPrompts).observePreview(phase, TeamPromptsPage.previewSelector));
export const ObserveRepairExample = (phase: string, variant: RepairExample) => Interaction.where(`#actor verifies the ${phase} repair example and native preview receipt`,
  async actor => actor.abilityTo(TeamPrompts).observeRepairExample(phase, variant, await actor.answer(Selected.valueOf(TeamPromptsPage.rule)), TeamPromptsPage.previewSelector));
export const ObserveExecutionExample = (phase: string, variant: ExecutionExample) => Interaction.where(`#actor verifies the ${phase} node-execution example and native preview receipt`,
  async actor => actor.abilityTo(TeamPrompts).observeExecutionExample(phase, variant, await actor.answer(Selected.valueOf(TeamPromptsPage.rule)), TeamPromptsPage.previewSelector));
export const ObserveDesignEditor = (phase: Parameters<TeamPrompts['observeDesignEditor']>[0], view: Answerable<Omit<Parameters<TeamPrompts['observeDesignEditor']>[1], 'restoreEnabled'>>) =>
  Interaction.where(`#actor checks the ${phase} workflow design body and restore controls`, async actor => actor.abilityTo(TeamPrompts).observeDesignEditor(phase, {
    ...await actor.answer(view), restoreEnabled: await actor.answer(TeamPromptsPage.restoreDefault.isEnabled()),
  }));
export const ObserveDesignPreview = (phase: Parameters<TeamPrompts['observeDesignPreview']>[0]) =>
  Interaction.where(`#actor verifies the ${phase} workflow design protocol and native preview receipt`,
    actor => actor.abilityTo(TeamPrompts).observeDesignPreview(phase, TeamPromptsPage.previewSelector));
export const ObserveIntroductionEditor = (phase: Parameters<TeamPrompts['observeIntroductionEditor']>[0], view: Answerable<Parameters<TeamPrompts['observeIntroductionEditor']>[1]>) =>
  Interaction.where(`#actor checks the ${phase} member introduction body, slot counts and save controls`, async actor =>
    actor.abilityTo(TeamPrompts).observeIntroductionEditor(phase, await actor.answer(view), await actor.answer(Selected.valueOf(TeamPromptsPage.rule))));
export const ObserveIntroductionPreview = (phase: Parameters<TeamPrompts['observeIntroductionPreview']>[0]) =>
  Interaction.where(`#actor verifies the ${phase} member introduction assembly and native preview receipt`,
    actor => actor.abilityTo(TeamPrompts).observeIntroductionPreview(phase, TeamPromptsPage.previewSelector));
export const ConfirmTeamPromptGateRestored = () => Interaction.where('#actor verifies the original developer mode and prompt navigation were restored',
  async actor => actor.abilityTo(TeamPrompts).observeRestoredGate(await gate(actor)));
export const ConfirmTeamPromptsUnchanged = () => Interaction.where('#actor compares every native prompt and revision and confirms no new save call',
  actor => actor.abilityTo(TeamPrompts).confirmUnchanged());

export const BeginTeamPromptSave = () => Interaction.where('#actor anchors the only owned prompt save against the unchanged native catalog',
  actor => actor.abilityTo(TeamPrompts).beginSave());
export const ConfirmTeamPromptSaved = (reopened: boolean, editor: Answerable<Omit<Parameters<TeamPrompts['confirmSaved']>[1], 'status'>>) =>
  Interaction.where('#actor correlates the saved editor with the native body, revision and save call', async actor =>
    actor.abilityTo(TeamPrompts).confirmSaved(reopened, { ...await actor.answer(editor), status: await actor.answer(Text.of(TeamPromptsPage.saveStatus)) }));
export const BeginTeamPromptRestore = () => Interaction.where('#actor checks ownership before any restoring prompt write', async actor => {
  await notes().set('teamPromptRestoreAdmitted', await actor.abilityTo(TeamPrompts).beginRestore()).performAs(actor);
});
export const ConfirmTeamPromptSaveRestored = () => Interaction.where('#actor verifies both native saves restored every original body without other Team actions',
  actor => actor.abilityTo(TeamPrompts).confirmSaveRestored());

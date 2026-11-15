import { Interaction, notes } from '@serenity-js/core';
import { Text } from '@serenity-js/web';
import { LocalSkills } from '../abilities/local-skills.ability.js';
import { LocalSkillsPage } from '../pages/local-skills.page.js';

export const PrepareLocalSkillSource = (files: number) => Interaction.where(`#actor prepares an owned local skill with ${files} files`, async actor => {
  await notes().set('localSkill', await actor.abilityTo(LocalSkills).prepare(files)).performAs(actor);
});
export const ChooseLocalSkillSource = () => Interaction.where('#actor selects only the owned skill directory in the real native picker', actor =>
  actor.abilityTo(LocalSkills).chooseSource(),
);
export const ConfirmLocalSkillSource = () => Interaction.where('#actor verifies the upload form contains the exact owned source path', async actor => {
  actor.abilityTo(LocalSkills).confirmSelectedSource(await actor.answer(Text.of(LocalSkillsPage.selectedPath)));
});
export const ArmLocalSkillMutation = (operation: 'import' | 'disable' | 'enable' | 'uninstall') => Interaction.where(`#actor records the public baseline before one skill ${operation}`, actor =>
  actor.abilityTo(LocalSkills).arm(operation),
);
export const ConfirmLocalSkillImport = () => Interaction.where('#actor verifies the same owned import call completed', actor =>
  actor.abilityTo(LocalSkills).confirmImported(),
);
export const ReadLocalSkill = () => Interaction.where('#actor reads the installed skill and its exact public manifest', async actor => {
  await notes().set('localSkillReadback', await actor.abilityTo(LocalSkills).readInstalled()).performAs(actor);
});
export const ConfirmLocalSkillRejection = () => Interaction.where('#actor verifies local rejection produced no import call or installation', async actor => {
  await notes().set('localSkillRejected', await actor.abilityTo(LocalSkills).confirmRejected()).performAs(actor);
});
export const CheckLocalSkillCleanup = () => Interaction.where('#actor reconciles the same pending call before deciding cleanup', async actor => {
  await notes().set('localSkillCleanup', await actor.abilityTo(LocalSkills).needsCleanup()).performAs(actor);
});
export const ConfirmLocalSkillRemoval = () => Interaction.where('#actor verifies the same uninstall call and public absence', async actor => {
  await notes().set('localSkillRemoved', await actor.abilityTo(LocalSkills).confirmRemoved()).performAs(actor);
});
export const ReleaseLocalSkillSource = () => Interaction.where('#actor removes only the settled source fixture', actor =>
  actor.abilityTo(LocalSkills).release(),
);
export const BeginLocalSkillStateJourney = () => Interaction.where('#actor freezes the native peer facts before creating an owned skill', actor =>
  actor.abilityTo(LocalSkills).beginStateJourney(),
);
export const ConfirmLocalSkillState = (enabled: boolean) => Interaction.where('#actor reconciles the same owned skill toggle call and typed result', actor =>
  actor.abilityTo(LocalSkills).confirmState(enabled),
);
export const ObserveLocalSkillState = (phase: string) => Interaction.where(`#actor verifies the exact owned ${phase} native and UI state`, async actor => {
  await actor.abilityTo(LocalSkills).observeState(phase, await actor.answer(notes<{ localSkillStateUi: { card: string; availability: string; detail: string | null; title: string | null; detailAvailability: string | null; detailState: string | null } }>().get('localSkillStateUi')));
});
export const ConfirmLocalSkillJourneyRestored = () => Interaction.where('#actor verifies the complete native peer facts and owned write audit after uninstall', async actor => {
  await notes().set('localSkillJourneyRestored', await actor.abilityTo(LocalSkills).confirmStateJourneyRestored()).performAs(actor);
});

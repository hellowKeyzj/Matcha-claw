import { Interaction, notes } from '@serenity-js/core';
import { SkillsDirectory } from '../abilities/skills-directory.ability.js';

export const PrepareSkillsDirectory = () => Interaction.where('#actor reads both actual native Skills scopes, catalogs, Sessions and write-audit baseline', async actor => {
  await notes().set('skillsDirectory', await actor.abilityTo(SkillsDirectory).prepare()).performAs(actor);
});
export const ReadExpectedSkillsDirectory = (runtime: 'openclaw' | 'matcha-agent', source: string, status: string | null) =>
  Interaction.where(`#actor derives the ${runtime} visible names from its original native catalog`, async actor => {
    const search = await actor.answer(notes<{ skillsDirectorySearch: string }>().get('skillsDirectorySearch'));
    await notes().set('skillsDirectoryExpectedNames', await actor.abilityTo(SkillsDirectory).expectedNames(runtime, search, source, status)).performAs(actor);
  });
export const ObserveSkillsDirectory = (phase: string) => Interaction.where(`#actor records the exact ${phase} native directory and real card DOM`, async actor => {
  const ui = await actor.answer(notes<{ skillsDirectoryObservation: Parameters<SkillsDirectory['observe']>[1] }>().get('skillsDirectoryObservation'));
  await actor.abilityTo(SkillsDirectory).observe(phase, ui);
});
export const ObserveSkillsDirectoryDetail = (runtime: 'openclaw' | 'matcha-agent') => Interaction.where(`#actor checks the exact ${runtime} native detail without editing configuration`, async actor => {
  const target = await actor.answer(notes<{ skillsDirectoryTarget: { id: string } }>().get('skillsDirectoryTarget'));
  const ui = await actor.answer(notes<{ skillsDirectoryDetail: Parameters<SkillsDirectory['observeDetail']>[2] }>().get('skillsDirectoryDetail'));
  await actor.abilityTo(SkillsDirectory).observeDetail(runtime, target.id, ui);
});
export const ConfirmSkillsDirectoryUnchanged = () => Interaction.where('#actor independently checks native Skills, Sessions, routing and zero new write calls', async actor => {
  await actor.abilityTo(SkillsDirectory).confirmUnchanged();
  await notes().set('skillsDirectoryUnchanged', true).performAs(actor);
});

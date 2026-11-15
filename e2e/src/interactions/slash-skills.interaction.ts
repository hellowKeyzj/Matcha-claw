import type { Answerable } from '@serenity-js/core';
import { Interaction, notes } from '@serenity-js/core';
import { UseChat } from '../abilities/use-chat.ability.js';

export const RememberSlashSkills = () => Interaction.where('#actor saves the empty Chat and a real enabled native Matcha skill without installing or enabling anything', async actor => {
  const target = await actor.abilityTo(UseChat).rememberSlashSkills();
  await notes().set('slashSkillsTarget', target).performAs(actor);
});
export const ObserveSlashSkills = (expected: Answerable<string>, selected: boolean, query: Answerable<string | null>, stage: string) => Interaction.where(
  `#actor verifies exact slash suggestions, selected chip, text, focus and unchanged native facts at ${stage}`,
  async actor => actor.abilityTo(UseChat).observeSlashSkills(await actor.answer(expected), selected, await actor.answer(query), stage),
);
export const RestoreSlashSkillsUi = () => Interaction.where('#actor restores the original empty Agent draft and unchanged native skill catalog', actor => actor.abilityTo(UseChat).restoreSlashSkills());

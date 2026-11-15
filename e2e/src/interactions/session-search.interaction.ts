import type { Answerable } from '@serenity-js/core';
import { Interaction, notes } from '@serenity-js/core';
import { UseChat } from '../abilities/use-chat.ability.js';

export const RememberSessionSearch = () => Interaction.where('#actor remembers the exact unfiltered sidebar, composer and both public native catalogs', async actor => {
  await actor.abilityTo(UseChat).rememberSessionSearch();
  await notes().set('sessionSearchSaved', true).performAs(actor);
});
export const PrepareSessionSearch = () => Interaction.where('#actor expands the existing groups and derives search inputs from real session titles', async actor => {
  await notes().set('sessionSearch', await actor.abilityTo(UseChat).prepareSessionSearch()).performAs(actor);
});
export const ExpandSessionSearchGroups = () => Interaction.where('#actor expands the current filtered Agent groups through their normal disclosure controls', actor =>
  actor.abilityTo(UseChat).expandSessionSearchGroups(),
);
export const ObserveSessionSearch = (query: Answerable<string>) => Interaction.where('#actor compares every filtered title and unchanged native catalogs with the independent baseline', async actor => {
  await actor.abilityTo(UseChat).observeSessionSearch(await actor.answer(query));
});
export const RestoreSessionSearch = () => Interaction.where('#actor restores the original unfiltered disclosures without selecting a different conversation', actor =>
  actor.abilityTo(UseChat).restoreSessionSearch(),
);

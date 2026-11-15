import { Interaction, notes } from '@serenity-js/core';
import { UseElectron } from '../abilities/use-electron.ability.js';

export const ObserveStorageLocations = () => Interaction.where('#actor checks native storage paths against the owned Profile and real directories', async actor => {
  const paths = await actor.abilityTo(UseElectron).observeStorageLocations();
  await notes().set('storageLocations', paths).performAs(actor);
});

import { Interaction, notes } from '@serenity-js/core';
import { NativePlugins } from '../abilities/native-plugins.ability.js';

export const ReadNativePluginCatalog = () => Interaction.where('#actor records both real native plugin catalogs without changing configuration', async actor => {
  const state = await actor.abilityTo(NativePlugins).prepare();
  await notes().set('nativePluginCatalog', state.catalog).performAs(actor);
  await notes().set('nativePluginTarget', state.target).performAs(actor);
  await notes().set('nativePluginPeers', { catalogs: state.catalogs, noMatch: state.noMatch, matchaTarget: state.matchaTarget }).performAs(actor);
});

export const ObserveNativePlugins = (phase: string) => Interaction.where(`#actor verifies the complete ${phase} plugin projection and unchanged peer facts`, async actor => {
  const ui = await actor.answer(notes<{
    nativePluginObservation: Parameters<NativePlugins['observe']>[1];
  }>().get('nativePluginObservation'));
  await actor.abilityTo(NativePlugins).observe(phase, ui);
});

export const ConfirmNativePluginCatalogUnchanged = () => Interaction.where('#actor independently verifies both plugin catalogs, Sessions, routing and mutation audit remain unchanged', async actor => {
  await actor.abilityTo(NativePlugins).confirmUnchanged();
  await notes().set('nativePluginCatalogUnchanged', true).performAs(actor);
});

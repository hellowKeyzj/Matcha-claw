import { Question, notes } from '@serenity-js/core';
import { Attribute, Selected, Text, Value } from '@serenity-js/web';
import { AccountPage } from '../pages/account.page.js';
import { NativePluginsPage } from '../pages/native-plugins.page.js';

type UiState = { search: string; kind: string; status: string; list: boolean; runtime: string; sidebarCollapsed: boolean };
type Plugin = { id: string; name: string; version: string; enabled: boolean; kind: string };
type PluginNotes = {
  nativePluginUi: UiState;
  nativePluginCatalog: { plugins: Plugin[] };
  nativePluginTarget: Plugin;
  nativePluginCatalogUnchanged: boolean;
  nativePluginPeers: { catalogs: { plugins: { id: string; name?: string; enabled: boolean }[]; execution?: { enabledPluginIds: string[] } }[]; noMatch: string; matchaTarget: string };
};

export const NativePluginTarget = () => notes<PluginNotes>().get('nativePluginTarget');
export const NativePluginUi = () => notes<PluginNotes>().get('nativePluginUi');
export const NativePluginUiWasSaved = () => notes<PluginNotes>().has('nativePluginUi');
export const NativePluginTargetCount = () => NativePluginsPage.named(NativePluginTarget().name).count();
export const NativePluginCatalogUnchanged = () => notes<PluginNotes>().get('nativePluginCatalogUnchanged');
export const NativePluginNoMatch = () => notes<PluginNotes>().get('nativePluginPeers').noMatch;
export const MatchaPluginTarget = () => notes<PluginNotes>().get('nativePluginPeers').matchaTarget;
export const MatchaPluginCount = () => notes<PluginNotes>().get('nativePluginPeers').as(state => state.catalogs[1].plugins.length);
export const NativePluginObservation = () => Question.about('every visible plugin card, disclosure, filter, result count and real view control', async actor => {
  const list = await actor.answer(Attribute.called('aria-pressed').of(NativePluginsPage.list)) === 'true';
  const cards = await Promise.all((await actor.answer(NativePluginsPage.cards)).map(async card => ({
    name: await actor.answer(Text.of(NativePluginsPage.cardName.of(card))),
    version: await actor.answer(Text.of(NativePluginsPage.cardVersion.of(card))),
    enabled: await actor.answer(Attribute.called('aria-checked').of(NativePluginsPage.cardEnabled.of(card))),
    identity: await actor.answer(Text.ofAll(NativePluginsPage.cardIdentity.of(card))),
    summary: await actor.answer(Text.ofAll(NativePluginsPage.cardSummary.of(card))),
    detailsOpen: list ? await actor.answer(Attribute.called('open').of(NativePluginsPage.cardDetails.of(card))) : null,
    body: await actor.answer(Text.ofAll((list ? NativePluginsPage.listBody : NativePluginsPage.gridBody).of(card))),
    pills: await actor.answer(Text.ofAll(NativePluginsPage.cardPills.of(card))),
    detail: await actor.answer(Text.ofAll(NativePluginsPage.cardDetail.of(card))),
  })));
  return {
    runtime: await actor.answer(NativePluginSelectedRuntime()), search: await actor.answer(Value.of(NativePluginsPage.search)),
    kind: await actor.answer(NativePluginsPage.kindFilter.isPresent()) ? await actor.answer(Selected.valueOf(NativePluginsPage.kindFilter)) : null,
    status: await actor.answer(Selected.valueOf(NativePluginsPage.statusFilter)), list,
    grid: await actor.answer(Attribute.called('aria-pressed').of(NativePluginsPage.grid)) === 'true',
    count: await actor.answer(Text.of(NativePluginsPage.catalogCount)), resultCount: await actor.answer(Text.of(NativePluginsPage.resultCount)),
    empty: await actor.answer(Text.ofAll(NativePluginsPage.emptyMessages)), errors: await actor.answer(Text.ofAll(NativePluginsPage.errors)), cards,
  };
});
export const NativePluginPeerNamesMatch = (runtime: 'openclaw' | 'matcha-agent', status = 'all') => Question.about(`the visible ${runtime} plugin names match the real ${status} catalog subset`, async actor => {
  const catalog = await actor.answer(notes<PluginNotes>().get('nativePluginPeers').as(state => runtime === 'openclaw' ? state.catalogs[0] : state.catalogs[1]));
  const expected = catalog.plugins.filter(plugin => status === 'all' || (runtime === 'openclaw' ? catalog.execution!.enabledPluginIds.includes(plugin.id) : plugin.enabled) === (status === 'enabled'))
    .map(plugin => runtime === 'openclaw' ? plugin.name : plugin.id);
  return JSON.stringify(await actor.answer(Text.ofAll(NativePluginsPage.names))) === JSON.stringify(expected);
});
export const NativePluginSidebarCollapsed = () => AccountPage.expandSidebar.isVisible();
export const NativePluginSelectedRuntime = () => Question.about('the current management runtime', async actor =>
  await actor.answer(NativePluginsPage.selectedRuntime.isPresent())
    ? actor.answer(Attribute.called('aria-label').of(NativePluginsPage.selectedRuntime))
    : actor.answer(Attribute.called('aria-label').of(NativePluginsPage.singleRuntime)),
);

export const NativePluginUiState = () => Question.about('the plugin filters, view and selected runtime before changes', async actor => ({
  search: await actor.answer(Value.of(NativePluginsPage.search)),
  kind: await actor.answer(Selected.valueOf(NativePluginsPage.kindFilter)),
  status: await actor.answer(Selected.valueOf(NativePluginsPage.statusFilter)),
  list: await actor.answer(Attribute.called('aria-pressed').of(NativePluginsPage.list)) === 'true',
  runtime: await actor.answer(notes<{ nativePluginPreviousRuntime: string }>().get('nativePluginPreviousRuntime')),
  sidebarCollapsed: await actor.answer(notes<{ nativePluginSidebarWasCollapsed: boolean }>().get('nativePluginSidebarWasCollapsed')),
}));

export const NativePluginCatalogMatchesUi = () => Question.about('all displayed plugin names and catalog count match the public catalog', async actor => {
  const expected = await actor.answer(notes<PluginNotes>().get('nativePluginCatalog'));
  const names = await actor.answer(Text.ofAll(NativePluginsPage.names));
  const count = await actor.answer(Text.of(NativePluginsPage.catalogCount));
  return JSON.stringify([...names].sort()) === JSON.stringify(expected.plugins.map(plugin => plugin.name).sort())
    && count === String(expected.plugins.length);
});

export const NativePluginTargetMatchesUi = () => Question.about('the unique plugin card matches its public identity, version and enabled state', async actor => {
  const target = await actor.answer(NativePluginTarget());
  return await actor.answer(NativePluginTargetCount()) === 1
    && await actor.answer(Text.of(NativePluginsPage.version(target.name))) === target.version
    && await actor.answer(Attribute.called('aria-checked').of(NativePluginsPage.enabled(target.name))) === String(target.enabled);
});

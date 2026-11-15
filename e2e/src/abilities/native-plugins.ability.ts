import { Ability } from '@serenity-js/core';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { repositoryRoot } from '../config/electron.js';
import type { UseElectron, PublicHostApiReply } from './use-electron.ability.js';

type Runtime = 'openclaw' | 'matcha-agent';
type Scope = { kind: string; endpoint: { kind: string; runtimeAdapterId: Runtime; runtimeInstanceId: string }; agentId?: string };
type OpenClawPlugin = { runtime: 'openclaw'; id: string; name: string; version: string; kind: string; platform: string; enabled: boolean; installed: boolean; updateAvailable: boolean; companionSkillReady: boolean; description?: string; companionSkillSlugs?: string[] };
type MatchaPlugin = { runtime: 'matcha-agent'; id: string; version: string; scope: string; enabled: boolean; errorCount: number };
type Catalog = { success: true; plugins: OpenClawPlugin[]; execution: { enabledPluginIds: string[] } } | { success: true; agentId: string; sessionState: 'not_observed'; plugins: MatchaPlugin[] };
type Call = { callId: string; module: string; detail: { kind: string } };
type PluginUi = { runtime: string; search: string; kind: string | null; status: string; list: boolean; grid: boolean; count: string; resultCount: string; empty: string[]; errors: string[]; cards: { name: string; version: string; enabled: string | null; identity: string[]; summary: string[]; detailsOpen: string | null; body: string[]; pills: string[]; detail: string[] }[] };

function body(reply: PublicHostApiReply, operation: string): unknown {
  if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error(`${operation} requires a real public HTTP 200 response`);
  return reply.data.json;
}

export class NativePlugins extends Ability {
  private journey?: {
    baseline: Awaited<ReturnType<NativePlugins['facts']>>; callsBefore: string[]; language: string;
    labels: { count?: string; count_one?: string; count_few?: string; count_many?: string; count_other?: string; empty: string; noResults: string; companionSkills: string; nativeErrors: string; platform: Record<string, string>; kind: Record<string, string> };
    noMatch: string; observations: Record<string, unknown>[];
  };

  constructor(private readonly electron: UseElectron) { super(); }

  private async facts() {
    const directory = body(await this.electron.fetchHostApi({ path: '/api/runtime-endpoints/list', method: 'GET' }), 'Plugin management directory') as {
      endpoints: { endpointRef: Scope['endpoint']; defaultAgentId: string }[];
    };
    const scopes = (['openclaw', 'matcha-agent'] as const).map(runtime => {
      const entry = directory.endpoints.filter(item => item.endpointRef.kind === 'native-runtime' && item.endpointRef.runtimeAdapterId === runtime && item.endpointRef.runtimeInstanceId === 'local');
      if (entry.length !== 1 || !entry[0].defaultAgentId) throw new Error('Both native peers require an actual default management Agent');
      return { kind: runtime === 'openclaw' ? 'runtime-instance' : 'agent', endpoint: entry[0].endpointRef,
        ...(runtime === 'matcha-agent' ? { agentId: entry[0].defaultAgentId } : {}) };
    });
    const catalogs: Catalog[] = [];
    const sessions: unknown[] = [];
    for (const scope of scopes) {
      const catalog = body(await this.electron.fetchHostApi({ path: `/api/plugins/catalog?scope=${encodeURIComponent(JSON.stringify(scope))}`, method: 'GET' }), 'Native plugin catalog') as Catalog;
      if (catalog.success !== true || !Array.isArray(catalog.plugins) || catalog.plugins.some(plugin => plugin.runtime !== scope.endpoint.runtimeAdapterId || !plugin.id || typeof plugin.version !== 'string' || typeof plugin.enabled !== 'boolean')) throw new Error('Native plugin catalog identity is invalid');
      if (scope.kind === 'agent') {
        if (!('agentId' in catalog) || catalog.agentId !== scope.agentId || catalog.sessionState !== 'not_observed'
          || catalog.plugins.some(plugin => !['user', 'project', 'local', 'managed', 'session'].includes(plugin.scope) || !Number.isSafeInteger(plugin.errorCount) || plugin.errorCount < 0)) throw new Error('Matcha plugin configuration must retain its native Agent scope and unobserved Session state');
      } else if (!('execution' in catalog) || !Array.isArray(catalog.execution.enabledPluginIds)
        || catalog.plugins.some(plugin => !plugin.name || !plugin.version || plugin.platform !== 'openclaw' || !['builtin', 'third-party'].includes(plugin.kind)
          || typeof plugin.installed !== 'boolean' || typeof plugin.updateAvailable !== 'boolean')
        || new Set(catalog.plugins.map(plugin => plugin.id)).size !== catalog.plugins.length) throw new Error('OpenClaw plugin execution catalog is invalid');
      catalogs.push(catalog);
      sessions.push(body(await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
        id: 'session.management', operationId: 'sessions.list', scope: { kind: 'runtime-instance', endpoint: scope.endpoint },
        target: { kind: 'runtime-endpoint' }, input: { endpoint: scope.endpoint },
      } }), 'Native Session directory'));
    }
    const runtime = body(await this.electron.fetchHostApi({ path: `/api/plugins/runtime?scope=${encodeURIComponent(JSON.stringify(scopes[0]))}`, method: 'GET' }), 'OpenClaw plugin runtime') as { execution: { enabledPluginIds: string[] } };
    const routing = body(await this.electron.fetchHostApi({ path: '/api/provider-routing', method: 'GET' }), 'Provider routing') as { routing: { routes: { capability: string; primary: { modelId: string }; fallbacks: unknown[] }[] } };
    const chat = routing.routing.routes.filter(route => route.capability === 'chat');
    if (chat.length !== 1 || chat[0].primary.modelId !== 'personal/gpt-6-luna' || chat[0].fallbacks.length) throw new Error('Plugin browsing must preserve the authorized luna route without fallback');
    const openclaw = catalogs[0];
    if (!('execution' in openclaw) || !isDeepStrictEqual(runtime.execution, openclaw.execution)) throw new Error('OpenClaw runtime and catalog enabled identities differ');
    return { scopes, catalogs, runtime, sessions, routing };
  }

  private async mutations(): Promise<Call[]> {
    const catalog = body(await this.electron.fetchHostApi({ path: '/api/calls/list', method: 'POST', body: { module: 'plugins', limit: 200 } }), 'Plugin mutation audit') as { items: Call[] };
    if (!Array.isArray(catalog.items)) throw new Error('Plugin audit must be readable');
    return catalog.items.filter(call => call.detail.kind === 'configuration' || call.detail.kind === 'operation');
  }

  async prepare() {
    if (this.journey) throw new Error('Plugin browsing baseline must be captured once');
    const baseline = await this.facts();
    const catalog = baseline.catalogs[0];
    if (!('execution' in catalog)) throw new Error('OpenClaw catalog is required');
    const targets = catalog.plugins.filter(plugin => plugin.id === 'world-tools');
    if (targets.length !== 1 || catalog.plugins.filter(plugin => plugin.name === targets[0].name).length !== 1) throw new Error('The existing unique world-tools plugin is required; no installation was attempted');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    if (!['en', 'zh', 'ja', 'ru'].includes(language)) throw new Error('Plugin labels require the actual supported UI language');
    const labels = (JSON.parse(await readFile(join(repositoryRoot, `src/plugins/native-plugins/locales/${language}/plugins.json`), 'utf8')) as { catalog: NonNullable<NativePlugins['journey']>['labels'] }).catalog;
    this.journey = { baseline, callsBefore: (await this.mutations()).map(call => call.callId), language,
      labels: { ...labels, nativeErrors: labels.nativeErrors ?? '加载错误：{{count}}' }, noMatch: `e2e-plugin-no-match-${randomUUID()}`, observations: [] };
    await this.save();
    return { catalog, target: { ...targets[0], enabled: catalog.execution.enabledPluginIds.includes(targets[0].id) },
      catalogs: baseline.catalogs, noMatch: this.journey.noMatch, matchaTarget: baseline.catalogs[1].plugins[0]?.id ?? '' };
  }

  async observe(phase: string, ui: PluginUi): Promise<void> {
    const state = this.journey;
    if (!state) throw new Error('The original plugin baseline is required');
    const index = ui.runtime === 'OpenClaw' ? 0 : ui.runtime === 'Matcha Agent' ? 1 : -1;
    if (index < 0) throw new Error('A native peer must be selected normally');
    const catalog = state.baseline.catalogs[index];
    const list = ui.list;
    const query = ui.search.trim().toLocaleLowerCase();
    const visibleIds: string[] = [];
    const expected = catalog.plugins.flatMap(plugin => {
      const enabled = plugin.runtime === 'openclaw' ? (catalog as { execution: { enabledPluginIds: string[] } }).execution.enabledPluginIds.includes(plugin.id) : plugin.enabled;
      const searchable = plugin.runtime === 'openclaw' ? [plugin.id, plugin.version, plugin.name, plugin.description, plugin.platform] : [plugin.id, plugin.version, plugin.scope];
      if (query && !searchable.some(value => value?.toLocaleLowerCase().includes(query)) || ui.status !== 'all' && enabled !== (ui.status === 'enabled')
        || plugin.runtime === 'openclaw' && ui.kind !== 'all' && plugin.kind !== ui.kind) return [];
      visibleIds.push(plugin.id);
      const description = plugin.runtime === 'openclaw' ? plugin.description : undefined;
      const companions = plugin.runtime === 'openclaw' && plugin.companionSkillSlugs?.length ? [state.labels.companionSkills.replace('{{skills}}', plugin.companionSkillSlugs.join(', '))] : [];
      const expanded = phase === 'openclaw-expanded' && plugin.runtime === 'openclaw' && plugin.id === 'world-tools';
      const content = [...(description ? [description] : []), ...companions];
      return [{ name: plugin.runtime === 'openclaw' ? plugin.name : plugin.id, version: plugin.version, enabled: String(enabled), identity: list ? [] : [plugin.id],
        summary: list ? [description || plugin.id] : [], detailsOpen: expanded ? '' : null, body: list ? (expanded ? [plugin.id, ...content] : []) : content,
        pills: plugin.runtime === 'openclaw' ? [state.labels.platform[plugin.platform], state.labels.kind[plugin.kind]] : [plugin.scope],
        detail: plugin.runtime === 'matcha-agent' ? [state.labels.nativeErrors.replace('{{count}}', String(plugin.errorCount))] : [] }];
    });
    const facts = await this.facts();
    const calls = (await this.mutations()).filter(call => !state.callsBefore.includes(call.callId));
    const dom = await this.electron.page.locator('main article').evaluateAll(cards => cards.map(card => ({
      compact: card.classList.contains('lg:flex-row'),
      list: card.parentElement?.classList.contains('md:grid-cols-1') === true,
      detailsOpen: card.querySelector('details')?.hasAttribute('open') ?? false,
      identity: card.querySelector('details p, p[title]')?.textContent ?? '',
      body: card.querySelector('details > div')?.textContent ?? null,
    })));
    const countKey = `count_${new Intl.PluralRules(state.language).select(expected.length)}` as 'count_one' | 'count_few' | 'count_many' | 'count_other';
    const countFormat = state.labels[countKey] ?? state.labels.count;
    if (!countFormat) throw new Error('The actual localized plugin plural count label is missing');
    const labelsMatch = ui.count === String(catalog.plugins.length) && ui.resultCount === countFormat.replace('{{count}}', String(expected.length))
      && isDeepStrictEqual(ui.empty, expected.length ? [] : [catalog.plugins.length ? state.labels.noResults : state.labels.empty]);
    const matches = labelsMatch && ui.grid === !list && (index === 0 ? ['all', 'builtin', 'third-party'].includes(ui.kind ?? '') : ui.kind === null)
      && ui.errors.length === 0 && isDeepStrictEqual(ui.cards, expected)
      && dom.length === expected.length && dom.every((card, position) => card.compact === list && card.list === list
        && card.identity === visibleIds[position]
        && card.detailsOpen === (expected[position].detailsOpen === ''));
    const unchanged = isDeepStrictEqual(facts, state.baseline) && calls.length === 0;
    state.observations.push({ phase, ui, dom, facts, calls, matches, unchanged });
    await this.save();
    if (!matches || !unchanged) throw new Error('The exact plugin cards, peer configuration, Sessions, routing or mutation audit differ');
    if (phase === 'openclaw-expanded' || phase === 'matcha-all-grid' || phase.endsWith('-reloaded')) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `native-plugins-${phase}.png`) });
  }

  async confirmUnchanged(): Promise<void> {
    if (!this.journey) return;
    const final = await this.facts();
    const finalCalls = (await this.mutations()).filter(call => !this.journey!.callsBefore.includes(call.callId));
    const finalUnchanged = isDeepStrictEqual(final, this.journey.baseline) && finalCalls.length === 0;
    await this.save({ final, finalCalls, finalUnchanged });
    if (!finalUnchanged) throw new Error('Read-only plugin browsing changed native facts');
  }

  private async save(extra = {}): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'native-plugin-peers.json'), JSON.stringify({ ...this.journey, ...extra, pluginMutationsSubmitted: 0, modelMessagesSubmitted: 0 }, null, 2));
  }
}

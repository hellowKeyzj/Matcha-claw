import { Ability } from '@serenity-js/core';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { repositoryRoot } from '../config/electron.js';
import type { UseElectron, PublicHostApiReply } from './use-electron.ability.js';

type Runtime = 'openclaw' | 'matcha-agent';
type Scope = { kind: string; endpoint: { kind: 'native-runtime'; runtimeAdapterId: Runtime; runtimeInstanceId: string }; agentId?: string };
type Skill = { skillKey: string; name?: string; description?: string; disabled?: boolean; bundled?: boolean; always?: boolean; source?: string; version?: string; slug?: string; author?: string; eligible?: boolean; selectable?: boolean; unavailableReason?: string; uninstallable?: boolean; baseDir?: string; filePath?: string; missingCategories?: string[]; missing?: { bins?: string[]; anyBins?: string[]; env?: string[]; config?: string[]; os?: string[] } };
type SkillCard = { name: string; description: string; slug: string[]; source: string; version: string[]; availability: string; switches: number; enabled: string | null; switchEnabled: boolean | null; uninstall: number };
type SkillUi = { runtime: string; search: string; source: string; status: string | null; list: boolean; grid: boolean; count: string; catalogCount: string; sourceOptions: string[]; errors: string[]; empty: string[]; emptyDescription: string[]; cards: SkillCard[] };
type Labels = { count?: string; count_one?: string; count_other?: string; count_few?: string; count_many?: string; noSkills: string; noSkillsSearch: string; noSkillsAvailable: string; nativeCandidateShort?: string; detail: { disabled: string; pathUnavailable: string }; source: { badge: Record<string, string> }; filter: { all: string; builtIn: string; managed: string }; availability: Record<string, string> };

function body(reply: PublicHostApiReply): Record<string, unknown> {
  if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !reply.data.json || typeof reply.data.json !== 'object') throw new Error('Skills directory requires a real public HTTP 200 response');
  return reply.data.json as Record<string, unknown>;
}

function availability(skill: Skill): string {
  if (skill.source === 'native-agent-candidate') return 'unknown';
  if (skill.disabled || skill.unavailableReason === 'disabled') return 'disabled';
  if (skill.unavailableReason === 'missingRequirements' || Object.values(skill.missing ?? {}).some(values => values.length) || skill.missingCategories?.length) return 'missing';
  if (skill.eligible === true) return 'eligible';
  return skill.selectable === false || skill.unavailableReason === 'ineligible' ? 'unselectable' : 'unknown';
}

function visible(skills: Skill[], search: string, source: string, status: string | null): Skill[] {
  const query = search.toLowerCase().trim();
  return skills.filter(skill => (!query || [skill.name || skill.skillKey, skill.description, skill.skillKey, skill.slug, skill.author].some(value => value?.toLowerCase().includes(query)))
    && (source === 'all' || Boolean(skill.bundled) === (source === 'built-in'))
    && (!status || status === 'all' || (status === 'enabled' ? !skill.disabled : status === 'disabled' ? Boolean(skill.disabled) : availability(skill) === status)))
    .sort((left, right) => Number(Boolean(left.disabled)) - Number(Boolean(right.disabled))
      || Number(Boolean(right.bundled && right.always)) - Number(Boolean(left.bundled && left.always))
      || (left.name || left.skillKey).localeCompare(right.name || right.skillKey));
}

export class SkillsDirectory extends Ability {
  private journey?: { baseline: Awaited<ReturnType<SkillsDirectory['facts']>>; callsBefore: string[]; language: string; labels: Labels; noMatch: string; observations: Record<string, unknown>[] };

  constructor(private readonly electron: UseElectron) { super(); }

  private async facts() {
    const directory = body(await this.electron.fetchHostApi({ path: '/api/runtime-endpoints/list', method: 'GET' })) as { endpoints: { endpointRef: Scope['endpoint']; defaultAgentId: string }[] };
    const scopes: Scope[] = (['openclaw', 'matcha-agent'] as const).map(runtime => {
      const entries = directory.endpoints.filter(value => value.endpointRef.kind === 'native-runtime' && value.endpointRef.runtimeAdapterId === runtime && value.endpointRef.runtimeInstanceId === 'local');
      if (entries.length !== 1 || !entries[0].defaultAgentId) throw new Error('Each native Skills peer requires its actual default management Agent');
      return { kind: runtime === 'openclaw' ? 'runtime-instance' : 'agent', endpoint: entries[0].endpointRef, ...(runtime === 'matcha-agent' ? { agentId: entries[0].defaultAgentId } : {}) };
    });
    const catalogs: Skill[][] = [];
    const statuses: Record<string, unknown>[] = [];
    const sessions: unknown[] = [];
    for (const scope of scopes) {
      const deadline = Date.now() + 45_000;
      let status: Record<string, unknown>;
      for (;;) {
        status = body(await this.electron.fetchHostApi({ path: `/api/skills/status?scope=${encodeURIComponent(JSON.stringify(scope))}`, method: 'GET' }));
        if (status.error) throw new Error('Native Skills reports an actual error, not an empty catalog');
        if (status.ready !== false && Array.isArray(status.skills)) break;
        if (Date.now() >= deadline) throw new Error('Native Skills catalog did not become ready');
        await delay(200);
      }
      const skills = status.skills as Skill[];
      if (skills.some(skill => !skill.skillKey || skill.disabled !== undefined && typeof skill.disabled !== 'boolean') || new Set(skills.map(skill => skill.skillKey)).size !== skills.length) throw new Error('Native Skills identity or enabled state is invalid');
      statuses.push(status);
      catalogs.push(skills);
      sessions.push(body(await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
        id: 'session.management', operationId: 'sessions.list', scope: { kind: 'runtime-instance', endpoint: scope.endpoint },
        target: { kind: 'runtime-endpoint' }, input: { endpoint: scope.endpoint },
      } })));
    }
    const routing = body(await this.electron.fetchHostApi({ path: '/api/provider-routing', method: 'GET' })) as { routing: { routes: { capability: string; primary: { modelId: string }; fallbacks: unknown[] }[] } };
    const chat = routing.routing.routes.filter(route => route.capability === 'chat');
    if (chat.length !== 1 || chat[0].primary.modelId !== 'personal/gpt-6-luna' || chat[0].fallbacks.length) throw new Error('Skills browsing must preserve the authorized luna route without fallback');
    return { scopes, catalogs, statuses, sessions, routing };
  }

  private async mutations() {
    const catalog = body(await this.electron.fetchHostApi({ path: '/api/calls/list', method: 'POST', body: { module: 'skills', limit: 200 } })) as { items: { callId: string; detail: { access: string } }[] };
    if (!Array.isArray(catalog.items)) throw new Error('The native Skills audit is unavailable');
    return catalog.items.filter(call => call.detail.access !== 'read');
  }

  async prepare() {
    if (this.journey) throw new Error('Skills directory baseline must be captured once');
    const baseline = await this.facts();
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    if (!['en', 'zh', 'ja', 'ru'].includes(language)) throw new Error('Skills labels require the actual persisted UI language');
    const labels = JSON.parse(await readFile(join(repositoryRoot, `src/plugins/skills/locales/${language}/skills.json`), 'utf8')) as Labels;
    const targets = baseline.catalogs.map(skills => {
      const target = visible(skills, '', 'all', 'all').find(skill => skills.filter(value => (value.name?.trim() || value.slug?.trim() || value.skillKey) === (skill.name?.trim() || skill.slug?.trim() || skill.skillKey)).length === 1);
      if (!target) throw new Error('Both actual peer catalogs need a unique existing detail target; no installation attempted');
      return { id: target.skillKey, name: target.name?.trim() || target.slug?.trim() || target.skillKey };
    });
    this.journey = { baseline, callsBefore: (await this.mutations()).map(call => call.callId), language, labels, noMatch: `e2e-skill-no-match-${randomUUID()}`, observations: [] };
    await this.save();
    return { catalogs: baseline.catalogs, targets, noMatch: this.journey.noMatch };
  }

  async expectedNames(runtime: Runtime, search: string, source: string, status: string | null): Promise<string[]> {
    if (!this.journey) throw new Error('Skills baseline is missing');
    return visible(this.journey.baseline.catalogs[runtime === 'openclaw' ? 0 : 1], search, source, status).map(skill => skill.name?.trim() || skill.slug?.trim() || skill.skillKey);
  }

  async observe(phase: string, controls: Omit<SkillUi, 'cards'>): Promise<void> {
    const cards = await this.electron.page.locator('main article').evaluateAll(elements => elements.map(card => {
      const switches = Array.from(card.querySelectorAll('[role="switch"]'));
      const source = card.querySelector('span.h-6');
      return {
        name: card.querySelector('h3 button')?.textContent?.trim() ?? '', description: card.querySelector('p.line-clamp-2')?.textContent ?? '',
        slug: Array.from(card.querySelectorAll('h3 + p')).map(value => value.textContent ?? ''), source: source?.textContent ?? '',
        version: source?.parentElement ? Array.from(source.parentElement.children).filter(value => value !== source && value.textContent?.startsWith('v')).map(value => value.textContent ?? '') : [],
        availability: card.querySelector('span.truncate')?.textContent ?? '', switches: switches.length,
        enabled: switches[0]?.getAttribute('aria-checked') ?? null,
        switchEnabled: switches.length ? !switches[0].hasAttribute('disabled') : null,
        uninstall: card.querySelectorAll('button[aria-label^="卸载 "], button[aria-label^="Uninstall "]').length,
      };
    }));
    const ui: SkillUi = { ...controls, cards };
    const state = this.journey;
    if (!state) throw new Error('Skills baseline is missing');
    const index = ui.runtime === 'OpenClaw' ? 0 : ui.runtime === 'Matcha Agent' ? 1 : -1;
    if (index < 0) throw new Error('The selected Skills runtime must be a real native peer');
    const skills = state.baseline.catalogs[index];
    const filtered = visible(skills, ui.search, ui.source, ui.status);
    const sourceLabels = state.labels.source.badge;
    const expected = filtered.map(skill => {
      const source = (skill.source || '').trim().toLowerCase();
      const label = !source ? skill.bundled ? sourceLabels.bundled : sourceLabels.unknown
        : ['bundled', 'openclaw-bundled'].includes(source) ? sourceLabels.bundled
          : ['managed', 'openclaw-managed'].includes(source) ? sourceLabels.managed
            : ({ 'openclaw-workspace': sourceLabels.workspace, 'openclaw-extra': sourceLabels.extra, 'agents-skills-personal': sourceLabels.agentsPersonal, 'agents-skills-project': sourceLabels.agentsProject } as Record<string, string>)[source] ?? source;
      const name = skill.name?.trim() || skill.slug?.trim() || skill.skillKey;
      return { name, description: skill.description || '', slug: skill.slug && skill.slug !== name ? [skill.slug] : [], source: label,
        version: skill.version || index === 0 ? [`v${skill.version || '1.0.0'}`] : [],
        availability: skill.source === 'native-agent-candidate' ? state.labels.nativeCandidateShort ?? '候选 · 新会话生效' : availability(skill) === 'disabled' ? state.labels.detail.disabled : state.labels.availability[availability(skill)],
        switches: index === 0 ? 1 : 0, enabled: index === 0 ? String(!skill.disabled) : null,
        switchEnabled: index === 0 ? !Boolean(skill.bundled && skill.always) : null, uninstall: skill.uninstallable === true ? 1 : 0 };
    });
    const facts = await this.facts();
    const calls = (await this.mutations()).filter(call => !state.callsBefore.includes(call.callId));
    const dom = await this.electron.page.locator('main article').evaluateAll(cards => cards.map(card => ({
      list: card.parentElement?.classList.contains('md:grid-cols-1') === true,
      description: card.querySelector('p.line-clamp-2')?.textContent ?? '',
    })));
    const countKey = `count_${new Intl.PluralRules(state.language).select(expected.length)}` as 'count_one' | 'count_other' | 'count_few' | 'count_many';
    const count = (state.labels[countKey] ?? state.labels.count)?.replace('{{count}}', String(expected.length));
    const stats = [skills.length, skills.filter(skill => skill.bundled).length, skills.filter(skill => !skill.bundled).length];
    const options = [state.labels.filter.all, state.labels.filter.builtIn, state.labels.filter.managed].map((label, position) => label.replace('{{count}}', String(stats[position])));
    const matches = isDeepStrictEqual(ui.cards, expected) && ui.catalogCount === String(skills.length) && ui.count === count
      && isDeepStrictEqual(ui.sourceOptions, options) && ui.errors.length === 0 && ui.grid !== ui.list
      && (index === 0 ? ui.status !== null : ui.status === null)
      && isDeepStrictEqual(ui.empty, expected.length ? [] : [state.labels.noSkills])
      && isDeepStrictEqual(ui.emptyDescription, expected.length ? [] : [ui.search ? state.labels.noSkillsSearch : state.labels.noSkillsAvailable])
      && dom.length === expected.length && dom.every((card, position) => card.list === ui.list && card.description === expected[position].description);
    const unchanged = isDeepStrictEqual(facts.catalogs, state.baseline.catalogs) && isDeepStrictEqual(facts.scopes, state.baseline.scopes)
      && isDeepStrictEqual(facts.sessions, state.baseline.sessions) && isDeepStrictEqual(facts.routing, state.baseline.routing) && calls.length === 0;
    state.observations.push({ phase, ui, dom, facts, calls, matches, unchanged });
    await this.save();
    if (!matches || !unchanged) throw new Error('The exact Skills cards, filters, native peer facts or write audit differ');
    if (phase.endsWith('reloaded')) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `skills-directory-${phase}.png`) });
  }

  async observeDetail(runtime: Runtime, skillId: string, ui: { title: string; description: string; version: string; path: string; configTabs: number; switches: number }): Promise<void> {
    const state = this.journey;
    if (!state) throw new Error('Skills baseline is missing');
    const skill = state.baseline.catalogs[runtime === 'openclaw' ? 0 : 1].find(value => value.skillKey === skillId);
    if (!skill) throw new Error('Only an existing native directory skill may be opened');
    const expected = { title: skill.name || skill.skillKey, description: skill.description || '', version: skill.version || (runtime === 'openclaw' ? '1.0.0' : ''), path: skill.baseDir || skill.filePath || state.labels.detail.pathUnavailable, configTabs: runtime === 'openclaw' ? 1 : 0, switches: runtime === 'openclaw' ? 1 : 0 };
    const matches = isDeepStrictEqual(ui, expected);
    state.observations.push({ phase: `${runtime}-detail`, skillId, ui, expected, matches });
    await this.save();
    if (!matches) throw new Error('Native Skills detail does not preserve its exact public fields and runtime-specific controls');
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `skills-directory-${runtime}-detail.png`) });
  }

  async confirmUnchanged(): Promise<void> {
    const state = this.journey;
    if (!state) return;
    const final = await this.facts();
    const calls = (await this.mutations()).filter(call => !state.callsBefore.includes(call.callId));
    const unchanged = isDeepStrictEqual(final.catalogs, state.baseline.catalogs) && isDeepStrictEqual(final.scopes, state.baseline.scopes)
      && isDeepStrictEqual(final.sessions, state.baseline.sessions) && isDeepStrictEqual(final.routing, state.baseline.routing) && calls.length === 0;
    await this.save({ final, finalCalls: calls, finalUnchanged: unchanged });
    if (!unchanged) throw new Error('Read-only Skills browsing changed native catalogs, Sessions, routing or write audit');
  }

  private async save(extra = {}): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'skills-directory.json'), JSON.stringify({ ...this.journey, ...extra, skillMutationsSubmitted: 0, modelMessagesSubmitted: 0 }, null, 2));
  }
}

import { Ability } from '@serenity-js/core';
import { createHash, randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { UseElectron, type PublicHostApiReply } from './use-electron.ability.js';

const endpoint = { kind: 'native-runtime', runtimeAdapterId: 'openclaw', runtimeInstanceId: 'local' } as const;
type Identity = { endpoint: typeof endpoint; agentId: 'main'; sessionKey: string };
type RunTerminal = { runId: string; phase: string; epoch: number; seq: number; cursor: number };
type RunObservation = { owner: string; terminal?: RunTerminal; error?: string; dispose: () => void };
type ThinkingProfile = { runtime: 'openclaw'; outcome: 'available'; level: string | null; effectiveLevel: string | null; options: string[] };
type ThinkingTarget = { key: 'Home' | 'End'; index: string; level: string };
type ThinkingSelection = 'first' | 'second';
type PermissionProfile = { supported: true; mode: string | null; defaultMode?: string; pending: boolean; canSelectFull: boolean; options: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function responseBody(reply: PublicHostApiReply, status = 200): Record<string, unknown> {
  if (!reply.ok) throw new Error(`Session lifecycle IPC failed (${reply.error.code}); no mutation will be replayed`);
  if (reply.data.status !== status || !reply.data.ok || !isRecord(reply.data.json)) {
    throw new Error(`Session lifecycle expected HTTP ${status}, received ${reply.data.status}; no mutation will be replayed`);
  }
  return reply.data.json;
}

function knownFacts(value: unknown): unknown {
  if (!isRecord(value)) return undefined;
  if (Object.hasOwn(value, 'complete')) return value.complete;
  return isRecord(value.incomplete) ? value.incomplete.facts : undefined;
}

export class SessionLifecycle extends Ability {
  private readonly observationOwner = randomUUID();
  private observationActive = false;
  private readonly endpointSessionId = `e2e-session-lifecycle-${randomUUID()}`;
  private readonly identity: Identity = { endpoint, agentId: 'main', sessionKey: `agent:main:${this.endpointSessionId}` };
  private creationSubmitted = false;
  private creationConfirmed = false;
  private deletionSubmitted = false;
  private deleted = false;
  private pendingRun?: { message: string; previousRunIds: string[]; acceptedId?: string; abortSubmitted: boolean };
  private completedRunId?: string;
  private nativeSessionId?: string;
  private model?: { routing: unknown; references: string[] };
  private completedHistory?: string;
  private thinking?: { profile: ThinkingProfile; history: unknown; targets: Record<ThinkingSelection, ThinkingTarget>; pending?: ThinkingSelection; selected?: ThinkingSelection };
  private permission?: { profile: PermissionProfile; history: unknown; security: unknown; pending?: 'read-only' | 'inherit'; selected?: 'read-only' | 'inherit' };
  private readonly evidence: Record<string, unknown> = {};
  readonly title = `OpenClaw ${randomUUID()}`;
  readonly cancellationPrompt = `Write a detailed, long-form analysis of cooperative cancellation in distributed systems. Reference ${randomUUID()} and continue for at least 5000 words.`;
  readonly marker = `OPENCLAW_LIFECYCLE_OK_${randomUUID()}`;
  readonly prompt = `Do not use tools. Reply with only the exact phrase ${this.marker}.`;

  constructor(private readonly electron: UseElectron) { super(); }

  async create() {
    if (this.creationSubmitted) throw new Error('Lifecycle session creation must be submitted only once');
    if (await this.isInCatalog()) throw new Error('Reserved lifecycle identity already exists; it must not be touched');
    await this.confirmDefaultModel();
    this.creationSubmitted = true;
    const view = responseBody(await this.electron.fetchHostApi({
      path: '/api/capabilities/execute', method: 'POST', timeoutMs: 8_000,
      body: {
        id: 'session.prompt', operationId: 'sessions.create',
        scope: { kind: 'agent', endpoint, agentId: 'main' }, target: { kind: 'agent', agentId: 'main' },
        input: { endpoint, agentId: 'main', endpointSessionId: this.endpointSessionId },
      },
    }));
    if (typeof view.endpointSessionId !== 'string' || !view.endpointSessionId) throw new Error('Create did not return the real native session identifier');
    this.nativeSessionId = view.endpointSessionId;
    this.assertOwnView(view);
    this.creationConfirmed = true;
    await this.saveEvidence('created', { identity: this.identity, endpointSessionId: this.nativeSessionId, modelState: view.modelState });
    return {
      title: this.title, marker: this.marker, prompt: this.prompt, cancellationPrompt: this.cancellationPrompt,
    };
  }

  private async saveEvidence(stage: string, value: unknown): Promise<void> {
    this.evidence[stage] = value;
    await writeFile(join(this.electron.outputDirectory, `openclaw-lifecycle-${this.observationOwner}.json`), JSON.stringify(this.evidence, null, 2));
  }

  private async confirmDefaultModel(view?: Record<string, unknown>): Promise<void> {
    const routing = responseBody(await this.electron.fetchHostApi({ path: '/api/provider-routing', method: 'GET', timeoutMs: 5_000 }));
    const routes = isRecord(routing.routing) && Array.isArray(routing.routing.routes) ? routing.routing.routes.filter(isRecord) : [];
    const chat = routes.filter(route => route.capability === 'chat');
    const primary = chat.length === 1 && isRecord(chat[0].primary) ? chat[0].primary : undefined;
    if (!primary || typeof primary.accountId !== 'string' || primary.modelId !== 'personal/gpt-6-luna'
      || !Array.isArray(chat[0].fallbacks) || chat[0].fallbacks.length !== 0) throw new Error('Lifecycle requires the dedicated chat default to use only gpt-6-luna');
    if (!this.model) {
      const models = responseBody(await this.electron.fetchHostApi({ path: '/api/provider-models/selectable?capability=chat', method: 'GET', timeoutMs: 5_000 }));
      const matches = Array.isArray(models.models) ? models.models.filter(isRecord).filter(model => model.accountId === primary.accountId && model.modelId === primary.modelId) : [];
      const refs = matches.length === 1 ? matches[0].modelReferences : undefined;
      if (!Array.isArray(refs) || refs.length !== 1 || !refs.every((ref): ref is string => typeof ref === 'string' && !!ref)) {
        throw new Error('The authorized default must have one exact selectable native model reference; no account or model will be changed');
      }
      this.model = { routing, references: refs };
    }
    if (!isDeepStrictEqual(routing, this.model.routing)) throw new Error('Default routing changed during lifecycle verification');
    if (view) {
      const state = view.modelState;
      const selected = isRecord(state) && isRecord(state.selected) ? state.selected : undefined;
      const picker = this.electron.page.getByTestId('chat-model-picker');
      if (!selected || typeof selected.ref !== 'string' || !this.model.references.includes(selected.ref)
        || await picker.getAttribute('title') !== 'personal/gpt-6-luna' || await picker.getAttribute('aria-busy') === 'true') {
        throw new Error('The owned native session and actual composer must select the existing authorized gpt-6-luna model before a single send');
      }
    }
  }

  async locateSession(): Promise<{ selector: string; title: string }> {
    this.requireCreated();
    const entry = await this.catalogEntry();
    if (!entry || entry.endpointSessionId !== this.nativeSessionId) throw new Error('The owned full identity and real native ID must still match the catalog');
    const title = typeof entry.label === 'string' && entry.label.trim() ? entry.label
      : typeof entry.displayName === 'string' && entry.displayName.trim() ? entry.displayName : undefined;
    const rows = this.electron.page.getByTestId('agent-sessions-pane').locator('button[aria-controls][title="OpenClaw / main"]')
      .locator('xpath=ancestor::section[1]').locator('div[id] button[title]');
    const candidates = await rows.evaluateAll((elements, title) => elements.filter(element => title
      ? element.getAttribute('title') === title
      : ['新会话', 'New session', '新規セッション', 'Новая сессия'].includes(element.getAttribute('title') ?? '')).map(element => element.getAttribute('title')!), title);
    const catalog = await this.catalog();
    const sameTitle = catalog.filter(entry => entry.agentId === 'main' && (title
      ? (entry.label || entry.displayName) === title : !entry.label && !entry.displayName));
    if (candidates.length !== 1 || sameTitle.length !== 1 || !this.isOwnIdentity(sameTitle[0].sessionIdentity)) {
      throw new Error('The current sidebar title does not uniquely identify this confirmed owned OpenClaw session');
    }
    return { selector: `div[id] button[title=${JSON.stringify(candidates[0])}]`, title: candidates[0] };
  }

  async confirmRename(): Promise<void> {
    this.requireCreated();
    await this.waitForRead('the UI rename to persist for the exact public identity', 8_000, async () => {
      const session = await this.catalogEntry();
      return session?.label === this.title;
    });
    await this.saveEvidence('renamed', { identity: this.identity, title: this.title });
  }

  private async readThinking(): Promise<ThinkingProfile> {
    const scope = { kind: 'session', identity: this.identity };
    const profile = responseBody(await this.electron.fetchHostApi({
      path: '/api/capabilities/execute', method: 'POST', timeoutMs: 5_000,
      body: { id: 'session.thinking', operationId: 'sessions.thinking.get', scope, target: scope, input: {} },
    }));
    if (profile.runtime !== 'openclaw' || profile.outcome !== 'available'
      || !Array.isArray(profile.options) || profile.options.length < 2 || profile.options.length > 16
      || !profile.options.every((level): level is string => typeof level === 'string' && !!level.trim())
      || new Set(profile.options).size !== profile.options.length
      || profile.level !== null && typeof profile.level !== 'string'
      || profile.effectiveLevel !== null && typeof profile.effectiveLevel !== 'string') {
      throw new Error('The owned OpenClaw session must expose a valid native thinking profile; no setting will be guessed');
    }
    return profile as ThinkingProfile;
  }

  async prepareThinking(): Promise<Record<ThinkingSelection, ThinkingTarget>> {
    this.requireCreated();
    if (this.thinking || this.pendingRun) throw new Error('Thinking persistence requires an untouched owned session');
    const profile = await this.readThinking();
    const view = await this.load();
    await this.confirmDefaultModel(view);
    const items = knownFacts(view.items);
    const runtime = knownFacts(view.runtime);
    const initialIndex = profile.options.indexOf((profile.effectiveLevel ?? profile.level)!);
    if (!Array.isArray(items) || items.length !== 0 || !isRecord(runtime) || runtime.activeRunId !== null || initialIndex < 0) {
      throw new Error('Thinking persistence must start from an empty inactive native session with an exact displayed effort level');
    }
    const firstIndex = initialIndex === 0 ? profile.options.length - 1 : 0;
    const secondIndex = firstIndex === 0 ? profile.options.length - 1 : 0;
    const target = (index: number): ThinkingTarget => ({ key: index === 0 ? 'Home' : 'End', index: String(index), level: profile.options[index] });
    const targets = { first: target(firstIndex), second: target(secondIndex) };
    this.thinking = { profile, targets, history: { items: view.items, modelState: view.modelState, runTimings: view.runTimings } };
    await this.saveEvidence('thinkingPrepared', { identity: this.identity, profile, targets, view });
    return targets;
  }

  async prepareThinkingSelection(selection: ThinkingSelection): Promise<void> {
    const saved = this.thinking;
    this.requireCreated();
    if (!saved || saved.pending || saved.selected === selection || selection === 'second' && saved.selected !== 'first') {
      throw new Error('Thinking selection must be submitted once in order, never replayed while unresolved');
    }
    saved.pending = selection;
    await this.saveEvidence(`thinking-${selection}-submitted`, { identity: this.identity, target: saved.targets[selection] });
  }

  async observeThinking(selection: 'native' | ThinkingSelection, stage: string): Promise<void> {
    const saved = this.thinking;
    if (!saved) throw new Error('The native thinking baseline must precede any UI selection');
    const expectedLevel = selection === 'native' ? saved.profile.level : saved.targets[selection].level;
    let profile = await this.readThinking();
    await this.waitForRead('the single UI thinking selection to persist without replay', 8_000, async () => {
      if (profile.level === expectedLevel) return true;
      profile = await this.readThinking();
      return profile.level === expectedLevel;
    });
    const page = this.electron.page;
    const dialog = page.getByRole('dialog', { name: /^(切换当前 Agent 模型|Switch model for this chat|モデルを切り替え|Переключить модель)$/ });
    if (await page.getByRole('dialog').count() !== 1 || await dialog.count() !== 1) throw new Error('Exactly one real model menu is required');
    const slider = await dialog.getByRole('slider', { name: /^(思考强度|Thinking effort|思考強度|Глубина размышления)$/ }).evaluate((element: HTMLInputElement) => ({
      value: element.value, minimum: element.min, maximum: element.max, step: element.step,
      label: element.getAttribute('aria-valuetext'), disabled: element.getAttribute('aria-disabled'), focused: element === document.activeElement,
    }));
    const view = await this.load();
    await this.confirmDefaultModel(view);
    const runtime = knownFacts(view.runtime);
    const historyUnchanged = isDeepStrictEqual({ items: view.items, modelState: view.modelState, runTimings: view.runTimings }, saved.history);
    const optionsUnchanged = isDeepStrictEqual(profile.options, saved.profile.options);
    const expectedLabel = selection === 'native' ? saved.profile.effectiveLevel ?? saved.profile.level : expectedLevel;
    const exact = optionsUnchanged && historyUnchanged && profile.effectiveLevel === expectedLabel
      && slider.value === String(profile.options.indexOf(expectedLabel!)) && slider.minimum === '0' && slider.maximum === String(profile.options.length - 1)
      && slider.step === '1' && slider.label === expectedLabel && slider.disabled === 'false' && (stage !== 'keyboard' || slider.focused)
      && isRecord(runtime) && runtime.activeRunId === null && runtime.issue === null && runtime.errorDetail === null
      && await page.getByTestId('chat-composer-input').inputValue() === ''
      && await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() === 0
      && await page.getByTestId('agent-sessions-pane').locator('button[aria-current="true"]').count() === 1
      && await page.getByTestId('agent-sessions-pane').locator(`button[title=${JSON.stringify(this.title)}]`).getAttribute('aria-current') === 'true'
      && await page.getByTestId('chat-composer').getByRole('alert').count() === 0;
    await this.saveEvidence(`thinking-${selection}-${stage}`, { identity: this.identity, profile, slider, view, historyUnchanged, optionsUnchanged, exact });
    if (!exact) throw new Error('The persisted native effort, real slider, exact owned selection or unchanged empty history differs');
    if (selection !== 'native' && saved.pending === selection) {
      saved.selected = selection;
      saved.pending = undefined;
    }
  }

  private async readPermission(): Promise<PermissionProfile> {
    const profile = await this.execute('session.management', 'sessions.permission.get');
    const modes = ['read-only', 'guarded', 'workspace', 'full'];
    if (profile.supported !== true || profile.mode !== null && !modes.includes(String(profile.mode))
      || typeof profile.pending !== 'boolean' || typeof profile.canSelectFull !== 'boolean'
      || !Array.isArray(profile.options) || !profile.options.every((mode): mode is string => typeof mode === 'string' && modes.includes(mode))
      || new Set(profile.options).size !== profile.options.length
      || profile.defaultMode !== undefined && !modes.includes(String(profile.defaultMode))) {
      throw new Error('The owned OpenClaw session must expose its exact supported permission profile');
    }
    return profile as PermissionProfile;
  }

  async preparePermission(): Promise<void> {
    this.requireCreated();
    if (this.permission || this.pendingRun) throw new Error('Permission persistence requires an untouched owned inactive session');
    const profile = await this.readPermission();
    const view = await this.load();
    await this.confirmDefaultModel(view);
    const runtime = knownFacts(view.runtime);
    const items = knownFacts(view.items);
    if (profile.mode !== null || profile.pending || !profile.options.includes('read-only') || !profile.defaultMode
      || !Array.isArray(items) || items.length !== 0 || !isRecord(runtime) || runtime.activeRunId !== null) {
      throw new Error('Permission persistence must start from an empty inactive inherited session with a known native default');
    }
    const security = responseBody(await this.electron.fetchHostApi({ path: '/api/security', method: 'GET', timeoutMs: 5_000 }));
    this.permission = { profile, security, history: { items: view.items, modelState: view.modelState, runTimings: view.runTimings } };
    await this.saveEvidence('permissionPrepared', { identity: this.identity, profile, view, security });
  }

  async preparePermissionSelection(selection: 'read-only' | 'inherit'): Promise<void> {
    const saved = this.permission;
    this.requireCreated();
    if (!saved || saved.pending || saved.selected === selection || selection === 'inherit' && saved.selected !== 'read-only') {
      throw new Error('Permission selection is submitted once in order, never replayed while unresolved');
    }
    saved.pending = selection;
    await this.saveEvidence(`permission-${selection}-submitted`, { identity: this.identity, permissionMode: selection === 'inherit' ? null : selection });
  }

  async observePermission(selection: 'native' | 'read-only' | 'inherit', stage: string): Promise<void> {
    const saved = this.permission;
    if (!saved) throw new Error('The native permission baseline must precede a UI selection');
    const mode = selection === 'read-only' ? 'read-only' : null;
    let profile = await this.readPermission();
    await this.waitForRead('the original UI permission submission to persist and settle without replay', 8_000, async () => {
      if (profile.mode === mode && !profile.pending) return true;
      profile = await this.readPermission();
      return profile.mode === mode && !profile.pending;
    });
    const page = this.electron.page;
    const menu = page.getByRole('menu');
    if (await menu.count() !== 1) throw new Error('Exactly one real permission menu is required');
    const options = await menu.getByRole('menuitemradio').evaluateAll(elements => elements.map(element => ({
      label: element.querySelector('span.block')?.textContent ?? '', title: element.getAttribute('title'),
      checked: element.getAttribute('aria-checked'), disabled: element.getAttribute('aria-disabled') === 'true',
    })));
    const expectedModes = [null, ...['read-only', 'guarded', 'workspace', 'full'].filter(candidate => profile.options.includes(candidate))];
    const labels: Record<string, string[]> = { 'read-only': ['只读', 'Read-only'], guarded: ['受保护', 'Guarded'], workspace: ['工作区', 'Workspace'], full: ['完全访问', 'Full access'] };
    const defaultLabels = [`默认（${labels[profile.defaultMode!]?.[0]}）`, `Default (${labels[profile.defaultMode!]?.[1]})`];
    const exactOptions = options.length === expectedModes.length && options.every((option, index) => {
      const candidate = expectedModes[index];
      return (candidate === null ? defaultLabels : labels[candidate]).includes(option.label)
        && option.checked === String(candidate === mode) && option.disabled === (candidate === 'full' && !profile.canSelectFull);
    });
    const view = await this.load();
    await this.confirmDefaultModel(view);
    const runtime = knownFacts(view.runtime);
    const picker = await page.getByTestId('chat-permission-picker').evaluate(element => ({ label: element.getAttribute('aria-label'), disabled: element.hasAttribute('disabled') }));
    const historyUnchanged = isDeepStrictEqual({ items: view.items, modelState: view.modelState, runTimings: view.runTimings }, saved.history);
    const security = responseBody(await this.electron.fetchHostApi({ path: '/api/security', method: 'GET', timeoutMs: 5_000 }));
    const securityUnchanged = isDeepStrictEqual(security, saved.security);
    const exact = exactOptions && historyUnchanged && securityUnchanged && isDeepStrictEqual(profile.options, saved.profile.options)
      && profile.defaultMode === saved.profile.defaultMode && profile.canSelectFull === saved.profile.canSelectFull
      && !picker.disabled && picker.label?.split(' · ')[1] === options[expectedModes.indexOf(mode)].label
      && await menu.getByRole('status').count() === 0 && await page.getByRole('dialog').count() === 0
      && await page.getByTestId('chat-composer-input').inputValue() === ''
      && await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() === 0
      && isRecord(runtime) && runtime.activeRunId === null && runtime.issue === null && runtime.errorDetail === null
      && await page.getByTestId('agent-sessions-pane').locator('button[aria-current="true"]').count() === 1
      && await page.getByTestId('agent-sessions-pane').locator(`button[title=${JSON.stringify(this.title)}]`).getAttribute('aria-current') === 'true';
    await this.saveEvidence(`permission-${selection}-${stage}`, { identity: this.identity, profile, options, picker, view, security, exactOptions, historyUnchanged, securityUnchanged, exact });
    if (!exact) throw new Error('The exact native permission, checked UI mode, inherited default, security policy or empty history differs');
    if (selection !== 'native' && saved.pending === selection) {
      saved.selected = selection;
      saved.pending = undefined;
    }
  }

  async prepareTurn(cancellation = false): Promise<void> {
    this.requireCreated();
    if (this.pendingRun) throw new Error('A lifecycle run is already pending; automatic resend is forbidden');
    const view = await this.load();
    await this.confirmDefaultModel(view);
    const items = knownFacts(view.items);
    const runtime = knownFacts(view.runtime);
    if (!Array.isArray(items) || !isRecord(runtime) || runtime.activeRunId !== null) {
      throw new Error('The owned session must have readable history and no active run before a single UI send');
    }
    const previousRunIds = items.filter(isRecord).map(item => item.runId).filter((id): id is string => typeof id === 'string');
    await this.observeRun(view, previousRunIds);
    this.pendingRun = { message: cancellation ? this.cancellationPrompt : this.prompt, previousRunIds, abortSubmitted: false };
    await this.saveEvidence(cancellation ? 'stopSendPrepared' : 'firstSendPrepared', { identity: this.identity, previousRunIds, modelState: view.modelState, composerModel: 'personal/gpt-6-luna' });
  }

  async completeTurn(): Promise<boolean> {
    const runId = await this.bindUiRun();
    await this.waitForCompletedTurn(runId, 30_000);
    await this.waitForRead('the exact native completed event and a covering inactive public view', 8_000, () => this.hasSettledRun(runId));
    const view = await this.load();
    this.completedHistory = JSON.stringify({ items: knownFacts(view.items), modelState: view.modelState });
    await this.saveEvidence('completed', { identity: this.identity, runId, view, historySha256: createHash('sha256').update(this.completedHistory).digest('hex') });
    await this.disposeObservation();
    this.completedRunId = runId;
    this.pendingRun = undefined;
    return true;
  }

  async confirmPersistedTurn(): Promise<boolean> {
    if (!this.completedRunId) throw new Error('A completed native turn must precede reload verification');
    await this.waitForCompletedTurn(this.completedRunId, 8_000);
    const view = await this.load();
    const history = JSON.stringify({ items: knownFacts(view.items), modelState: view.modelState });
    if (!this.completedHistory || history !== this.completedHistory) throw new Error('Renderer reload changed the exact owned native messages or selected model');
    await this.saveEvidence('persisted', { identity: this.identity, runId: this.completedRunId, view, historySha256: createHash('sha256').update(history).digest('hex'), sameHistory: true });
    return true;
  }

  async prepareAbort(): Promise<void> {
    const runId = await this.bindUiRun();
    await this.waitForRead('the exact second run to become active before the UI Stop action', 8_000, async () => {
      const view = await this.load();
      const runtime = knownFacts(view.runtime);
      const items = knownFacts(view.items);
      if (!isRecord(runtime)) return false;
      if (Array.isArray(items) && items.some(item => isRecord(item) && item.kind === 'assistantTurn'
        && item.runId === runId && ['final', 'error', 'aborted'].includes(String(item.status)))) {
        throw new Error('The cancellation target became terminal before Stop; no second prompt will be submitted');
      }
      return runtime.activeRunId === runId && (runtime.phase === 'started' || runtime.phase === 'waiting_for_approval');
    });
    this.pendingRun!.abortSubmitted = true;
    await this.saveEvidence('uiStopPrepared', { identity: this.identity, runId });
  }

  async abortTurn(): Promise<boolean> {
    const runId = this.pendingRun?.acceptedId;
    if (!runId || !this.pendingRun?.abortSubmitted) throw new Error('UI Stop requires the confirmed active owned run');
    await this.waitForRead('the exact public cancelled run event and a covering inactive view after UI Stop', 10_000,
      () => this.hasSettledRun(runId, true));
    await this.saveEvidence('uiStopped', { identity: this.identity, runId, cancelled: true });
    await this.disposeObservation();
    this.pendingRun = undefined;
    return true;
  }

  prepareDeletion(): void {
    this.requireCreated();
    if (this.pendingRun || this.deletionSubmitted) throw new Error('UI deletion requires a settled owned session and must not be replayed');
    this.deletionSubmitted = true;
  }

  async confirmDeletion(): Promise<boolean> {
    if (!this.deletionSubmitted) throw new Error('The UI deletion must be submitted before reconciliation');
    await this.waitForRead('the exact UI-deleted identity to leave the public catalog', 8_000, async () => !await this.isInCatalog());
    this.deleted = true;
    await this.saveEvidence('uiDeleted', { identity: this.identity, nativeCatalogAbsent: true });
    return true;
  }

  async delete(): Promise<boolean> {
    this.requireCreated();
    if (this.pendingRun) throw new Error('An unsettled lifecycle run must be stopped before deletion');
    if (this.deletionSubmitted) throw new Error('Lifecycle deletion must not be replayed');
    this.deletionSubmitted = true;
    this.requireSucceeded(await this.execute('session.management', 'sessions.delete'));
    await this.waitForRead('the exact deleted identity to leave the public catalog', 8_000, async () => !await this.isInCatalog());
    this.deleted = true;
    await this.saveEvidence('cleanupDeleted', { identity: this.identity, nativeCatalogAbsent: true });
    return true;
  }

  async cleanup(): Promise<void> {
    const failures: unknown[] = [];
    try { await this.cleanupSession(); } catch (error) { failures.push(error); }
    try { await this.disposeObservation(); } catch (error) { failures.push(error); }
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, 'Lifecycle session cleanup and observation release failed');
  }

  private async cleanupSession(): Promise<void> {
    if (!this.creationSubmitted) return;
    if (this.thinking?.pending) {
      const selection = this.thinking.pending;
      const profile = await this.readThinking();
      const confirmed = profile.level === this.thinking.targets[selection].level && isDeepStrictEqual(profile.options, this.thinking.profile.options);
      await this.saveEvidence('thinkingCleanupReadback', { identity: this.identity, selection, profile, confirmed });
      if (!confirmed) throw new Error('The original UI thinking mutation remains unresolved; retain its session without deletion or replay');
      this.thinking.selected = selection;
      this.thinking.pending = undefined;
    }
    if (this.permission?.pending) {
      const selection = this.permission.pending;
      const profile = await this.readPermission();
      const confirmed = !profile.pending && profile.mode === (selection === 'inherit' ? null : selection)
        && profile.defaultMode === this.permission.profile.defaultMode && isDeepStrictEqual(profile.options, this.permission.profile.options);
      await this.saveEvidence('permissionCleanupReadback', { identity: this.identity, selection, profile, confirmed });
      if (!confirmed) throw new Error('The original UI permission mutation remains unresolved; retain its session without deletion or replay');
      this.permission.selected = selection;
      this.permission.pending = undefined;
    }
    if (this.deleted) {
      if (await this.isInCatalog()) throw new Error('The exact deleted lifecycle identity reappeared; no further mutation is safe');
      return;
    }
    if (!await this.isInCatalog()) {
      if (!this.creationConfirmed && !this.deletionSubmitted) {
        throw new Error(`Create outcome is unresolved; only reserved identity ${this.identity.sessionKey} may be reconciled, never recreated`);
      }
      return;
    }
    if (this.deletionSubmitted) {
      await this.confirmDeletion();
      return;
    }
    if (this.pendingRun) {
      const view = await this.load();
      const runId = this.pendingRun.acceptedId ?? this.runFromView(view);
      if (!runId) {
        throw new Error(`Run ownership is unresolved for ${this.identity.sessionKey}; retain the session without abort, deletion or resend`);
      }
      if (!await this.hasSettledRun(runId)) {
        const runtime = knownFacts(view.runtime);
        if (!isRecord(runtime) || runtime.activeRunId !== null && runtime.activeRunId !== runId) {
          throw new Error('Cleanup cannot confirm the owned active run; retain the session without cancellation or deletion');
        }
        if (runtime.activeRunId === runId && !this.pendingRun.abortSubmitted) {
          this.pendingRun.abortSubmitted = true;
          this.requireSucceeded(await this.execute('session.abort', 'sessions.abort', { runId }));
        }
        await this.waitForRead('the exact public owned run terminal and a covering inactive view during cleanup', 8_000,
          () => this.hasSettledRun(runId));
      }
      this.pendingRun = undefined;
    }
    // The exact UUID identity was absent before this test's single create request.
    this.creationConfirmed = true;
    await this.delete();
  }

  private async observeRun(view: Record<string, unknown>, previousRunIds: string[]): Promise<void> {
    if (this.observationActive) throw new Error('Lifecycle run observation is already owned');
    if (typeof view.epoch !== 'number' || !Number.isSafeInteger(view.epoch) || view.epoch < 0
      || typeof view.seq !== 'number' || !Number.isSafeInteger(view.seq) || view.seq < 0
      || typeof view.cursor !== 'number' || !Number.isSafeInteger(view.cursor) || view.cursor < 0) {
      throw new Error('Lifecycle run observation requires a complete public baseline watermark');
    }
    const baseline = { epoch: view.epoch, seq: view.seq, cursor: view.cursor };
    await this.electron.page.evaluate(({ identity, baseline, previousRunIds, owner }) => {
      const host = window as unknown as {
        __lifecycleRunObservation?: RunObservation;
        electron: { ipcRenderer: {
          on(channel: string, listener: (value: unknown) => void): (() => void) | void;
          off(channel: string, listener: (value: unknown) => void): void;
        } };
      };
      if (host.__lifecycleRunObservation) throw new Error('Lifecycle run observation is already installed');
      const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
      const state: RunObservation = { owner, dispose: () => undefined };
      const listener = (value: unknown) => {
        if (!record(value) || !['session.delta', 'session.resync'].includes(String(value.eventName)) || !record(value.payload)) return;
        const event = value.payload;
        if (!record(event.identity) || !record(event.identity.endpoint)) return;
        const actual = event.identity;
        const actualEndpoint = actual.endpoint;
        if (!record(actualEndpoint) || actual.sessionKey !== identity.sessionKey || actual.agentId !== identity.agentId
          || actualEndpoint.kind !== identity.endpoint.kind || actualEndpoint.runtimeAdapterId !== identity.endpoint.runtimeAdapterId
          || actualEndpoint.runtimeInstanceId !== identity.endpoint.runtimeInstanceId) return;
        if (event.epoch !== baseline.epoch) {
          state.error = 'Lifecycle run observation changed epoch; retain the session';
          return;
        }
        if (value.eventName === 'session.resync') return;
        if (event.sessionKey !== identity.sessionKey || typeof event.seq !== 'number' || !Number.isSafeInteger(event.seq)
          || typeof event.cursor !== 'number' || !Number.isSafeInteger(event.cursor) || !Array.isArray(event.changes)) {
          state.error = 'Lifecycle run observation received a malformed public delta';
          return;
        }
        if (event.seq <= baseline.seq || event.cursor <= baseline.cursor) return;
        for (const change of event.changes) {
          if (!record(change)) continue;
          if (change.kind === 'recoveryRequired') state.error = 'Lifecycle run observation requires recovery; retain the session';
          if (change.kind !== 'runPhaseChanged' || typeof change.runId !== 'string' || previousRunIds.includes(change.runId)
            || !['completed', 'failed', 'cancelled', 'interrupted'].includes(String(change.phase))) continue;
          if (state.terminal && state.terminal.runId !== change.runId) {
            state.error = 'Lifecycle run observation found ambiguous new run terminals; retain the session';
            continue;
          }
          state.terminal = { runId: change.runId, phase: String(change.phase), epoch: baseline.epoch, seq: event.seq, cursor: event.cursor };
        }
      };
      const ipc = host.electron.ipcRenderer;
      const unsubscribe = ipc.on('host:event', listener);
      state.dispose = typeof unsubscribe === 'function' ? unsubscribe : () => ipc.off('host:event', listener);
      host.__lifecycleRunObservation = state;
    }, { identity: this.identity, baseline, previousRunIds, owner: this.observationOwner });
    this.observationActive = true;
  }

  private async hasSettledRun(runId: string, cancellation = false): Promise<boolean> {
    const view = await this.load();
    const observation = await this.electron.page.evaluate(owner => {
      const state = (window as unknown as { __lifecycleRunObservation?: RunObservation }).__lifecycleRunObservation;
      if (state?.owner !== owner) throw new Error('Lifecycle run observation ownership was lost; retain the session');
      return { terminal: state.terminal, error: state.error };
    }, this.observationOwner);
    if (observation.error) throw new Error(observation.error);
    const terminal = observation.terminal;
    if (!terminal || terminal.runId !== runId || !['completed', 'failed', 'cancelled'].includes(terminal.phase)) return false;
    if (cancellation && terminal.phase !== 'cancelled') throw new Error('The exact native run completed or failed instead of being cancelled by UI Stop');
    const runtime = knownFacts(view.runtime);
    const items = knownFacts(view.items);
    const settled = view.epoch === terminal.epoch && typeof view.seq === 'number' && view.seq >= terminal.seq
      && typeof view.cursor === 'number' && view.cursor >= terminal.cursor
      && isRecord(runtime) && runtime.activeRunId === null && ['completed', 'failed', 'cancelled', 'interrupted'].includes(String(runtime.phase))
      && (!cancellation || ['cancelled', 'interrupted'].includes(String(runtime.phase)) && runtime.issue === null && runtime.errorDetail === null)
      && Array.isArray(items) && items.some(item => isRecord(item) && item.kind === 'userMessage' && item.text === this.pendingRun?.message)
      && items.filter(item => isRecord(item) && item.kind === 'assistantTurn' && item.runId === runId)
        .every(item => isRecord(item) && (cancellation ? ['final', 'aborted'] : ['final', 'error', 'aborted']).includes(String(item.status)));
    if (settled) await this.saveEvidence(cancellation ? 'cancelledTerminal' : 'settledTerminal', { identity: this.identity, terminal, view });
    return settled;
  }

  private async disposeObservation(): Promise<void> {
    if (!this.observationActive) return;
    await this.electron.page.evaluate(owner => {
      const host = window as unknown as { __lifecycleRunObservation?: RunObservation };
      if (host.__lifecycleRunObservation?.owner !== owner) throw new Error('Lifecycle cannot release another run observer');
      host.__lifecycleRunObservation.dispose();
      delete host.__lifecycleRunObservation;
    }, this.observationOwner);
    this.observationActive = false;
  }

  private runFromView(view: Record<string, unknown>): string | undefined {
    const pending = this.pendingRun;
    const items = knownFacts(view.items);
    const runtime = knownFacts(view.runtime);
    if (!pending || !Array.isArray(items) || !isRecord(runtime)
      || items.filter(item => isRecord(item) && item.kind === 'userMessage' && item.text === pending.message).length !== 1) return;
    const candidates = new Set(items.filter(isRecord).filter(item => item.kind === 'assistantTurn')
      .map(item => item.runId).filter((id): id is string => typeof id === 'string' && !pending.previousRunIds.includes(id)));
    if (typeof runtime.activeRunId === 'string' && !pending.previousRunIds.includes(runtime.activeRunId)) candidates.add(runtime.activeRunId);
    if (candidates.size > 1) throw new Error('UI send produced ambiguous native runs; no cancellation, deletion or resend is safe');
    return [...candidates][0];
  }

  private async bindUiRun(): Promise<string> {
    if (!this.pendingRun) throw new Error('The single UI send must be prepared before native reconciliation');
    await this.waitForRead('one new native run for the exact UI-sent prompt and complete session identity', 8_000, async () => {
      const runId = this.runFromView(await this.load());
      if (!runId) return false;
      this.pendingRun!.acceptedId = runId;
      return true;
    });
    return this.pendingRun.acceptedId!;
  }

  private async waitForCompletedTurn(runId: string, timeoutMs: number): Promise<void> {
    await this.waitForRead('a persisted final assistant answer and completed native run, not a delivery receipt', timeoutMs, async () => {
      const view = await this.load();
      const items = knownFacts(view.items);
      const runtime = knownFacts(view.runtime);
      if (!Array.isArray(items) || !isRecord(runtime)) return false;
      const turn = items.find(item => isRecord(item) && item.kind === 'assistantTurn' && item.runId === runId);
      if (runtime.phase === 'failed' || isRecord(turn) && (turn.status === 'error' || turn.status === 'aborted')) {
        throw new Error('The native lifecycle run failed or aborted; existing model authorization must be checked without reading keys or resending');
      }
      return runtime.phase === 'completed' && runtime.activeRunId === null
        && items.some(item => isRecord(item) && item.kind === 'userMessage' && item.text === this.prompt)
        && isRecord(turn) && turn.status === 'final' && typeof turn.text === 'string' && turn.text.trim() === this.marker;
    });
  }

  private async load(): Promise<Record<string, unknown>> {
    const view = await this.execute('session.management', 'sessions.load', { limit: 100 });
    this.assertOwnView(view);
    return view;
  }

  private async catalog(): Promise<Record<string, unknown>[]> {
    const body = responseBody(await this.electron.fetchHostApi({
      path: '/api/capabilities/execute', method: 'POST', timeoutMs: 5_000,
      body: { id: 'session.management', operationId: 'sessions.list',
        scope: { kind: 'runtime-instance', endpoint }, target: { kind: 'runtime-endpoint' }, input: { endpoint } },
    }));
    if (!Array.isArray(body.sessions) || !body.sessions.every(isRecord)) throw new Error('Public session catalog is unavailable or malformed');
    return body.sessions;
  }

  private async catalogEntry(): Promise<Record<string, unknown> | undefined> {
    const matches = (await this.catalog()).filter(session => this.isOwnIdentity(session.sessionIdentity));
    if (matches.length > 1) throw new Error('The exact lifecycle identity is duplicated in the public catalog');
    return matches[0];
  }

  private async isInCatalog(): Promise<boolean> { return await this.catalogEntry() !== undefined; }

  private isOwnIdentity(identity: unknown): boolean {
    return isRecord(identity) && identity.agentId === 'main' && identity.sessionKey === this.identity.sessionKey
      && isRecord(identity.endpoint) && identity.endpoint.kind === endpoint.kind
      && identity.endpoint.runtimeAdapterId === endpoint.runtimeAdapterId && identity.endpoint.runtimeInstanceId === endpoint.runtimeInstanceId;
  }

  private assertOwnView(view: Record<string, unknown>): void {
    if (view.sessionKey !== this.identity.sessionKey || !this.isOwnIdentity(view.identity)
      || this.nativeSessionId && view.endpointSessionId !== this.nativeSessionId) {
      throw new Error('Public SessionView did not confirm the reserved lifecycle identity');
    }
  }

  private requireCreated(): void {
    if (!this.creationConfirmed || this.deleted) throw new Error('Only this test\'s confirmed live session may be mutated');
  }

  private requireSucceeded(body: Record<string, unknown>): void {
    if (body.outcome !== 'succeeded') throw new Error('Lifecycle mutation was rejected, unavailable or unknown; no mutation replay');
  }

  private sessionRequest(id: string, operationId: string, input: Record<string, unknown>) {
    return { id, operationId, scope: { kind: 'session', identity: this.identity }, target: { kind: 'session', identity: this.identity },
      input: { sessionKey: this.identity.sessionKey, sessionIdentity: this.identity, ...input } };
  }

  private async execute(id: string, operationId: string, input: Record<string, unknown> = {}) {
    return responseBody(await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', timeoutMs: 8_000,
      body: this.sessionRequest(id, operationId, input) }));
  }

  private async waitForRead(description: string, timeoutMs: number, read: () => Promise<boolean>): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    do {
      if (await read()) return;
      await delay(250);
    } while (Date.now() < deadline);
    throw new Error(`Timed out waiting for ${description}; session=${this.identity.sessionKey}; no mutation was retried`);
  }
}

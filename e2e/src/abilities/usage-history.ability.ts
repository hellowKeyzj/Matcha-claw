import { Ability } from '@serenity-js/core';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { UseElectron } from './use-electron.ability.js';

type Endpoint = { kind: 'native-runtime'; runtimeAdapterId: 'openclaw' | 'matcha-agent'; runtimeInstanceId: string };
type Runtime = { displayName: string; endpointRef: Endpoint; lifecycle: { ready: boolean }; controlState: { readiness: { ready: boolean } }; capabilityFamilies: { family: string; availability: string }[] };
type Entry = {
  sessionId: string; agentId: string; timestamp: string; model?: string; provider?: string; costUsd?: number;
  inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; totalTokens: number;
};
type UnknownEntry = { sessionId: string; agentId: string; timestamp: string; reason: string };
type History = { entries: Entry[]; coverage: { kind: 'reported' } | { kind: 'observed'; hasMore: boolean; nativeOutcomeUnknown: boolean; unknownEntries: UnknownEntry[] } };

const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const exactKeys = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

type Cdp = Awaited<ReturnType<ReturnType<UseElectron['page']['context']>['newCDPSession']>>;

type UsageResponse = { requestId: string; path: string; invokedAt: number; responseAt?: number; response?: unknown; rejected?: boolean };
type DetailUi = { at: number; runtimeName: string | null; row: string; sections: number; text: string[]; points: { timestamp: string; total: string; metrics: string[] }[]; expandedButtons: number; loading: number; errors: number };

export class UsageHistory extends Ability {
  private readonly evidenceId = randomUUID();
  private runtimes?: Runtime[];
  private originalRuntime?: string;
  private current?: { runtimeName: string; endpoint: Endpoint; history: History };
  private readonly observations: unknown[] = [];
  private readonly mismatches: unknown[] = [];
  private observer?: { client: Cdp; context: number; breakpoints: string[] };
  private pausedWork: Promise<void> = Promise.resolve();
  private readonly observerFailures: unknown[] = [];
  private responseCapture?: { responses: UsageResponse[]; active: boolean };
  private detailTarget?: { runtimeName: string; endpoint: Endpoint; entry: Entry; path: string; history?: History };
  private readonly detailEvidence: Record<string, unknown>[] = [];

  constructor(private readonly electron: UseElectron) { super(); }

  async observePageResponses(): Promise<void> {
    if (this.observer) throw new Error('Dashboard response observer is already installed');
    const browser = await this.electron.connectBrowser();
    const pages = browser.contexts().flatMap(context => context.pages()).filter(page => !page.isClosed() && page.url() === this.electron.page.url());
    if (pages.length !== 1) throw new Error('Usage response observer needs the unique owned Renderer');
    const client = await pages[0].context().newCDPSession(pages[0]);
    const scripts: { scriptId: string; url: string; executionContextId: number }[] = [];
    const points: { id: string; channel: string; args: string }[] = [];
    this.observer = { client, context: -1, breakpoints: [] };
    client.on('Debugger.scriptParsed', script => { scripts.push(script); });
    client.on('Debugger.paused', event => {
      this.pausedWork = this.pausedWork.then(async () => {
        try {
          const frame = event.callFrames[0];
          const point = points.find(point => event.hitBreakpoints?.includes(point.id));
          if (!point || frame.returnValue?.subtype !== 'promise' || !frame.returnValue.objectId) throw new Error('Usage observer did not pause on the original preload Promise');
          const args = await client.send('Debugger.evaluateOnCallFrame', {
            callFrameId: frame.callFrameId, expression: `[${point.channel},${point.args}]`, returnByValue: true, silent: true,
          });
          if (args.exceptionDetails || !Array.isArray(args.result.value) || args.result.value[0] !== 'hostapi:fetch') throw new Error('Cannot inspect the exact usage IPC request');
          const request = record(args.result.value[1]?.[0]);
          if (typeof request.requestId !== 'string' || typeof request.path !== 'string' || !request.path.startsWith('/api/runtime-host/usage/')) throw new Error('Usage observer received a different public operation');
          const attached = await client.send('Runtime.callFunctionOn', {
            objectId: frame.returnValue.objectId,
            functionDeclaration: `function(request){
              const state=window.__e2eUsageResponses;
              if(!state||!state.active)throw new Error('Usage observer is unavailable');
              const item={requestId:request.requestId,path:request.path,invokedAt:Date.now()};
              state.responses.push(item);
              this.then(response=>{item.responseAt=Date.now();item.response=response;},()=>{item.responseAt=Date.now();item.rejected=true;});
              return true;
            }`,
            arguments: [{ value: { requestId: request.requestId, path: request.path } }], returnByValue: true, awaitPromise: false, silent: true,
          });
          if (attached.exceptionDetails || attached.result.value !== true) throw new Error('Cannot attach an observation to the original usage Promise');
        } catch (error) { this.observerFailures.push(error); }
        finally {
          try { await client.send('Debugger.resume'); } catch (error) { this.observerFailures.push(error); }
        }
      });
    });
    await client.send('Runtime.enable');
    await client.send('Debugger.enable');
    const candidates: { scriptId: string; context: number; source: string; match: RegExpMatchArray }[] = [];
    for (const script of scripts.filter(script => /(?:preload|electron)/i.test(script.url))) {
      const { scriptSource } = await client.send('Debugger.getScriptSource', { scriptId: script.scriptId });
      if (!scriptSource.includes('Invalid IPC channel:') || !/exposeInMainWorld\s*\(\s*['"]electron['"]/.test(scriptSource)) continue;
      for (const match of scriptSource.matchAll(/\binvoke\s*:\s*\(([^)]*)\)\s*=>\s*\{/g)) {
        if (/^\s*([\w$]+)\s*,\s*\.\.\.([\w$]+)\s*$/.test(match[1])) candidates.push({ scriptId: script.scriptId, context: script.executionContextId, source: scriptSource, match });
      }
    }
    if (candidates.length !== 1) throw new Error('The real preload has no unique observable invoke function');
    const candidate = candidates[0];
    this.observer.context = candidate.context;
    const state = await client.send('Runtime.evaluate', {
      expression: `(()=>{if(window.__e2eUsageResponses)throw new Error('Usage observer exists');window.__e2eUsageResponses={responses:[],active:true};return true})()`,
      contextId: candidate.context, returnByValue: true,
    });
    if (state.exceptionDetails || state.result.value !== true) throw new Error('Cannot install the owned usage response recorder');
    const prefix = candidate.source.slice(0, candidate.match.index! + candidate.match[0].length).split('\n');
    const { locations } = await client.send('Debugger.getPossibleBreakpoints', {
      start: { scriptId: candidate.scriptId, lineNumber: prefix.length - 1, columnNumber: prefix[prefix.length - 1].length }, restrictToFunction: true,
    });
    const parameters = candidate.match[1].match(/^\s*([\w$]+)\s*,\s*\.\.\.([\w$]+)\s*$/)!;
    const returns = locations.filter(location => location.type === 'return');
    if (!returns.length) throw new Error('The original preload invoke has no supported return observation point');
    for (const location of returns) {
      const request = `${parameters[2]}[0]`;
      const { breakpointId } = await client.send('Debugger.setBreakpoint', {
        location, condition: `${parameters[1]}==='hostapi:fetch' && typeof ${request}?.path==='string' && ${request}.path.startsWith('/api/runtime-host/usage/') && ${request}?.body===null`,
      });
      this.observer.breakpoints.push(breakpointId);
      points.push({ id: breakpointId, channel: parameters[1], args: parameters[2] });
    }
  }

  private async capturePageResponses(): Promise<void> {
    if (!this.observer) return;
    await this.pausedWork;
    const result = await this.observer.client.send('Runtime.evaluate', {
      expression: 'window.__e2eUsageResponses', contextId: this.observer.context, returnByValue: true,
    });
    if (result.exceptionDetails || !Array.isArray(result.result.value?.responses)) throw new Error('The original page response recorder is unavailable');
    this.responseCapture = result.result.value as { responses: UsageResponse[]; active: boolean };
    await writeFile(join(this.electron.outputDirectory, `dashboard-page-responses-${this.evidenceId}.json`), JSON.stringify({
      observationOnly: true, promiseReturnReplaced: false, debuggerPauseAffectsTiming: true,
      ...this.responseCapture, observerFailureCount: this.observerFailures.length,
      independentLatest: this.current,
    }, null, 2));
    if (this.observerFailures.length) throw new AggregateError(this.observerFailures, 'Usage response observation failed; no payload inferred');
  }

  async stopPageResponseObservation(): Promise<void> {
    const observer = this.observer;
    if (!observer) return;
    const failures: unknown[] = [];
    try { await this.capturePageResponses(); } catch (error) { failures.push(error); }
    try {
      await observer.client.send('Runtime.evaluate', {
        expression: 'delete window.__e2eUsageResponses', contextId: observer.context,
      });
    } catch (error) { failures.push(error); }
    for (const breakpointId of observer.breakpoints) {
      try { await observer.client.send('Debugger.removeBreakpoint', { breakpointId }); } catch (error) { failures.push(error); }
    }
    try { await observer.client.send('Debugger.disable'); } catch (error) { failures.push(error); }
    try { await observer.client.detach(); } catch (error) { failures.push(error); }
    this.observer = undefined;
    if (failures.length) throw new AggregateError(failures, 'Usage observer cleanup failed; original evidence retained');
  }

  private async read(path: string, timeoutMs = 30_000): Promise<unknown> {
    const reply = await this.electron.fetchHostApi({ path, method: 'GET', timeoutMs });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('Public Dashboard reads must return HTTP 200; failures are not empty history');
    return reply.data.json;
  }

  async prepare(selectedName: string) {
    if (this.runtimes) throw new Error('Dashboard runtime baseline must be captured once');
    const directory = record(await this.read('/api/runtime-endpoints/list'));
    if (!Array.isArray(directory.endpoints)) throw new Error('Public runtime directory must contain endpoints');
    const runtimes: Runtime[] = [];
    for (const adapter of ['openclaw', 'matcha-agent']) {
      const matches = directory.endpoints.filter(value => record(record(value).endpointRef).runtimeAdapterId === adapter);
      const runtime = matches[0] as Runtime | undefined;
      if (matches.length !== 1 || !runtime || runtime.endpointRef.kind !== 'native-runtime'
        || typeof runtime.endpointRef.runtimeInstanceId !== 'string' || !runtime.endpointRef.runtimeInstanceId
        || typeof runtime.displayName !== 'string' || !runtime.displayName || runtime.lifecycle?.ready !== true
        || runtime.controlState?.readiness?.ready !== true
        || !runtime.capabilityFamilies?.some(value => value.family === 'usage' && value.availability === 'supported')) {
        throw new Error('Both public peer runtimes must be ready and support usage before the Dashboard journey');
      }
      runtimes.push(runtime);
    }
    if (runtimes.filter(runtime => runtime.displayName === selectedName).length !== 1
      || new Set(runtimes.map(runtime => runtime.displayName)).size !== 2) throw new Error('Dashboard selected name must identify exactly one peer endpoint');
    this.runtimes = runtimes;
    this.originalRuntime = selectedName;
    const format = await this.electron.page.evaluate(() => {
      const options = Intl.DateTimeFormat().resolvedOptions();
      return { locale: options.locale, timeZone: options.timeZone };
    });
    return { original: selectedName, openclaw: runtimes[0].displayName, matcha: runtimes[1].displayName, ...format };
  }

  async readHistory(selectedName: string, timeoutMs = 30_000) {
    const runtime = this.runtimes?.find(value => value.displayName === selectedName);
    if (!runtime) throw new Error('The selected Dashboard endpoint must belong to the original public peer directory');
    const scope = encodeURIComponent(JSON.stringify({ kind: 'runtime-instance', endpoint: runtime.endpointRef }));
    const history = this.decodeHistory(await this.read(`/api/runtime-host/usage/recent?scope=${scope}`, timeoutMs), runtime);
    this.current = { runtimeName: selectedName, endpoint: runtime.endpointRef, history };
    return { runtimeName: selectedName, history };
  }

  private decodeHistory(value: unknown, runtime: Runtime): History {
    const body = record(value);
    if (!exactKeys(body, ['entries', 'coverage']) || !Array.isArray(body.entries)) throw new Error('Dashboard requires the complete entries and coverage contract, not a legacy array');
    const identity = (value: Record<string, unknown>) => typeof value.sessionId === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(value.sessionId)
      && !/^.+\.checkpoint\.[0-9a-fA-F-]{36}$/.test(value.sessionId) && typeof value.agentId === 'string'
      && (runtime.endpointRef.runtimeAdapterId === 'matcha-agent' ? /^[A-Za-z0-9_-]+$/ : /^[a-z0-9][a-z0-9_-]{0,63}$/).test(value.agentId)
      && typeof value.timestamp === 'string' && Number.isFinite(Date.parse(value.timestamp));
    const required = ['sessionId', 'agentId', 'timestamp', 'inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'totalTokens'];
    const optional = ['model', 'provider', 'costUsd'];
    for (const value of body.entries) {
      const entry = record(value);
      if (!required.every(key => Object.hasOwn(entry, key)) || Object.keys(entry).some(key => !required.includes(key) && !optional.includes(key))
        || !identity(entry) || !required.slice(3).every(key => Number.isSafeInteger(entry[key]) && Number(entry[key]) >= 0)
        || (entry.model !== undefined && typeof entry.model !== 'string') || (entry.provider !== undefined && typeof entry.provider !== 'string')
        || (entry.costUsd !== undefined && (typeof entry.costUsd !== 'number' || !Number.isFinite(entry.costUsd) || entry.costUsd < 0))) {
        throw new Error('Public usage entry violates the safe current DTO');
      }
    }
    const coverage = record(body.coverage);
    if (runtime.endpointRef.runtimeAdapterId === 'openclaw') {
      if (!exactKeys(coverage, ['kind']) || coverage.kind !== 'reported') throw new Error('OpenClaw usage must retain its reported coverage');
    } else {
      if (!exactKeys(coverage, ['kind', 'hasMore', 'nativeOutcomeUnknown', 'unknownEntries']) || coverage.kind !== 'observed'
        || typeof coverage.hasMore !== 'boolean' || typeof coverage.nativeOutcomeUnknown !== 'boolean' || !Array.isArray(coverage.unknownEntries)) {
        throw new Error('Matcha usage must retain its observed coverage and explicit unknown facts');
      }
      for (const value of coverage.unknownEntries) {
        const entry = record(value);
        if (!exactKeys(entry, ['sessionId', 'agentId', 'timestamp', 'reason']) || !identity(entry)
          || !['native_result_session_mismatch', 'native_result_identity_missing', 'native_execution_error_placeholder', 'native_usage_scope_unknown', 'native_usage_missing_or_invalid'].includes(String(entry.reason))) {
          throw new Error('Public unknown usage entry must retain its identity, timestamp and supported reason');
        }
      }
    }
    return body as History;
  }

  prepareDetail(index: number): { sessionId: string; agentId: string } {
    if (!this.current || !this.current.history.entries[index]) throw new Error('Session usage details require a real returned row; no seeded identity or fallback');
    const { runtimeName, endpoint, history } = this.current;
    const entry = history.entries[index];
    const scope = encodeURIComponent(JSON.stringify({ kind: 'runtime-instance', endpoint }));
    const path = `/api/runtime-host/usage/session-timeseries?sessionId=${encodeURIComponent(entry.sessionId)}&agentId=${encodeURIComponent(entry.agentId)}&scope=${scope}`;
    this.detailTarget = { runtimeName, endpoint, entry, path };
    return { sessionId: entry.sessionId, agentId: entry.agentId };
  }

  async readDetail(): Promise<void> {
    if (!this.detailTarget) throw new Error('No exact public session usage target is bound');
    const target = this.detailTarget;
    const runtime = this.runtimes!.find(runtime => isDeepStrictEqual(runtime.endpointRef, target.endpoint))!;
    const history = this.decodeHistory(await this.read(target.path), runtime);
    if (!history.entries.every(entry => entry.sessionId === target.entry.sessionId && entry.agentId === target.entry.agentId)) {
      throw new Error('Session timeseries must retain the exact selected native identity and complete coverage');
    }
    target.history = history;
  }

  async observeDetail(phase: 'opened' | 'reopened' | 'collapsed', ui: DetailUi): Promise<void> {
    const target = this.detailTarget;
    if (!target?.history) throw new Error('The authoritative selected session timeseries is unavailable');
    await this.capturePageResponses();
    const exactResponses = this.responseCapture?.responses.filter(response => response.path === target.path && record(record(response.response).data).status === 200
      && record(response.response).ok === true && record(record(response.response).data).ok === true) ?? [];
    const samePagePayload = exactResponses.some(response => isDeepStrictEqual(record(record(response.response).data).json, target.history));
    const numeric = (value: string) => Number(value.replace(/\D/g, ''));
    const expectedPoints = target.history.entries;
    const timestamps = await this.electron.page.evaluate(entries => entries.map(entry => new Intl.DateTimeFormat(undefined, {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(new Date(entry.timestamp))), expectedPoints);
    const rowsMatch = ui.points.length === expectedPoints.length && expectedPoints.every((entry, index) => {
      const point = ui.points[index];
      const numbers = [numeric(point.total), ...point.metrics.map(numeric)];
      const expected = [entry.totalTokens, entry.inputTokens, entry.outputTokens,
        ...(entry.cacheReadTokens || entry.cacheWriteTokens ? [entry.cacheReadTokens + entry.cacheWriteTokens] : [])];
      return point.timestamp === timestamps[index] && isDeepStrictEqual(numbers, expected);
    });
    const collapsed = phase === 'collapsed';
    const reportedEmpty = target.history.coverage.kind === 'reported' && !expectedPoints.length;
    const matched = ui.runtimeName === target.runtimeName && ui.row.includes(target.entry.sessionId) && ui.row.includes(target.entry.agentId)
      && ui.loading === 0 && ui.errors === 0 && samePagePayload && (collapsed
        ? ui.sections === 0 && ui.text.length === 0 && ui.points.length === 0 && ui.expandedButtons === 0
        : ui.sections === 1 && ui.expandedButtons === 1 && rowsMatch && (!reportedEmpty || ui.text.some(text => ['这个 session 没有 token 明细', 'No token entries found for this session'].includes(text))));
    this.detailEvidence.push({ phase, target: structuredClone(target), ui, exactResponses, samePagePayload, matched });
    await writeFile(join(this.electron.outputDirectory, `dashboard-session-details-${this.evidenceId}.json`), JSON.stringify({ observations: this.detailEvidence, modelMessagesSubmitted: 0 }, null, 2));
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `usage-details-${this.evidenceId}-${this.detailEvidence.length}-${target.endpoint.runtimeAdapterId}-${phase}.png`), timeout: 5_000 });
    if (!matched) throw new Error('Session usage detail does not exactly match the selected native timeseries and actual page response');
  }

  async recordMismatch(phase: 'first' | 'deadline', expected: { window: string; group: string; page: number }, observation: unknown): Promise<void> {
    if (!this.current) throw new Error('A usage mismatch requires the exact native snapshot used by its comparison');
    const failures: unknown[] = [];
    try { await this.capturePageResponses(); } catch (error) { failures.push(error); }
    this.mismatches.push({ at: Date.now(), phase, expected, ...this.current, ui: observation, uiReadAfterComparison: true, pageResponses: this.responseCapture?.responses });
    try {
      await writeFile(join(this.electron.outputDirectory, `dashboard-mismatch-usage-${this.evidenceId}.json`), JSON.stringify({
        originalRuntime: this.originalRuntime, mismatches: this.mismatches, modelMessagesSubmitted: 0,
        limits: 'Failure observation only; debugger and screenshots affect timing. No warmup, rescue reload or request replay; the original native read budget is unchanged.',
      }, null, 2));
    } catch (error) { failures.push(error); }
    try {
      await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `dashboard-usage-mismatch-${this.mismatches.length}-${phase}-${this.evidenceId}.png`), timeout: 5_000 });
    } catch (error) { failures.push(error); }
    if (failures.length) throw new AggregateError(failures, 'Dashboard mismatch evidence could not be fully preserved');
  }

  async recordObservation(observation: unknown): Promise<void> {
    if (!this.current) throw new Error('The selected native usage snapshot is required before recording its UI observation');
    await this.capturePageResponses();
    this.observations.push({ ...this.current, ui: observation, pageResponses: this.responseCapture?.responses });
    await writeFile(join(this.electron.outputDirectory, `dashboard-usage-${this.evidenceId}.json`), JSON.stringify({
      originalRuntime: this.originalRuntime, observations: this.observations, modelMessagesSubmitted: 0,
    }, null, 2));
  }
}

import { Ability } from '@serenity-js/core';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { repositoryRoot } from '../config/electron.js';
import type { UseElectron } from './use-electron.ability.js';

type Filters = { moduleValue: string; status: string };
type NativeCall = { callId: string; command: string; module: string; status: string; start: number; end: number | null; revision: number; detail: unknown };
type NativePage = { items: NativeCall[]; next: string | null };
type Transition = { revision: number; status: string; at: number; detail: unknown };
type History = { items: Transition[]; next: number | null };
type ListUi = {
  filters: Filters; rows: string[][]; page: string; previous: boolean; next: boolean; empty: string[]; errors: string[]; busy: boolean;
};
type DetailUi = {
  callId: string; title: string; results: string[]; resultTerms: string[]; technical: string[]; technicalTerms: string[];
  statuses: string[]; times: (string | null)[]; changeTerms: string[]; changes: string[]; errors: string[];
};
type Labels = {
  page: string; empty: string; inProgress: string;
  commands: Record<string, string>; modules: Record<string, string>; statuses: Record<string, string>;
  fields: Record<string, string>; values: Record<string, string>;
};
type Diagnostic = { kind: string; failure: null; receipt: { archiveId: string; terminal: string; entries: number; bytes: number } };

export class CallLog extends Ability {
  private language!: string;
  private timezone!: string;
  private labels!: Labels;
  private firstCursor: string | null = null;
  private firstPageIds = new Set<string>();
  private target?: NativeCall;
  private manualRefreshStarted?: number;
  private readonly observations: unknown[] = [];

  constructor(private readonly electron: UseElectron) { super(); }

  async prepare(): Promise<void> {
    const { language, timezone } = await this.electron.page.evaluate(() => ({
      language: JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }));
    if (!['en', 'zh', 'ja', 'ru'].includes(language)) throw new Error('The actual Call Log UI language is unavailable');
    this.language = language;
    this.timezone = timezone;
    this.labels = JSON.parse(await readFile(join(repositoryRoot, 'src/i18n/locales', language, 'common.json'), 'utf8')).calls;
  }

  markRefresh(): void { this.manualRefreshStarted = Date.now(); }

  async refreshCanBeObserved(): Promise<boolean> {
    const previous = await this.lastListMetric();
    return previous !== undefined && Date.now() - Date.parse(previous.ts) >= 1_000;
  }

  async refreshWasRead(): Promise<boolean> { return await this.readRefreshMetric() !== null; }

  async observeList(phase: string, filters: Filters, page: number, selector: string): Promise<number | undefined> {
    const before = page === 2 ? this.firstCursor : null;
    if (page === 2 && before === null) throw new Error('The real first page did not provide a next cursor');
    const query = { module: filters.moduleValue || null, status: filters.status || null, before, limit: 50 };
    const deadline = Date.now() + 15_000;
    let mismatches = 0;
    let initialMismatch: { native: NativePage; ui: ListUi; after: NativePage; stable: boolean } | undefined;
    let native = await this.read<NativePage>('list', query, 5_000);
    let after: NativePage;
    let ui: ListUi;
    let stable: boolean;
    for (;;) {
      ui = await this.readListUi(selector);
      after = await this.read<NativePage>('list', query, 5_000);
      stable = isDeepStrictEqual(native, after);
      if (stable && this.matchesList(native, ui)) break;
      initialMismatch ??= { native, ui, after, stable };
      mismatches++;
      if (ui.errors.length || Date.now() >= deadline) break;
      native = after;
      await delay(100);
    }
    if (phase === 'all') {
      this.firstCursor = native.next;
      this.firstPageIds = new Set(native.items.map(call => call.callId));
    }
    const filtered = native.items.every(call => (!query.module || call.module === query.module) && (!query.status || call.status === query.status));
    const unique = new Set(native.items.map(call => call.callId)).size === native.items.length;
    const refreshMetric = phase === 'refresh' ? await this.readRefreshMetric() : null;
    const agrees = stable && filtered && unique && (phase !== 'refresh' || refreshMetric !== null)
      && (page !== 2 || native.items.every(call => !this.firstPageIds.has(call.callId))) && this.matchesList(native, ui) && isDeepStrictEqual(ui.filters, filters)
      && ui.page === this.labels.page.replace('{{page}}', String(page)) && ui.previous === (page > 1) && ui.next === (native.next !== null)
      && ui.errors.length === 0 && isDeepStrictEqual(ui.empty, native.items.length ? [] : [this.labels.empty]);
    this.observations.push({ phase, query, ui, native, after, stable, initialMismatch, nonmatchingSamples: mismatches, refreshMetric, agrees });
    await this.save();
    if (!agrees || phase === 'page-2' || phase === 'empty') await this.screenshot(phase);
    if (!agrees) throw new Error(`Visible Call Log rows or pagination disagree with the native ${phase} page`);
    if (phase === 'empty' ? native.items.length !== 0 : native.items.length === 0) {
      throw new Error(`The real ${phase} result did not have the required row presence`);
    }
    if (phase !== 'succeeded') return;
    const position = native.items.findIndex(call => call.command === 'diagnostics.archive' && (call.detail as Partial<Diagnostic>).receipt?.terminal === 'completed');
    if (position < 0) throw new Error('This dedicated profile needs a real completed diagnostics call for the read-only detail check');
    this.target = native.items[position];
    await this.save();
    return position + 1;
  }

  async observeDetail(ui: DetailUi): Promise<void> {
    const target = this.target;
    if (!target) throw new Error('The selected diagnostic row requires an exact native call identity');
    const call = await this.read<NativeCall>('get', { callId: target.callId });
    const history = await this.read<History>('history', { callId: target.callId, limit: 50 });
    const last = history.items.at(-1);
    const detail = call.detail as Diagnostic;
    const receipt = detail.receipt;
    const field = (name: string) => this.labels.fields[name] ?? name;
    const receiptFields = ['bytes', 'entries', 'terminal'] as const;
    const business = receiptFields.map(name => `${field('receipt')} · ${field(name)}`);
    const value = (name: string) => this.labels.values[name] ?? name;
    const result = receipt ? [String(receipt.bytes), String(receipt.entries), value(receipt.terminal)] : [];
    const prior = (history.items.at(-2)?.detail as Partial<Diagnostic> | undefined)?.receipt;
    const changes = receiptFields.map((name, index) => ({ name, index })).filter(({ name }) => prior?.[name] !== receipt?.[name]);
    const agrees = isDeepStrictEqual(call, target) && call.status === 'succeeded' && call.end !== null
      && call.module === 'diagnostics' && call.command === 'diagnostics.archive' && detail.kind === 'collectArchive' && detail.failure === null
      && receipt?.terminal === 'completed' && /^[a-f0-9]{32}$/.test(receipt.archiveId) && receipt.entries > 0 && receipt.bytes > 0
      && ui.callId === call.callId && ui.title === this.operation(call) && ui.errors.length === 0
      && isDeepStrictEqual(ui.resultTerms, business) && isDeepStrictEqual(ui.results, result)
      && isDeepStrictEqual(ui.changeTerms, changes.map(({ index }) => business[index]))
      && isDeepStrictEqual(ui.changes, changes.map(({ index }) => result[index]))
      && isDeepStrictEqual(ui.technicalTerms, ['command', 'revision', 'start', 'end', 'kind'].map(field).concat(`${field('receipt')} · ${field('archiveId')}`))
      && isDeepStrictEqual(ui.technical, [call.command, String(call.revision), this.time(call.start), this.time(call.end), detail.kind, receipt.archiveId])
      && history.next === null && history.items.length > 1 && last?.revision === call.revision && last.status === call.status
      && isDeepStrictEqual(last.detail, call.detail) && history.items.every((step, index) => index === 0 || (step.revision > history.items[index - 1].revision && step.at >= history.items[index - 1].at))
      && isDeepStrictEqual(ui.statuses, history.items.map(step => this.labels.statuses[step.status]))
      && isDeepStrictEqual(ui.times, history.items.map(step => new Date(step.at).toISOString()));
    this.observations.push({ phase: 'detail', ui, call, history, agrees });
    await this.save();
    await this.screenshot('detail');
    if (!agrees) throw new Error('The same native diagnostics call disagrees with the displayed result, technical identity or revision history');
  }

  async observeClosed(focus: boolean, dialogs: number): Promise<void> {
    this.observations.push({ phase: 'closed', focus, dialogs });
    await this.save();
    if (!focus || dialogs !== 0) throw new Error('The Call Log sheet did not close and return focus to its original row');
  }

  async auditHead(module: string): Promise<string | null> {
    const page = await this.read<NativePage>('list', { module, limit: 1 }, 5_000);
    return page.items[0]?.callId ?? null;
  }

  async auditSince(module: string, anchor: string | null) {
    const pages = [];
    let before: string | null = null;
    for (let index = 0; index < 10; index++) {
      const page: NativePage = await this.read<NativePage>('list', { module, before, limit: 50 }, 5_000);
      pages.push({ before, ...page });
      if (anchor === null ? page.next === null : page.items.some(call => call.callId === anchor)) return pages;
      if (page.next === null || page.next === before) break;
      before = page.next;
    }
    throw new Error(`The native ${module} audit did not reach its original call`);
  }

  private async readListUi(selector: string): Promise<ListUi> {
    return this.electron.page.locator(selector).evaluate(node => {
      const container = node.parentElement!;
      const selects = container.querySelectorAll('select');
      const pager = node.nextElementSibling!;
      const buttons = pager.querySelectorAll('button');
      return {
        filters: { moduleValue: selects[0].value, status: selects[1].value },
        rows: Array.from(node.querySelectorAll('tbody > tr:has(> td > button[aria-haspopup="dialog"])'), row =>
          Array.from(row.querySelectorAll('td'), cell => cell.innerText)),
        page: pager.querySelector('span')!.innerText, previous: !buttons[0].disabled, next: !buttons[1].disabled,
        empty: Array.from(node.querySelectorAll<HTMLElement>('tbody > tr > td[colspan] > p:first-of-type'), child => child.innerText),
        errors: Array.from(container.querySelectorAll<HTMLElement>('[role="alert"]'), child => child.innerText),
        busy: node.getAttribute('aria-busy') === 'true',
      };
    }, { timeout: 5_000 });
  }

  private matchesList(native: NativePage, ui: ListUi): boolean {
    return !ui.busy && isDeepStrictEqual(ui.rows, native.items.map(call => [
      this.operation(call), this.labels.modules[call.module] ?? call.module, this.labels.statuses[call.status], this.time(call.start), this.duration(call),
    ]));
  }

  private async read<T>(operation: 'list' | 'get' | 'history', body: object, timeoutMs = 30_000): Promise<T> {
    const reply = await this.electron.fetchHostApi({ path: `/api/calls/${operation}`, method: 'POST', body, timeoutMs });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !reply.data.json) {
      this.observations.push({ phase: 'native-read-failure', operation, body, status: reply.ok ? reply.data.status : null });
      await this.save();
      throw new Error(`Native Call Log ${operation} read is unavailable`);
    }
    return reply.data.json as T;
  }

  private async lastListMetric() {
    const log = await readFile(join(this.electron.outputDirectory, 'electron.log'), 'utf8');
    const rows = [...log.matchAll(/renderer info \[ui-metric\] hostapi\.fetch (\{"path":"\/api\/calls\/list",[^\r\n]*\})/g)];
    const last = rows.at(-1);
    return last && JSON.parse(last[1]) as { path: string; method: string; status: number; ts: string };
  }

  private async readRefreshMetric() {
    const started = this.manualRefreshStarted;
    const response = await this.lastListMetric();
    return started !== undefined && response && response.method === 'POST' && response.status === 200 && Date.parse(response.ts) >= started
      ? { started, response } : null;
  }

  private operation(call: NativeCall) { return this.labels.commands[call.command.replaceAll('.', '_')] ?? call.command; }
  private time(value: number) { return new Date(value).toLocaleString(this.language, { timeZone: this.timezone }); }
  private duration(call: NativeCall) {
    if (call.end === null) return this.labels.inProgress;
    const elapsed = call.end - call.start;
    const [divisor, unit] = elapsed < 1_000 ? [1, 'millisecond'] : elapsed < 60_000 ? [1_000, 'second'] : [60_000, 'minute'];
    return new Intl.NumberFormat(this.language, { style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits: 1 }).format(elapsed / divisor);
  }
  private async save() {
    await writeFile(join(this.electron.outputDirectory, 'call-log.json'), JSON.stringify({
      language: this.language, timezone: this.timezone, labels: this.labels, target: this.target?.callId ?? null,
      observations: this.observations, mutationsSubmitted: 0, modelMessagesSubmitted: 0,
    }, null, 2));
  }
  private async screenshot(phase: string) {
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `call-log-${phase}.png`), timeout: 5_000 });
  }
}

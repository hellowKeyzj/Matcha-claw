import { Ability } from '@serenity-js/core';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { appProjectRoot, licensedProfileRoot, repositoryRoot } from '../config/electron.js';
import type { UseChat } from './use-chat.ability.js';
import { UseElectron } from './use-electron.ability.js';

type Manifest = {
  id: string; name: string; version: string; description?: string; main?: string; backend?: unknown;
  contributes: {
    readers?: { name: string; extensions: string[]; mimeTypes?: string[] }[];
    connectors?: { displayName: string; description?: string }[];
    applications?: { id: string; name: string; placement?: string }[];
    tools?: { description: string }[];
  };
};
type Version = { manifest: Manifest; digest: string; origin: string; installedAt: string };
type BrowseUi = {
  heading: string; query: string | null; count: string | null;
  items: { id: string | null; name: string; description: string[]; metadata: string[]; links: string[] }[];
  detail: { name: string; id: string; version: string; origin: string; description: string[]; enabled: string | null; capabilities: string[] } | null;
  noMatches: number; clear: number; focusedNames: string[]; searchFocused: number; errors: number; confirmations: number; frames: number;
};
type Installed = Version & { enabled: boolean; previous?: Version };
type Mutation = 'import' | 'update' | 'rollback' | 'disable' | 'enable' | 'uninstall';
type Catalog = { revision: number; plugins: Installed[] };
type AuthoringChat = Awaited<ReturnType<UseChat['applicationDraftFacts']>>;
type DevelopmentListView = { heading: string; empty: string[]; alerts: string[]; rows: number; frames: number };
type DevelopmentConnection = { developmentId: string; baseUrl: string; token: string };
type DevelopmentRevision = { developmentId: string; state: 'active'; revision: number; manifest: Manifest; digest: string };
const missingDevelopmentEntry = 'A declared package entry is missing.';

export class ApplicationPlugin extends Ability {
  private source?: string;
  private id = '';
  private name = '';
  private package?: { version: string; manifest: Record<string, unknown>; digest: string };
  private baseline: Installed[] = [];
  private pending?: Mutation;
  private installed?: Installed;
  private operations: { operation: Mutation; plugin: Installed | null }[] = [];
  private unchangedCatalog?: Catalog;
  private readonly unchangedObservations: { revision: number; pluginCount: number }[] = [];
  private packageKind: 'page' | 'both' | 'reader' = 'page';
  private workspaceBaseline?: { open: boolean };
  private developmentPreview?: { baseline: Awaited<ReturnType<ApplicationPlugin['authoringFacts']>>; connection?: DevelopmentConnection; revision?: DevelopmentRevision };
  private workspaceFrame?: { matches: () => Promise<boolean>; dispose: () => Promise<void> };
  private readonly workspaceObservations: { pane: 'main' | 'side' | 'hidden'; count: string; sameFrame: boolean }[] = [];
  private authoring?: { language: string; prompt: string; draft: string; chat: AuthoringChat; applications: Awaited<ReturnType<ApplicationPlugin['authoringFacts']>> };
  private browse?: { baseline: Catalog; target: Installed; labels: Record<string, unknown>; originalQuery: string; queries: { id: string; name: string; description: string; absent: string }; observations: unknown[]; finalCatalog?: Catalog; restored?: boolean };

  constructor(private readonly electron: UseElectron) { super(); }

  private async catalogSnapshot(): Promise<Catalog> {
    const reply = await this.electron.fetchHostApi({ path: '/api/app-plugins', method: 'GET' });
    const value = reply.ok ? reply.data.json as { revision?: number; plugins?: Installed[] } | null : null;
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !value || !Number.isSafeInteger(value.revision)
      || !Array.isArray(value.plugins) || new Set(value.plugins.map(plugin => plugin.manifest.id)).size !== value.plugins.length) {
      throw new Error('Application plugin public catalog is unavailable or invalid');
    }
    return { revision: value.revision!, plugins: value.plugins };
  }

  async beginAuthoring(chat: AuthoringChat): Promise<string> {
    const { composer, selection, messages, model, route } = chat.ui;
    if (this.authoring || composer !== '' || messages !== 0 || model !== 'personal/gpt-6-luna' || route !== '#/'
      || selection.selected.length !== 0 || selection.searchOpen || selection.headers.filter(header => header.active).length !== 1) {
      throw new Error('Application authoring requires an untouched empty Agent draft on the dedicated Chat');
    }
    const setup = await this.authoringSetup();
    const baseline = { ...setup, chat, applications: await this.authoringFacts() };
    await this.retainAuthoringProof('prepared', baseline, true);
    this.authoring = baseline;
    return setup.draft;
  }

  private async authoringSetup() {
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    if (language !== 'en' && language !== 'zh' && language !== 'ja' && language !== 'ru') throw new Error('The application authoring locale is unavailable');
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/application-plugins/locales', language, 'applicationPlugins.json'), 'utf8')) as {
      makePrompt?: unknown; category?: { application?: unknown };
    };
    if (typeof labels.makePrompt !== 'string' || !labels.makePrompt.includes('{{category}}') || typeof labels.category?.application !== 'string') {
      throw new Error('The exact application authoring copy is unavailable');
    }
    return { language, prompt: labels.makePrompt.replace('{{category}}', labels.category.application), draft: `E2E ${randomUUID()}\n保留这行 · Keep this line` };
  }

  private async authoringFacts() {
    const reply = await this.electron.fetchHostApi({ path: '/api/app-plugins/development-list', method: 'POST', body: {} });
    const value = reply.ok ? reply.data.json as { developments?: unknown[] } | null : null;
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !Array.isArray(value?.developments)) {
      throw new Error('The exact public application development inventory is unavailable');
    }
    return { catalog: await this.catalogSnapshot(), developments: value.developments };
  }

  async beginDevelopmentList() {
    const facts = await this.authoringFacts();
    await writeFile(join(this.electron.outputDirectory, 'application-development-list-baseline.json'), JSON.stringify(facts, null, 2), { flag: 'wx' });
    if (facts.developments.length !== 0) throw new Error('This preview empty-state journey requires a genuinely empty development list');
    return facts;
  }

  async observeDevelopmentListRefresh(label: string, click: () => Promise<void>): Promise<void> {
    const page = this.electron.page;
    const button = page.getByTestId('chat-workspace-host').getByRole('button', { name: label, exact: true });
    const watch = await button.evaluateHandle(element => {
      if (!(element instanceof HTMLButtonElement) || element.disabled) throw new Error('Development refresh is not ready');
      const previousDisabled: boolean[] = [];
      // Record the transition even if the local response completes between UI polls.
      const observer = new MutationObserver(changes => previousDisabled.push(...changes.map(change => change.oldValue !== null)));
      observer.observe(element, { attributeFilter: ['disabled'], attributeOldValue: true });
      return { element, observer, previousDisabled };
    });
    const failures: unknown[] = [];
    const startedAt = Date.now();
    let settled = false;
    try {
      await click();
      const ready = await page.waitForFunction(({ element, previousDisabled }) =>
        element.isConnected && !element.disabled && previousDisabled[0] === false && previousDisabled[1] === true,
      watch, { timeout: 25_000, polling: 100 });
      await ready.dispose();
      settled = true;
    } catch (error) { failures.push(error); }
    try {
      const previousDisabled = await watch.evaluate(({ observer, previousDisabled }) => {
        observer.disconnect();
        return previousDisabled;
      });
      await writeFile(join(this.electron.outputDirectory, 'application-development-list-refresh-transition.json'), JSON.stringify({
        startedAt, endedAt: Date.now(), settled, previousDisabled,
      }, null, 2), { flag: 'wx' });
    } catch (error) { failures.push(error); }
    try { await watch.dispose(); } catch (error) { failures.push(error); }
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, 'Development list refresh and independent observation failures are retained');
  }

  async observeDevelopmentList(phase: 'opened' | 'refreshed' | 'reopened' | 'restored',
    baseline: Awaited<ReturnType<ApplicationPlugin['beginDevelopmentList']>>, ui: DevelopmentListView | null, startedAt?: number): Promise<void> {
    const observedAt = Date.now();
    const facts = await this.authoringFacts();
    const unchanged = isDeepStrictEqual(facts, baseline);
    await writeFile(join(this.electron.outputDirectory, `application-development-list-${phase}.json`), JSON.stringify({
      startedAt, observedAt, ui, facts, unchanged,
    }, null, 2), { flag: 'wx' });
    if (ui && unchanged) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `application-development-list-${phase}.png`), timeout: 5_000 });
    if (!unchanged) throw new Error(`Development list ${phase} did not preserve the installed catalog and development inventory`);
  }

  private async createDevelopmentConnection(): Promise<DevelopmentConnection> {
    if (this.electron.profileRoot !== licensedProfileRoot) throw new Error('Development setup requires the exact owned licensed profile');
    const { host: stateDirectory } = await this.electron.observeStorageLocations();
    if (await realpath(stateDirectory) !== join(await realpath(this.electron.profileRoot), 'user-data', 'runtime-host')) {
      throw new Error('The owned Host state path must not resolve outside its profile');
    }
    const executable = join(appProjectRoot, 'runtime-host', 'dist', `${process.platform}-${process.arch}`, process.platform === 'win32' ? 'runtime-host.exe' : 'runtime-host');
    const request = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'matcha-electron-e2e', version: '1.0.0' } } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'app_plugins_sdk', arguments: {} } },
    ].map(value => JSON.stringify(value)).join('\n');
    const output = await new Promise<string>((accept, reject) => {
      const env = { ...process.env };
      delete env.MATCHA_IAB_CAPABILITY;
      const child = execFile(executable, ['mcp', '--state-dir', stateDirectory], { cwd: appProjectRoot, env, windowsHide: true, timeout: 30_000, maxBuffer: 128 * 1024 }, (error, stdout) => {
        if (error) reject(new Error(`Native app_plugins_sdk did not settle normally (code ${error.code ?? 'unknown'}); do not retry creation`));
        else accept(stdout);
      });
      child.stdin?.on('error', () => {});
      child.stdin?.end(`${request}\n`);
    });
    try {
      const messages = output.trim().split(/\r?\n/).map(line => JSON.parse(line));
      const initialized = messages.find(value => value.id === 1)?.result;
      const call = messages.find(value => value.id === 2)?.result;
      const content = call?.content;
      if (initialized?.protocolVersion !== '2025-11-25' || initialized?.serverInfo?.name !== 'matcha' || call?.isError === true
        || !Array.isArray(content) || content.length !== 1 || content[0].type !== 'text') throw new Error();
      const reply = JSON.parse(content[0].text);
      const { developmentId, baseUrl, token } = reply.development as DevelopmentConnection;
      const url = new URL(baseUrl);
      if (reply.packageName !== '@matcha/app-plugins-sdk' || !/^[a-f0-9-]{36}$/.test(developmentId) || !/^[a-f0-9]{64}$/.test(token)
        || url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.username || url.password
        || url.pathname !== `/development/${developmentId}` || url.search || url.hash || reply.sdk?.url !== `${url.href}/sdk`) throw new Error();
      return { developmentId, baseUrl: url.href, token };
    } catch {
      throw new Error('Native app_plugins_sdk did not return a verified development connection; do not retry creation');
    }
  }

  async prepareDevelopmentPreview(version: '1.0.0' | '1.1.0') {
    if (version === '1.0.0') {
      if (this.developmentPreview) throw new Error('Development preview creation may be submitted only once');
      const baseline = await this.authoringFacts();
      this.developmentPreview = { baseline };
      const connection = await this.createDevelopmentConnection();
      this.developmentPreview.connection = connection;
      await this.retainDevelopmentPreview('created', { developmentId: connection.developmentId, source: 'app_plugins_sdk', baseline });
      await this.prepare('both', this.electron.outputDirectory);
      if (!isDeepStrictEqual(await this.authoringFacts(), { catalog: baseline.catalog, developments: [...baseline.developments, { developmentId: connection.developmentId, state: 'active' }] })) {
        throw new Error('The native creation did not add exactly the owned empty development instance');
      }
    } else {
      if (this.developmentPreview?.revision?.revision !== 1) throw new Error('Hot update requires the confirmed initial development revision');
      await this.pack(version);
    }
    const journey = this.developmentPreview!;
    const connection = journey.connection!;
    const packed = this.package!;
    const bytes = await readFile(join(this.source!, `${packed.version}.zip`));
    if (createHash('sha256').update(bytes).digest('hex') !== packed.digest) throw new Error('The owned development ZIP changed');
    const upload = await this.requestDevelopment(connection, 'package', 'POST', bytes) as DevelopmentRevision;
    const expected = { developmentId: connection.developmentId, state: 'active', revision: version === '1.0.0' ? 1 : 2, manifest: packed.manifest, digest: packed.digest };
    await this.retainDevelopmentPreview(`upload-${expected.revision}`, { expected, upload, archiveBytes: bytes.length });
    if (Object.entries(expected).some(([key, value]) => !isDeepStrictEqual(upload[key as keyof DevelopmentRevision], value))) {
      throw new Error('The development owner did not confirm the exact uploaded package and revision');
    }
    journey.revision = upload;
    return { developmentId: connection.developmentId, name: this.name };
  }

  private async requestDevelopment(connection: DevelopmentConnection, action: 'package' | 'stop', method: 'POST' | 'DELETE', bytes?: Buffer): Promise<unknown> {
    try {
      const reply = await fetch(`${connection.baseUrl}${action === 'package' ? '/package' : ''}`, {
        method, redirect: 'error', signal: AbortSignal.timeout(15_000), headers: { Authorization: `Bearer ${connection.token}`, ...(bytes ? { 'Content-Type': 'application/zip' } : {}) },
        ...(bytes ? { body: new Uint8Array(bytes) } : {}),
      });
      if (!reply.ok) {
        const body = reply.status === 400 ? await reply.json().catch(() => null) as { error?: unknown } | null : null;
        return { status: reply.status, ...(body?.error === missingDevelopmentEntry ? { error: body.error } : {}) };
      }
      return await reply.json();
    } catch {
      throw new Error(`Development ${action} response was not confirmed; no mutation will be retried`);
    }
  }

  private developmentFrame() {
    const host = this.electron.page.getByTestId('chat-workspace-host');
    const selector = `iframe[title=${JSON.stringify(this.name)}]`;
    return { host, iframe: host.locator(selector), frame: host.frameLocator(selector) };
  }

  async submitIncompleteDevelopmentPackage(startedAt: number): Promise<void> {
    const { connection, revision } = this.developmentPreview ?? {};
    if (!connection || revision?.revision !== 1 || !this.source) throw new Error('Rejection requires the confirmed initial owned revision');
    const archive = join(this.source, 'incomplete-update.zip');
    const manifest = { ...revision.manifest, version: '1.1.0' };
    // A regular ZIP with a missing file models an incomplete build without weakening the SDK packer.
    const script = 'import sys, zipfile\nwith zipfile.ZipFile(sys.argv[1], "x") as archive: archive.writestr("manifest.json", sys.argv[2])';
    await new Promise<void>((accept, reject) => {
      execFile('python', ['-I', '-X', 'utf8', '-c', script, archive, JSON.stringify(manifest)],
        { cwd: repositoryRoot, timeout: 15_000, maxBuffer: 128 * 1024, windowsHide: true }, error => {
          if (error) reject(new Error('Could not write the owned incomplete development ZIP', { cause: error }));
          else accept();
        });
    });
    const bytes = await readFile(archive);
    const { host, iframe, frame } = this.developmentFrame();
    const alert = host.getByRole('tabpanel', { name: new RegExp(`^${this.name}(?:\\s|$)`) }).getByRole('alert');
    const before = await frame.getByRole('button', { name: 'Count 1', exact: true }).textContent({ timeout: 5_000 });
    if (await alert.count() !== 0 || before !== 'Count 1') throw new Error('The original preview was not interactive and clear of errors before upload');
    const original = await iframe.elementHandle({ timeout: 5_000 });
    const failures: unknown[] = [];
    try {
      const submittedAt = Date.now();
      const upload = await this.requestDevelopment(connection, 'package', 'POST', bytes);
      await this.retainDevelopmentPreview('incomplete-upload', {
        startedAt, submittedAt, receivedAt: Date.now(), manifest, upload, archiveBytes: bytes.length, packageSha256: createHash('sha256').update(bytes).digest('hex'),
      });
      if (!isDeepStrictEqual(upload, { status: 400, error: missingDevelopmentEntry })) throw new Error('The native development owner did not confirm the missing-entry rejection');
      const reply = await this.electron.fetchHostApi({ path: '/api/app-plugins/development-status', method: 'POST', body: { developmentId: revision.developmentId } });
      const status = reply.ok && reply.data.ok && reply.data.status === 200 ? reply.data.json as (DevelopmentRevision & { error?: string }) | null : null;
      await this.retainDevelopmentPreview('rejection-status', { observedAt: Date.now(), httpStatus: reply.ok ? reply.data.status : null, status });
      if (status?.error !== missingDevelopmentEntry || status.revision !== revision.revision || status.digest !== revision.digest) {
        throw new Error('The original native revision did not retain the confirmed package rejection');
      }
      await alert.waitFor({ state: 'visible', timeout: 25_000 });
      const uiError = await alert.textContent({ timeout: 5_000 });
      await this.observeDevelopmentPreview('rejected', startedAt);
      const sameFrame = await iframe.evaluate((node, previous) => node === previous, original, { timeout: 5_000 });
      await this.retainDevelopmentPreview('retained-frame', { observedAt: Date.now(), before, uiError, sameFrame });
      if (uiError !== missingDevelopmentEntry || !sameFrame) throw new Error('The opened preview did not display the exact rejection and retain its frame');
    } catch (error) { failures.push(error); }
    try { await original.dispose(); } catch (error) { failures.push(error); }
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, 'Development rejection and independent frame observation cleanup failed');
  }

  async observeDevelopmentPreview(phase: 'opened' | 'updated' | 'rejected' | 'reopened', startedAt: number): Promise<void> {
    const journey = this.developmentPreview;
    const revision = journey?.revision;
    if (!journey || !revision || !this.source) throw new Error('A confirmed owned development revision is required');
    const path = '/api/app-plugins/development-bundle';
    const reply = await this.electron.fetchHostApi({ path, method: 'POST', body: { developmentId: revision.developmentId, revision: revision.revision, entry: 'index.html' } });
    const original = await readFile(join(this.source, revision.manifest.version, 'index.html'));
    const html = reply.ok && reply.data.ok && reply.data.status === 200 ? (reply.data.json as { html?: string } | null)?.html : undefined;
    const facts = await this.authoringFacts();
    const expected = { developmentId: revision.developmentId, state: revision.state, revision: revision.revision, manifest: revision.manifest, digest: revision.digest };
    const { iframe, frame } = this.developmentFrame();
    const version = `Version ${revision.manifest.version}`;
    const ui = await frame.getByText(version, { exact: true }).textContent({ timeout: 25_000 });
    const heading = await frame.getByRole('heading', { name: this.name, exact: true }).textContent({ timeout: 5_000 });
    const clicksBefore = phase === 'rejected' ? 1 : 0;
    const counter = frame.getByRole('button', { name: `Count ${clicksBefore}`, exact: true });
    await counter.click({ timeout: 5_000 });
    const expectedCounter = `Count ${clicksBefore + 1}`;
    const outcome = await frame.getByRole('button', { name: expectedCounter, exact: true }).textContent({ timeout: 5_000 });
    const appDocument = await iframe.getAttribute('srcdoc', { timeout: 5_000 });
    const assetRoot = `matcha-app://${revision.manifest.id}/development/${revision.developmentId}/${revision.revision}/${revision.digest}/`;
    const archive = await readFile(join(this.source, `${revision.manifest.version}.zip`));
    const packageSha256 = createHash('sha256').update(archive).digest('hex');
    const native = { status: reply.ok ? reply.data.status : null, html, facts };
    const observedAt = Date.now();
    const passed = ui === version && heading === this.name && outcome === expectedCounter && !!appDocument?.includes(assetRoot)
      && html === original.toString('utf8') && packageSha256 === revision.digest
      && isDeepStrictEqual(facts, { catalog: journey.baseline.catalog, developments: [...journey.baseline.developments, expected] });
    await this.retainDevelopmentPreview(phase, { startedAt, observedAt, expected, native, browser: { version: ui, heading, counter: outcome, assetRootBound: !!appDocument?.includes(assetRoot) }, packageSha256, passed });
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `application-development-preview-${phase}.png`), timeout: 5_000 });
    if (!passed) throw new Error('The selected development frame, package bytes and real owner revision do not agree');
  }

  async stopDevelopmentPreview(): Promise<void> {
    const journey = this.developmentPreview;
    if (!journey) return;
    const connection = journey.connection;
    const before = await this.authoringFacts();
    const own = before.developments.find(value => (value as { developmentId: string }).developmentId === connection?.developmentId) as { state: string } | undefined;
    let stop: unknown;
    if (connection && own?.state === 'active') stop = await this.requestDevelopment(connection, 'stop', 'DELETE');
    const after = await this.authoringFacts();
    const stopped = after.developments.filter(value => (value as { developmentId: string }).developmentId === connection?.developmentId) as { state: string }[];
    const unrelated = after.developments.filter(value => (value as { developmentId: string }).developmentId !== connection?.developmentId);
    const tempPath = connection && join(this.electron.profileRoot, 'user-data', 'app-plugin-agent', 'development', connection.developmentId);
    const temporaryRemoved = !tempPath || await lstat(tempPath).then(() => false, (error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
      return true;
    });
    const restored = isDeepStrictEqual(after.catalog, journey.baseline.catalog) && isDeepStrictEqual(unrelated, journey.baseline.developments)
      && (!connection || stopped.length === 1 && stopped[0].state === 'stopped' && isDeepStrictEqual(stop, { state: 'stopped' })) && temporaryRemoved;
    await this.retainDevelopmentPreview('stopped', { before, stop, after, temporaryRemoved, restored });
    if (!restored) throw new Error('The exact owned development stop or unrelated inventories were not confirmed');
  }

  private async retainDevelopmentPreview(phase: string, value: unknown): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, `application-development-preview-${phase}.json`), JSON.stringify(value, null, 2), { flag: 'wx' });
  }

  ownsAuthoringDraft(view: AuthoringChat['ui']): boolean {
    const saved = this.authoring;
    if (!saved) throw new Error('The original application authoring draft is unavailable');
    if (view.route !== saved.chat.ui.route || !isDeepStrictEqual(view.selection, saved.chat.ui.selection)) {
      throw new Error('Will not clear the draft of a different Chat selection');
    }
    if (view.composer === saved.chat.ui.composer) return false;
    if (view.composer !== saved.draft && view.composer !== `${saved.draft}\n${saved.prompt}`) {
      throw new Error('Will not clear draft text outside this application authoring scenario');
    }
    return true;
  }

  async observeAuthoring(phase: 'staged' | 'restored', chat: AuthoringChat): Promise<void> {
    const saved = this.authoring;
    if (!saved) throw new Error('The original application authoring draft is unavailable');
    const composer = phase === 'staged' ? `${saved.draft}\n${saved.prompt}` : saved.chat.ui.composer;
    const applications = await this.authoringFacts();
    const agrees = isDeepStrictEqual(chat.ui, { ...saved.chat.ui, composer })
      && isDeepStrictEqual(chat.native, saved.chat.native) && isDeepStrictEqual(applications, saved.applications);
    const observed = chat.ui.composer;
    const owned = observed === '' || observed === saved.draft || observed === `${saved.draft}\n${saved.prompt}`;
    await this.retainAuthoringProof(phase, {
      chat: { ...chat, ui: { ...chat.ui, composer: owned ? observed : null } }, applications, composerLength: observed.length,
    }, agrees);
  }

  private async retainAuthoringProof(phase: 'prepared' | 'staged' | 'restored', value: unknown, agrees: boolean): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, `application-plugin-authoring-${phase}.json`), JSON.stringify({ value, agrees }, null, 2));
    if (phase === 'staged' && agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, 'application-plugin-authoring-draft.png'), timeout: 5_000 });
    if (!agrees) throw new Error(`Application authoring ${phase} did not preserve the expected draft and native facts`);
  }

  private async catalog(): Promise<Installed[]> {
    return (await this.catalogSnapshot()).plugins;
  }

  private applicationRecords(catalog: Catalog): Installed[] {
    return catalog.plugins.filter(({ manifest }) => !!manifest.main || !!manifest.backend || !!manifest.contributes.applications?.length);
  }

  async beginBrowse(originalQuery: string) {
    if (this.browse || this.source || this.pending) throw new Error('Read-only plugin browsing requires its own settled catalog baseline');
    const baseline = await this.catalogSnapshot();
    const plugins = this.applicationRecords(baseline);
    const target = plugins.find(plugin => plugin.manifest.description?.trim()
      && plugins.filter(other => other.manifest.name === plugin.manifest.name).length === 1);
    if (!target) throw new Error('A real installed application with a description and unique title is required; do not install a substitute');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    if (!['en', 'zh', 'ja', 'ru'].includes(language)) throw new Error('The actual application language is unavailable');
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/application-plugins/locales', language, 'applicationPlugins.json'), 'utf8')) as Record<string, unknown>;
    const queries = { id: `  ${target.manifest.id.toUpperCase()}  `, name: target.manifest.name.toUpperCase(), description: target.manifest.description!.trim(), absent: `e2e-no-matching-application-${randomUUID()}` };
    if (plugins.some(({ manifest }) => [manifest.id, manifest.name, manifest.description].some(value => value?.toLowerCase().includes(queries.absent)))) {
      throw new Error('The no-match query unexpectedly names an installed plugin');
    }
    this.browse = { baseline, target, labels, originalQuery, queries, observations: [] };
    await this.saveBrowse();
    return { id: target.manifest.id, name: target.manifest.name, queries, originalQuery };
  }

  async observeBrowse(phase: 'list' | 'id' | 'name' | 'description' | 'detail' | 'back' | 'absent' | 'cleared', ui: BrowseUi): Promise<void> {
    const journey = this.browse;
    if (!journey) throw new Error('The original installed application catalog is required');
    const catalog = await this.catalogSnapshot();
    const text = (key: string, values: Record<string, string> = {}) => {
      const template = journey.labels[key];
      if (typeof template !== 'string') throw new Error('Application plugin translations are unavailable');
      let result = template;
      for (const [name, value] of Object.entries(values)) result = result.replaceAll(`{{${name}}}`, value);
      return result;
    };
    const nested = (key: string, name: string) => (journey.labels[key] as Record<string, string>)[name];
    const expectedQuery = phase === 'list' || phase === 'cleared' ? '' : phase === 'back' ? journey.queries.description : phase === 'detail' ? null : journey.queries[phase];
    const records = phase === 'detail' ? [] : this.applicationRecords(journey.baseline).filter(({ manifest }) => !expectedQuery?.trim()
      || [manifest.id, manifest.name, manifest.description].some(value => value?.toLowerCase().includes(expectedQuery.trim().toLowerCase())));
    const { manifest } = journey.target;
    const contributes = manifest.contributes;
    const capabilities = [
      ...(contributes.readers ?? []).map(reader => nested('capability', 'reader').replace('{{name}}', reader.name).replace('{{formats}}', [...reader.extensions, ...(reader.mimeTypes ?? [])].join(', '))),
      ...(contributes.connectors ?? []).map(connector => nested('capability', 'connector').replace('{{name}}', connector.displayName) + (connector.description ? ` · ${connector.description}` : '')),
      ...(contributes.applications ?? []).map(application => nested('capability', 'application').replace('{{name}}', application.name).replace('{{placement}}', nested('placement', application.placement === 'both' ? 'both' : application.placement === 'chat-panel' ? 'chat' : 'page'))),
      ...(contributes.tools ?? []).map(tool => nested('capability', 'tool').replace('{{description}}', tool.description)),
      ...(manifest.main || manifest.backend ? [nested('capability', 'background')] : []),
    ];
    const listMatches = records.length === ui.items.length && records.every((record, index) => {
      const item = ui.items[index];
      const applications = record.manifest.contributes.applications ?? [];
      const description = record.manifest.description || [...(record.manifest.contributes.readers ?? []).map(reader => reader.name), ...(record.manifest.contributes.connectors ?? []).map(connector => connector.displayName), ...applications.map(application => application.name)].join(' · ');
      const placement = applications.length === 0 ? 'background' : applications.every(application => application.placement === 'chat-panel' || application.placement === 'both') ? 'chatPlacement' : 'pagePlacement';
      const links = record.enabled ? applications.map(application => applications.length === 1 ? text('open') : text('openNamed', { name: application.name })) : [];
      return item.id?.endsWith(`-plugin-${record.manifest.id}`) && item.name === record.manifest.name
        && isDeepStrictEqual(item.description, description ? [description] : []) && isDeepStrictEqual(item.links, links)
        && isDeepStrictEqual(item.metadata, [text(record.enabled ? 'enabled' : 'disabled'), `v${record.manifest.version}`, text(placement)]);
    });
    const expectedDetail = { name: manifest.name, id: manifest.id, version: `v${manifest.version}`, origin: text(journey.target.origin),
      description: manifest.description ? [manifest.description] : [], enabled: String(journey.target.enabled), capabilities };
    const matches = isDeepStrictEqual(catalog, journey.baseline) && ui.errors === 0 && ui.confirmations === 0 && ui.frames === 0
      && ui.heading === text(phase === 'detail' ? 'detailTitle' : 'title') && listMatches
      && (phase === 'detail' ? ui.query === null && ui.count === null && isDeepStrictEqual(ui.detail, expectedDetail)
        : ui.query === expectedQuery && ui.detail === null && Number(ui.count) === this.applicationRecords(journey.baseline).length
          && ui.noMatches === Number(records.length === 0) && ui.clear === Number(records.length === 0))
      && (phase !== 'back' || isDeepStrictEqual(ui.focusedNames, [manifest.name])) && (phase !== 'cleared' || ui.searchFocused === 1);
    journey.observations.push({ at: Date.now(), phase, ui, catalog, expectedQuery, expectedIds: records.map(record => record.manifest.id), expectedDetail: phase === 'detail' ? expectedDetail : null, matches });
    await this.saveBrowse();
    if (phase === 'detail' || phase === 'absent' || phase === 'cleared' || !matches) {
      await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `application-plugin-browse-${phase}.png`), timeout: 5_000 });
    }
    if (!matches) throw new Error('Application browsing did not match the exact installed catalog, search, details or focus contract');
  }

  async finishBrowse(): Promise<void> {
    if (!this.browse) return;
    this.browse.finalCatalog = await this.catalogSnapshot();
    this.browse.restored = isDeepStrictEqual(this.browse.finalCatalog, this.browse.baseline);
    await this.saveBrowse();
    if (!this.browse.restored) throw new Error('Read-only application browsing changed the original complete catalog or revision');
  }

  private async saveBrowse(): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'application-plugin-browse.json'), JSON.stringify({ ...this.browse, catalogMutationsSubmitted: 0, modelMessagesSubmitted: 0 }, null, 2));
  }

  async prepare(kind: 'page' | 'both' | 'reader' = 'page', parent = this.electron.profileRoot): Promise<{ id: string; name: string; digest: string }> {
    if (this.source) throw new Error('The previous application plugin fixture is still retained');
    this.packageKind = kind;
    this.id = `e2e-${kind === 'reader' ? 'reader' : 'application'}-${randomUUID()}`;
    this.name = `E2E ${kind === 'reader' ? 'Reader' : 'Application'} ${this.id.slice(-8)}`;
    this.baseline = await this.catalog();
    if (this.baseline.some(plugin => plugin.manifest.id === this.id)) throw new Error('The owned application plugin ID is already installed');
    this.operations = [];
    this.source = await mkdtemp(join(parent, 'application-plugin-source-'));
    await this.pack('1.0.0');
    return { id: this.id, name: this.name, digest: this.package!.digest };
  }

  private async pack(version: '1.0.0' | '1.1.0'): Promise<void> {
    if (!this.source) throw new Error('An owned source directory is required');
    const kind = this.packageKind;
    const manifest = {
      schemaVersion: 1, apiVersion: 1, id: this.id, name: this.name, version,
      description: kind === 'reader' ? 'Owned E2E text reader; no backend, network or model calls.' : 'Owned E2E application; local page only, no backend, network or model calls.',
      contributes: kind === 'reader'
        ? { readers: [{ id: 'text-reader', name: this.name, entry: 'index.html', extensions: ['.txt'], contentType: 'text', source: 'text' }] }
        : { applications: [{ id: 'counter', name: this.name, entry: 'index.html', placement: kind, scope: 'workspace' }] },
    };
    const input = join(this.source, version);
    const output = join(this.source, `${version}.zip`);
    const html = kind === 'reader'
      ? `<!doctype html><html lang="en"><meta charset="utf-8"><body><h1>${this.name}</h1><p id="metadata"></p><pre id="source"></pre><script>window.matchaReader.onInput(({fileName,extension,mimeType,source,text})=>{document.getElementById('metadata').textContent=JSON.stringify({fileName,extension,mimeType,source});document.getElementById('source').textContent=text;window.matchaReader.ready();});</script></body></html>`
      : `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${this.name}</title></head><body><h1>${this.name}</h1><p>Version ${version}</p><button type="button" id="counter">Count 0</button><script>let count=0;document.getElementById('counter').addEventListener('click',event=>{event.currentTarget.textContent='Count '+(++count)});</script></body></html>`;
    await mkdir(input);
    await writeFile(join(input, 'manifest.json'), JSON.stringify(manifest));
    await writeFile(join(input, 'index.html'), html);
    const receipt = await new Promise<string>((accept, reject) => {
      execFile(process.execPath, [join(repositoryRoot, 'scripts/pack-app-plugin.mjs'), input, output],
        { cwd: repositoryRoot, timeout: 30_000, maxBuffer: 1024 * 1024 }, (error, stdout) => {
          if (error) reject(new Error('The canonical application plugin pack command failed', { cause: error }));
          else accept(stdout);
        });
    });
    const packed = JSON.parse(receipt) as { id: string; version: string; digest: string };
    const digest = createHash('sha256').update(await readFile(output)).digest('hex');
    if (packed.id !== this.id || packed.version !== version || packed.digest !== digest) throw new Error('The owned ZIP does not match its canonical pack receipt');
    this.package = { version, manifest, digest };
  }

  async prepareUpdate(): Promise<void> {
    if (this.pending || !this.installed || this.package?.version !== '1.0.0') throw new Error('A settled owned initial version is required before building its update');
    await this.owned();
    await this.pack('1.1.0');
  }

  async rememberCatalog(): Promise<void> {
    if (!this.source || this.pending) throw new Error('Catalog observation requires a prepared settled owned package');
    if (this.installed) await this.owned();
    this.unchangedCatalog = await this.catalogSnapshot();
  }

  async confirmCatalogUnchanged(): Promise<boolean> {
    if (!this.unchangedCatalog || this.pending) throw new Error('An exact settled catalog baseline is required');
    const catalog = await this.catalogSnapshot();
    if (!isDeepStrictEqual(catalog, this.unchangedCatalog)) throw new Error('Plugin cancellation or inspection changed the complete catalog or revision');
    this.unchangedObservations.push({ revision: catalog.revision, pluginCount: catalog.plugins.length });
    await writeFile(join(this.electron.outputDirectory, `${this.id}-unchanged.json`), JSON.stringify({
      id: this.id, completeCatalogAndRevisionUnchanged: true, observations: this.unchangedObservations, modelMessagesSubmitted: 0,
    }, null, 2));
    return true;
  }

  async attachInvalid(): Promise<void> {
    if (!this.source || !this.package || this.pending || this.installed) throw new Error('Invalid package selection requires a settled uninstalled owned fixture');
    await this.electron.page.locator('main input[type="file"][accept*=".zip"]').setInputFiles({
      name: 'e2e-invalid-plugin.zip', mimeType: 'application/zip', buffer: Buffer.alloc(32),
    });
  }

  async attach(openChooser?: () => Promise<void>): Promise<void> {
    if (!this.source || !this.package || this.pending || this.installed?.digest === this.package.digest) throw new Error('A settled owned package is required for import or update');
    if (this.installed) await this.owned();
    const file = join(this.source, `${this.package.version}.zip`);
    if (createHash('sha256').update(await readFile(file)).digest('hex') !== this.package.digest) throw new Error('The selected owned ZIP changed');
    const page = this.electron.page;
    if (openChooser) {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10_000 }), openChooser()]);
      await chooser.setFiles(file);
    } else {
      await page.locator('main input[type="file"][accept*=".zip"]').setInputFiles(file);
    }
  }

  private async current(): Promise<Installed | undefined> {
    const plugins = await this.catalog();
    if (!isDeepStrictEqual(plugins.filter(plugin => plugin.manifest.id !== this.id), this.baseline)) {
      throw new Error('An unrelated application plugin changed; do not mutate or restore it');
    }
    return plugins.find(plugin => plugin.manifest.id === this.id);
  }

  private async owned(): Promise<Installed> {
    const record = await this.current();
    if (!record || !this.installed || !isDeepStrictEqual(record, this.installed)) {
      throw new Error('The installed application plugin does not match this case’s exact confirmed owned record');
    }
    return record;
  }

  async arm(operation: Mutation): Promise<void> {
    if (this.pending || !this.source || !this.package || (operation === 'import' ? !!this.installed : !this.installed)) {
      throw new Error('An application plugin mutation is unresolved; do not submit or retry another mutation');
    }
    if (operation === 'import') {
      if (!isDeepStrictEqual(await this.catalog(), this.baseline)) throw new Error('The application catalog changed before import');
    } else await this.owned();
    if (operation === 'update' && this.package.version !== '1.1.0' || operation === 'rollback' && !this.installed?.previous) {
      throw new Error('The owned update or retained previous version is unavailable');
    }
    this.pending = operation;
  }

  async confirm(): Promise<{ installed: boolean; enabled: boolean }> {
    if (!this.pending) throw new Error('A single UI application plugin submission is required');
    const record = await this.current();
    if (this.pending === 'uninstall') {
      if (record) throw new Error('The owned uninstall did not restore the complete original plugin list');
      this.operations.push({ operation: this.pending, plugin: null });
      await writeFile(join(this.electron.outputDirectory, `${this.id}-cleanup.json`), JSON.stringify({
        id: this.id, digest: this.installed!.digest, originalPluginCount: this.baseline.length, originalPluginsRestored: true, operations: this.operations,
      }, null, 2));
      this.installed = undefined;
      this.pending = undefined;
      return { installed: false, enabled: false };
    }
    let expected: unknown;
    if (this.pending === 'import' || this.pending === 'update') {
      const previous = this.installed && { manifest: this.installed.manifest, digest: this.installed.digest, origin: this.installed.origin, installedAt: this.installed.installedAt };
      if (!record || !Number.isFinite(Date.parse(record.installedAt))) throw new Error('The installed application plugin timestamp is invalid');
      expected = { manifest: this.package!.manifest, digest: this.package!.digest, enabled: this.installed?.enabled ?? true,
        origin: 'manual', installedAt: record.installedAt, ...(previous ? { previous } : {}) };
    } else if (this.pending === 'rollback') {
      expected = { ...this.installed!.previous, enabled: this.installed!.enabled };
    } else {
      expected = { ...this.installed, enabled: this.pending === 'enable' };
    }
    if (!record || !isDeepStrictEqual(record, expected)) throw new Error('The public application plugin record does not match the exact UI operation');
    this.operations.push({ operation: this.pending, plugin: record });
    this.installed = record;
    this.pending = undefined;
    return { installed: true, enabled: record.enabled };
  }

  async observeWorkspaceReader(phase: 'builtin' | 'installed-live' | 'installed' | 'removed-live' | 'removed', panelSelector: string, fileName: string, text: string): Promise<void> {
    const page = this.electron.page;
    const panel = page.locator(panelSelector);
    const outer = panel.locator(`iframe[title=${JSON.stringify(this.name)}]`);
    if (phase === 'installed-live' || phase === 'installed') {
      const record = await this.owned();
      if (!record.enabled || this.packageKind !== 'reader' || !this.source) throw new Error('A confirmed enabled reader package is required');
      let packageProof: unknown;
      let packageMatches = true;
      if (phase === 'installed') {
        const entry = 'index.html';
        const native = await this.electron.fetchHostApi({ path: '/api/app-plugins/bundle', method: 'POST', body: { id: this.id, digest: record.digest, entry } });
        const original = await readFile(join(this.source, record.manifest.version, entry), 'utf8');
        const archive = await readFile(join(this.source, `${record.manifest.version}.zip`));
        const archiveSha256 = createHash('sha256').update(archive).digest('hex');
        await writeFile(join(this.electron.outputDirectory, 'workspace-reader-package.zip'), archive, { flag: 'wx' });
        packageProof = { record, native, archiveSha256 };
        packageMatches = native.ok && native.data.status === 200 && native.data.ok && isDeepStrictEqual(native.data.json, { html: original })
          && archiveSha256 === record.digest;
      }
      const inner = outer.contentFrame().locator('iframe[sandbox]');
      const document = inner.contentFrame();
      await outer.waitFor({ state: 'visible', timeout: 15_000 });
      const heading = await document.getByRole('heading', { name: this.name, level: 1, exact: true }).textContent({ timeout: 10_000 });
      const meta = await document.locator('#metadata').textContent({ timeout: 10_000 });
      const rendered = await document.locator('#source').textContent({ timeout: 10_000 });
      const view = { heading, meta, rendered, outerSandbox: await outer.getAttribute('sandbox'), innerSandbox: await inner.getAttribute('sandbox') };
      await writeFile(join(this.electron.outputDirectory, `workspace-reader-${phase}.json`), JSON.stringify({ view, packageProof }, null, 2), { flag: 'wx' });
      if (!packageMatches || rendered !== text || meta !== JSON.stringify({ fileName, extension: '.txt', mimeType: 'text/plain', source: 'text' })
        || view.outerSandbox !== 'allow-scripts' || view.innerSandbox !== 'allow-scripts') {
        throw new Error('The reader did not render the exact native text through the confirmed installed bundle');
      }
    } else {
      const original = panel.locator('[data-stable-scroll] pre');
      await original.waitFor({ state: 'visible', timeout: 15_000 });
      const rendered = await original.textContent();
      const frames = await panel.locator('iframe').count();
      const view = { rendered, frames };
      await writeFile(join(this.electron.outputDirectory, `workspace-reader-${phase}.json`), JSON.stringify({ view }, null, 2), { flag: 'wx' });
      if (rendered !== text || frames !== 0) throw new Error('The built-in reader must display the exact text without a plugin frame');
    }
    await page.screenshot({ path: join(this.electron.outputDirectory, `workspace-reader-${phase}.png`), timeout: 5_000 });
  }

  async verifySurface(): Promise<{ version: string; clicks: number }> {
    if (this.pending) throw new Error('Open only the confirmed enabled owned application');
    const record = await this.owned();
    if (!record.enabled) throw new Error('Open only the confirmed enabled owned application');
    const frame = this.electron.page.frameLocator(`main iframe[title=${JSON.stringify(this.name)}]`);
    await frame.getByRole('heading', { name: this.name, level: 1, exact: true }).waitFor();
    await frame.getByText(`Version ${record.manifest.version}`, { exact: true }).waitFor();
    await frame.getByRole('button', { name: 'Count 0', exact: true }).click();
    await frame.getByRole('button', { name: 'Count 1', exact: true }).waitFor();
    return { version: record.manifest.version, clicks: 1 };
  }

  async rememberWorkspace(): Promise<{ open: boolean }> {
    if (this.workspaceBaseline) throw new Error('Workspace baseline must be captured only once');
    const baseline = await this.electron.page.getByTestId('chat-workspace-host').evaluate(host => {
      const header = host.querySelector<HTMLElement>('[data-workspace-pane="side"]');
      if (!header || host.querySelector('[role="tab"][data-page-id]') || host.querySelector('[data-panel-fullscreen="true"]')) {
        throw new Error('Workspace tab journey requires an empty ordinary workspace; existing pages will not be replaced');
      }
      return { open: header.getBoundingClientRect().width > 0 && getComputedStyle(header).display !== 'none' };
    });
    this.workspaceBaseline = baseline;
    return baseline;
  }

  async useWorkspaceSurface(): Promise<void> {
    if (!this.workspaceBaseline || this.packageKind !== 'both' || this.workspaceFrame) throw new Error('One confirmed workspace-scoped application is required');
    await this.verifySurface();
    const frame = await this.electron.page.getByTestId('chat-workspace-host').locator(`iframe[title=${JSON.stringify(this.name)}]`).elementHandle();
    if (!frame) throw new Error('The owned application frame is unavailable');
    this.workspaceFrame = {
      matches: () => frame.evaluate((node, name) => node.isConnected && node === document.querySelector(`[data-testid="chat-workspace-host"] iframe[title=${JSON.stringify(name)}]`), this.name),
      dispose: () => frame.dispose(),
    };
  }

  async observeWorkspace(pane: 'main' | 'side' | 'hidden'): Promise<boolean> {
    if (!this.workspaceFrame) throw new Error('The original owned workspace frame is unavailable');
    const frame = this.electron.page.frameLocator(`[data-testid="chat-workspace-host"] iframe[title=${JSON.stringify(this.name)}]`);
    const count = await frame.getByRole('button', { name: 'Count 1', exact: true, includeHidden: true }).textContent();
    const sameFrame = await this.workspaceFrame.matches();
    await this.confirmCatalogUnchanged();
    this.workspaceObservations.push({ pane, count: count ?? '', sameFrame });
    await writeFile(join(this.electron.outputDirectory, `${this.id}-workspace.json`), JSON.stringify({
      id: this.id, baseline: this.workspaceBaseline, observations: this.workspaceObservations, modelMessagesSubmitted: 0,
    }, null, 2));
    if (count !== 'Count 1' || !sameFrame) throw new Error('Workspace movement or visibility change reset the owned application state or replaced its frame');
    return true;
  }

  async confirmWorkspaceRestored(): Promise<boolean> {
    if (!this.workspaceBaseline) return true;
    const state = await this.electron.page.getByTestId('chat-workspace-host').evaluate(host => {
      const header = host.querySelector<HTMLElement>('[data-workspace-pane="side"]');
      return { open: !!header && header.getBoundingClientRect().width > 0 && getComputedStyle(header).display !== 'none',
        pages: host.querySelectorAll('[role="tab"][data-page-id]').length, fullscreen: !!host.querySelector('[data-panel-fullscreen="true"]') };
    });
    const restored = state.open === this.workspaceBaseline.open && state.pages === 0 && !state.fullscreen;
    await writeFile(join(this.electron.outputDirectory, `${this.id}-workspace.json`), JSON.stringify({
      id: this.id, baseline: this.workspaceBaseline, observations: this.workspaceObservations, restored, modelMessagesSubmitted: 0,
    }, null, 2));
    if (!restored) throw new Error('The original empty workspace and visibility were not restored');
    return true;
  }

  async releaseWorkspaceObservation(): Promise<void> {
    await this.workspaceFrame?.dispose();
    this.workspaceFrame = undefined;
  }

  async needsCleanup(): Promise<boolean> {
    if (this.pending) throw new Error('Application plugin UI mutation has no confirmed result; retain the fixture without blind reversal or retry');
    if (this.installed) await this.owned();
    return !!this.installed;
  }

  async release(): Promise<void> {
    if (!this.source) return;
    if (this.pending || this.installed) throw new Error('Retain the owned application fixture until its UI uninstall is confirmed');
    if (!isDeepStrictEqual(await this.catalog(), this.baseline)) throw new Error('The application plugin catalog was not restored');
    const entries = await readdir(this.source);
    if ((await lstat(this.source)).isSymbolicLink() || entries.some(name => !['1.0.0', '1.0.0.zip', '1.1.0', '1.1.0.zip'].includes(name))) {
      throw new Error('Refusing to remove an unexpected application plugin fixture');
    }
    await rm(this.source, { recursive: true });
    this.source = undefined;
    this.package = undefined;
  }
}

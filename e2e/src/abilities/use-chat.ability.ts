import { Ability } from '@serenity-js/core';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import type { UseElectron } from './use-electron.ability.js';

const TINY_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==';
type DraftThinkingProfile = { runtime: 'openclaw' | 'matcha-agent'; outcome: 'available'; level: string | null; effectiveLevel: string | null; options: string[] };
type HistoryEvidence = 'message-reuse' | 'session-search-open' | 'session-group-disclosure';
type MessageReuseTarget = {
  title: string; text: string; itemId: string; marker: string; endpointSessionId: string;
  identity: { endpoint: { kind: 'native-runtime'; runtimeAdapterId: 'matcha-agent'; runtimeInstanceId: 'local' }; agentId: string; sessionKey: string };
};
type SlashSkill = { skillKey: string; name?: string; slug?: string; description?: string; disabled: boolean; eligible: boolean };
type SessionSearchView = {
  headers: { title: string; expanded: string | null; active: boolean }[];
  selected: string[]; composer: string; mode: string; searchOpen: boolean;
};

export class UseChat extends Ability {
  private workspaceAgent?: { name: string; previousIds: string[]; submitted: boolean; createdId?: string; deletionSubmitted?: boolean };
  private pngSessionBaseline?: string[];
  private pngSession?: string;
  private modelMenu?: { routing: unknown; catalogs: unknown[]; headerTitle: string; headers: { title: string; expanded: string | null }[] };
  private sessionSearch?: { facts: unknown[]; view: SessionSearchView; originalRows: { agent: string; title: string }[]; selected: string[]; rows: { agent: string; title: string }[]; batchCancel?: { count: number; before: unknown } };
  private readonly sessionSearchObservations: { query: string; matchingRows: number; exactMatch: boolean }[] = [];
  private attachmentRemoval?: {
    view: SessionSearchView; messages: number; catalogs: unknown[];
    files: { name: string; bytes: number; sha256: string }[]; ownedFile?: string; observations: Record<string, unknown>[];
  };

  private readonly textAttachmentEvidenceId = randomUUID();
  private textAttachment?: { name: string; content: string; draft: string; routing: unknown };

  private quickPhrases?: {
    first: string; second: string; view: SessionSearchView; messages: number; catalogs: unknown[];
    originallyStored: boolean; ids: Map<string, string>; observations: Record<string, unknown>[];
  };

  private permissionMenu?: { view: SessionSearchView; catalogs: unknown[]; security: unknown; messages: number; observations: Record<string, unknown>[] };
  private peerDrafts?: { view: SessionSearchView; facts: { routing: unknown; catalogs: unknown[] }; observations: Record<string, unknown>[] };
  private goalDraft?: { view: SessionSearchView; facts: { routing: unknown; catalogs: unknown[] }; observations: Record<string, unknown>[] };
  private thinkingDrafts?: {
    view: SessionSearchView; facts: { routing: unknown; catalogs: unknown[] }; modelSelectionId: string;
    profiles: Record<'openclaw' | 'matcha-agent', DraftThinkingProfile>; observations: Record<string, unknown>[];
  };
  private messageReuse?: {
    evidence: HistoryEvidence; view: SessionSearchView; facts: { routing: unknown; catalogs: unknown[] }; target?: MessageReuseTarget;
    history?: unknown; observations: Record<string, unknown>[];
  };

  private originalAgentDraft?: { view: SessionSearchView; facts: { routing: unknown; catalogs: unknown[] } };
  private slashSkills?: {
    view: SessionSearchView; facts: { routing: unknown; catalogs: unknown[] }; skills: SlashSkill[];
    target: { id: string; name: string; text: string; noMatch: string }; observations: Record<string, unknown>[];
  };

  private async nativeSessionCatalogs(): Promise<unknown[]> {
    const catalogs = [];
    for (const runtimeAdapterId of ['openclaw', 'matcha-agent']) {
      const endpoint = { kind: 'native-runtime', runtimeAdapterId, runtimeInstanceId: 'local' };
      const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
        id: 'session.management', operationId: 'sessions.list', scope: { kind: 'runtime-instance', endpoint },
        target: { kind: 'runtime-endpoint' }, input: { endpoint },
      } });
      if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !reply.data.json
        || !Array.isArray((reply.data.json as { sessions?: unknown }).sessions)) throw new Error('Both public native session catalogs are required');
      catalogs.push(reply.data.json);
    }
    return catalogs;
  }

  private async modelMenuFacts(): Promise<{ routing: unknown; catalogs: unknown[] }> {
    const read = async (path: string): Promise<unknown> => {
      const reply = await this.electron.fetchHostApi({ path, method: 'GET' });
      if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('Public model-menu verification is unavailable');
      return reply.data.json;
    };
    const routing = await read('/api/provider-routing');
    const chat = (routing as { routing?: { routes?: { capability: string; primary: { modelId: string }; fallbacks: unknown[] }[] } } | null)
      ?.routing?.routes?.find(route => route.capability === 'chat');
    if (chat?.primary.modelId !== 'personal/gpt-6-luna' || chat.fallbacks.length !== 0) throw new Error('Precondition: the dedicated Chat default must use only the authorized gpt-6-luna model');
    return { routing, catalogs: await this.nativeSessionCatalogs() };
  }

  async applicationDraftView() {
    const page = this.electron.page;
    const { composer, ...selection } = await this.sessionSearchView();
    const messages = await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count();
    const model = await page.getByTestId('chat-model-picker').getAttribute('title', { timeout: 5_000 });
    return { composer, selection, messages, model, route: new URL(page.url()).hash || '#/' };
  }

  async applicationDraftFacts() {
    return { ui: await this.applicationDraftView(), native: await this.modelMenuFacts() };
  }

  async restoreApplicationEmptyDraft(saved: Omit<SessionSearchView, 'composer'>): Promise<void> {
    const { composer, ...selection } = await this.sessionSearchView();
    if (composer !== '' || selection.selected.length !== 0 || selection.searchOpen || selection.mode !== saved.mode) {
      throw new Error('The original Agent draft can only be restored from an empty, unfiltered Agent view');
    }
    if (!isDeepStrictEqual(selection, saved)) {
      await this.restoreEmptyAgentDraft({ headerTitle: saved.headers.find(header => header.active)!.title, headers: saved.headers });
    }
  }

  async rememberModelMenu(): Promise<void> {
    if (this.modelMenu) throw new Error('Model-menu baseline must be captured only once');
    const page = this.electron.page;
    const pane = page.getByTestId('agent-sessions-pane');
    const headers = await pane.locator('section > div:first-child > button[aria-controls]')
      .evaluateAll(elements => elements.map(element => ({ title: element.getAttribute('title') ?? '', expanded: element.getAttribute('aria-expanded'), active: element.parentElement?.classList.contains('bg-secondary/50') })));
    const active = headers.filter(header => header.active);
    if (await page.getByTestId('chat-composer-input').inputValue() !== '' || active.length !== 1 || !active[0].title
      || await pane.locator('button[aria-current="true"]').count() !== 0) throw new Error('The model-menu journey requires a restorable empty Agent draft');
    this.modelMenu = { ...await this.modelMenuFacts(), headerTitle: active[0].title, headers: headers.map(({ title, expanded }) => ({ title, expanded })) };
  }

  async confirmModelMenuUnchanged(): Promise<boolean> {
    if (!this.modelMenu) throw new Error('Model-menu baseline is unavailable');
    const after = await this.modelMenuFacts();
    const unchanged = isDeepStrictEqual(after, { routing: this.modelMenu.routing, catalogs: this.modelMenu.catalogs });
    await writeFile(join(this.electron.outputDirectory, 'chat-model-menu.json'), JSON.stringify({ unchanged, before: this.modelMenu, after, modelMessagesSubmitted: 0 }, null, 2));
    if (!unchanged) throw new Error('Browsing the model menu altered native sessions or default routing');
    return true;
  }

  async restoreModelMenu(): Promise<void> {
    if (!this.modelMenu) return;
    const page = this.electron.page;
    const dialog = page.getByRole('dialog', { name: /^(切换当前 Agent 模型|Switch model for this chat)$/ });
    if (await dialog.count() > 0) await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await this.restoreEmptyAgentDraft(this.modelMenu);
  }

  private async restoreEmptyAgentDraft(baseline: { headerTitle: string; headers: { title: string; expanded: string | null }[] }): Promise<void> {
    const page = this.electron.page;
    const header = page.getByTestId('agent-sessions-pane').locator(`button[aria-controls][title=${JSON.stringify(baseline.headerTitle)}]`);
    await header.hover();
    await header.locator('xpath=ancestor::section[1]').getByRole('button', { name: /^(与 .+ 新建会话|New session with .+)$/ }).click();
    await page.getByTestId('chat-composer-input').waitFor();
    for (const saved of baseline.headers) {
      const entry = page.getByTestId('agent-sessions-pane').locator(`button[aria-controls][title=${JSON.stringify(saved.title)}]`);
      if (await entry.getAttribute('aria-expanded') !== saved.expanded) await entry.click();
    }
    await page.waitForFunction(saved => {
      const headers = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="agent-sessions-pane"] button[aria-controls]'));
      const header = headers.find(element => element.title === saved.headerTitle);
      return header?.parentElement?.classList.contains('bg-secondary/50')
        && saved.headers.every(entry => headers.find(element => element.title === entry.title)?.getAttribute('aria-expanded') === entry.expanded)
        && (document.querySelector('[data-testid="chat-composer-input"]') as HTMLTextAreaElement)?.value === '';
    }, baseline, { timeout: 15_000 });
  }

  private async sessionSearchView(): Promise<SessionSearchView> {
    return this.electron.page.evaluate(() => {
      const pane = document.querySelector('[data-testid="agent-sessions-pane"]');
      const composer = document.querySelector<HTMLTextAreaElement>('[data-testid="chat-composer-input"]');
      if (!pane || !composer) throw new Error('The session sidebar and original Chat composer are required');
      return {
        headers: Array.from(pane.querySelectorAll<HTMLElement>('section > div:first-child > button[aria-controls]')).map(header => ({
          title: header.title, expanded: header.getAttribute('aria-expanded'), active: header.parentElement?.classList.contains('bg-secondary/50') ?? false,
        })),
        selected: Array.from(pane.querySelectorAll<HTMLElement>('button[aria-current="true"]')).map(row => row.title),
        composer: composer.value, mode: pane.querySelector('[role="tab"][data-state="active"]')?.textContent ?? '',
        searchOpen: pane.querySelector('input[type="search"]') !== null,
      };
    });
  }

  private async sessionSearchRows(): Promise<{ agent: string; title: string }[]> {
    return this.electron.page.getByTestId('agent-sessions-pane').locator('section > div:first-child > button[aria-controls]')
      .evaluateAll(headers => headers.flatMap(header => {
        const list = document.getElementById(header.getAttribute('aria-controls') ?? '');
        return Array.from(list?.querySelectorAll<HTMLElement>('button[title]') ?? []).map(row => ({ agent: header.getAttribute('title') ?? '', title: row.title }));
      }).sort((left, right) => left.agent.localeCompare(right.agent) || left.title.localeCompare(right.title)));
  }

  async rememberSessionSearch(): Promise<void> {
    if (this.sessionSearch) throw new Error('Session search baseline must be captured once');
    const view = await this.sessionSearchView();
    if (view.searchOpen || !view.headers.length) throw new Error('Session search requires the original unfiltered Agent sidebar');
    this.sessionSearch = { facts: await this.nativeSessionCatalogs(), view, originalRows: await this.sessionSearchRows(), selected: [], rows: [] };
  }

  async expandSessionSearchGroups(): Promise<void> {
    if (!this.sessionSearch) throw new Error('Session search baseline is unavailable');
    const headers = this.electron.page.getByTestId('agent-sessions-pane').locator('section > div:first-child > button[aria-controls]');
    for (const header of await headers.all()) {
      if (await header.getAttribute('aria-expanded') !== 'true') await header.click();
    }
  }

  async prepareSessionSearch(): Promise<{ query: string; noMatch: string; total: number; matches: number }> {
    const saved = this.sessionSearch;
    if (!saved) throw new Error('Session search baseline is unavailable');
    await this.expandSessionSearchGroups();
    const rows = await this.sessionSearchRows();
    const target = rows.find(row => /[a-z]/i.test(row.title));
    if (!target) throw new Error('Existing native sessions must supply an ASCII title for the case-insensitive search journey');
    saved.rows = rows;
    saved.selected = (await this.sessionSearchView()).selected;
    return { query: `  ${target.title.toLocaleUpperCase()}  `, noMatch: `e2e-no-session-${randomUUID()}`,
      total: rows.length, matches: rows.filter(row => row.title.toLocaleLowerCase().includes(target.title.toLocaleLowerCase())).length };
  }

  async prepareSessionCancellation(): Promise<{ title: string; draft: string }> {
    if (!this.sessionSearch?.rows.length) throw new Error('The original expanded session list is required');
    const rows = await this.electron.page.getByTestId('agent-sessions-pane').locator('section > div[id] button[title]')
      .evaluateAll(elements => elements.map(row => ({ title: row.getAttribute('title') ?? '',
        editable: !!row.parentElement?.querySelector('button[aria-haspopup="menu"]') })));
    const target = rows.find(row => row.editable && row.title && rows.filter(other => other.title === row.title).length === 1);
    if (!target) throw new Error('Cancellation requires one existing editable session with an unambiguous title');
    return { title: target.title, draft: `E2E cancelled rename ${randomUUID()}` };
  }

  async rememberSessionBatchCancellation(): Promise<number> {
    const saved = this.sessionSearch;
    if (!saved) throw new Error('The unfiltered Agent sidebar baseline is required');
    const before = await this.modelMenuFacts();
    const catalog = before.catalogs[1] as { sessions: { kind: string; ownership: { kind: string } | null; preferred: boolean; sessionIdentity: MessageReuseTarget['identity'] }[] };
    const eligible = catalog.sessions.filter(({ sessionIdentity, kind, ownership, preferred }) =>
      sessionIdentity.endpoint.runtimeAdapterId === 'matcha-agent' && sessionIdentity.endpoint.runtimeInstanceId === 'local'
      && sessionIdentity.agentId === 'matcha' && ownership?.kind === 'ordinary' && !['main', 'automation'].includes(kind) && !preferred);
    if (eligible.length < 2 || !isDeepStrictEqual(before.catalogs, saved.facts)) {
      throw new Error('Batch cancellation requires at least two existing eligible Matcha sessions and an unchanged native list');
    }
    saved.batchCancel = { count: eligible.length, before };
    return eligible.length;
  }

  async confirmSessionBatchCancellation(): Promise<void> {
    const saved = this.sessionSearch;
    if (!saved?.batchCancel) return;
    const after = await this.modelMenuFacts();
    const view = await this.sessionSearchView();
    const unchanged = isDeepStrictEqual(view, saved.view) && isDeepStrictEqual(after, saved.batchCancel.before);
    await writeFile(join(this.electron.outputDirectory, 'session-batch-cancel.json'), JSON.stringify({
      ...saved.batchCancel, after, originalView: saved.view, currentView: view, unchanged,
    }, null, 2));
    if (!unchanged) throw new Error('Cancelling the multiple-session confirmation changed the original Chat or native facts');
  }

  async observeSessionSearch(query: string): Promise<void> {
    if (!this.sessionSearch?.rows.length) throw new Error('The complete expanded UI session baseline is unavailable');
    const expected = this.sessionSearch.rows.filter(row => row.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
    const rows = await this.sessionSearchRows();
    const view = await this.sessionSearchView();
    const exactMatch = isDeepStrictEqual(rows, expected) && view.composer === this.sessionSearch.view.composer
      && isDeepStrictEqual(view.selected, this.sessionSearch.selected.filter(title => expected.some(row => row.title === title)))
      && isDeepStrictEqual(await this.nativeSessionCatalogs(), this.sessionSearch.facts);
    this.sessionSearchObservations.push({ query, matchingRows: rows.length, exactMatch });
    await writeFile(join(this.electron.outputDirectory, 'session-search.json'), JSON.stringify({
      observations: this.sessionSearchObservations, nativeCatalogsUnchanged: exactMatch, modelMessagesSubmitted: 0,
    }, null, 2));
    if (!exactMatch) throw new Error('Session search differs from the complete original UI title filter or changed native facts, selection or composer');
  }

  async restoreSessionSearch(): Promise<void> {
    if (!this.sessionSearch) return;
    const pane = this.electron.page.getByTestId('agent-sessions-pane');
    const search = pane.locator('input[type="search"]');
    if (await search.count() > 0) { await search.click(); await this.electron.page.keyboard.press('Escape'); }
    await search.waitFor({ state: 'detached' });
    for (const saved of this.sessionSearch.view.headers) {
      const header = pane.locator(`button[aria-controls][title=${JSON.stringify(saved.title)}]`);
      if (await header.getAttribute('aria-expanded') !== saved.expanded) await header.click();
    }
    const view = await this.sessionSearchView(), rows = await this.sessionSearchRows(), catalogs = await this.nativeSessionCatalogs();
    const restored = isDeepStrictEqual(view, this.sessionSearch.view) && isDeepStrictEqual(rows, this.sessionSearch.originalRows)
      && isDeepStrictEqual(catalogs, this.sessionSearch.facts);
    await writeFile(join(this.electron.outputDirectory, 'session-search.json'), JSON.stringify({
      before: { view: this.sessionSearch.view, rows: this.sessionSearch.originalRows, catalogs: this.sessionSearch.facts },
      after: { view, rows, catalogs }, observations: this.sessionSearchObservations,
      originalViewRestored: restored, nativeCatalogsUnchanged: restored, modelMessagesSubmitted: 0,
    }, null, 2));
    if (!restored) throw new Error('Session search did not restore the exact original disclosure, selection, composer and native catalogs');
  }

  private get attachmentStagingDirectory(): string {
    return join(this.electron.profileRoot, 'user-data', 'attachments');
  }

  private async stagedAttachmentNames(): Promise<string[]> {
    const directory = this.attachmentStagingDirectory;
    const info = await lstat(directory).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    });
    if (!info) return [];
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Attachment staging must be a real directory inside the dedicated Profile');
    return (await readdir(directory)).sort();
  }

  private async stagedAttachmentFiles(): Promise<{ name: string; bytes: number; sha256: string }[]> {
    const files = [];
    for (const name of await this.stagedAttachmentNames()) {
      const path = join(this.attachmentStagingDirectory, name);
      const metadata = await lstat(path);
      if (!metadata.isFile() || metadata.isSymbolicLink()) throw new Error('Attachment staging contains an unexpected non-file entry');
      const content = await readFile(path);
      files.push({ name, bytes: content.length, sha256: createHash('sha256').update(content).digest('hex') });
    }
    return files;
  }

  private async recordAttachmentRemoval(observation: Record<string, unknown>): Promise<void> {
    const saved = this.attachmentRemoval;
    if (!saved) throw new Error('The original attachment baseline is unavailable');
    saved.observations.push(observation);
    await writeFile(join(this.electron.outputDirectory, this.textAttachment ? `text-attachment-${this.textAttachmentEvidenceId}.json` : 'attachment-removal.json'), JSON.stringify({
      originalStagedFiles: saved.files, originalView: saved.view, originalMessages: saved.messages, originalCatalogs: saved.catalogs,
      ownedFile: saved.ownedFile, observations: saved.observations, modelMessagesSubmitted: 0,
      ...(this.textAttachment ? { fileName: this.textAttachment.name, originalRouting: this.textAttachment.routing } : {}),
    }, null, 2));
  }

  async rememberAttachmentRemoval(): Promise<void> {
    const page = this.electron.page;
    if (this.attachmentRemoval || await page.getByRole('dialog').count() !== 0
      || await page.getByTestId('chat-composer').locator('button[aria-label^="Remove "]').count() !== 0
      || await page.getByTestId('chat-composer-input').inputValue() !== '') throw new Error('Attachment removal requires an untouched empty composer without other attachments or dialogs');
    this.attachmentRemoval = {
      view: await this.sessionSearchView(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count(),
      catalogs: await this.nativeSessionCatalogs(), files: await this.stagedAttachmentFiles(), observations: [],
    };
    await this.recordAttachmentRemoval({ phase: 'baseline', attachmentsInComposer: 0 });
  }

  async prepareTextAttachment(): Promise<{ name: string; draft: string }> {
    if (this.textAttachment) throw new Error('The owned text attachment must be prepared once');
    const facts = await this.modelMenuFacts();
    const id = randomUUID();
    this.textAttachment = { name: `e2e-文本附件-${id}.txt`, content: `Owned UTF-8 attachment ${id}\n第二行：保留中文与 emoji 🍵\r\nLast line.\n`,
      draft: `E2E unsent text attachment ${id}\n只添加与移除附件，不发送。`, routing: facts.routing };
    await this.rememberAttachmentRemoval();
    return { name: this.textAttachment.name, draft: this.textAttachment.draft };
  }

  async dropTextAttachment(): Promise<void> {
    const file = this.textAttachment;
    if (!file || !this.attachmentRemoval || this.attachmentRemoval.ownedFile) throw new Error('An untouched owned text attachment is required');
    await this.electron.page.getByTestId('chat-composer-input').evaluate((textarea, file) => {
      const target = textarea.closest('[data-testid="chat-composer"]');
      if (!target) throw new Error('Chat composer drop target is missing');
      const transfer = new DataTransfer();
      transfer.items.add(new File([file.content], file.name, { type: 'text/plain' }));
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    }, { name: file.name, content: file.content });
  }

  async pasteTextAttachment(): Promise<void> {
    const file = this.textAttachment;
    if (!file || !this.attachmentRemoval || this.attachmentRemoval.ownedFile) throw new Error('An untouched owned text attachment is required');
    const clipboardText = `E2E mixed clipboard text must not replace the draft: ${file.name}`;
    const observation = await this.electron.page.getByTestId('chat-composer-input').evaluate((textarea, file) => {
      const transfer = new DataTransfer();
      transfer.setData('text/plain', file.clipboardText);
      transfer.items.add(new File([file.content], file.name, { type: 'text/plain' }));
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer });
      const accepted = textarea.dispatchEvent(event);
      return { defaultPrevented: event.defaultPrevented, accepted, text: transfer.getData('text/plain'),
        items: Array.from(transfer.items, item => ({ kind: item.kind, type: item.type })),
        files: Array.from(transfer.files, item => ({ name: item.name, type: item.type, size: item.size })) };
    }, { name: file.name, content: file.content, clipboardText });
    await this.recordAttachmentRemoval({ phase: 'text-paste-dispatched', ...observation });
    if (!observation.defaultPrevented || observation.accepted || observation.text !== clipboardText
      || !isDeepStrictEqual(observation.items, [{ kind: 'string', type: 'text/plain' }, { kind: 'file', type: 'text/plain' }])
      || !isDeepStrictEqual(observation.files, [{ name: file.name, type: 'text/plain', size: Buffer.byteLength(file.content, 'utf8') }])) {
      throw new Error('The real composer paste handler must prevent mixed file and text insertion while receiving the exact owned File');
    }
  }

  async observeTextAttachment(stage: 'staged' | 'removed'): Promise<void> {
    const file = this.textAttachment;
    const saved = this.attachmentRemoval;
    if (!file || !saved) throw new Error('The owned text attachment and original native baseline are required');
    let files: Awaited<ReturnType<UseChat['stagedAttachmentFiles']>>;
    if (stage === 'staged') {
      if (saved.ownedFile) throw new Error('The staged text attachment must be bound once');
      files = await this.stagedAttachmentFiles();
      const added = files.filter(file => !saved.files.some(original => original.name === file.name));
      const expected = Buffer.from(file.content, 'utf8');
      if (added.length !== 1 || !/^[0-9a-f-]{36}\.txt$/.test(added[0].name) || added[0].bytes !== expected.length
        || added[0].sha256 !== createHash('sha256').update(expected).digest('hex')
        || !isDeepStrictEqual(files.filter(file => file.name !== added[0].name), saved.files)) {
        throw new Error('Text attachment staging must preserve the exact UTF-8 bytes and every original file');
      }
      saved.ownedFile = added[0].name;
    } else {
      if (!saved.ownedFile) throw new Error('The exact staged text attachment is required before verifying removal');
      files = await this.waitForAttachmentRelease();
      if (!isDeepStrictEqual(files, saved.files)) throw new Error('Normal UI removal did not release only the owned staged text file');
    }
    const page = this.electron.page;
    const facts = await this.modelMenuFacts();
    const view = await this.sessionSearchView();
    const messages = await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count();
    const dialogs = await page.getByRole('dialog').count();
    const unchanged = isDeepStrictEqual({ ...view, composer: saved.view.composer }, saved.view)
      && view.composer === file.draft && isDeepStrictEqual(facts.catalogs, saved.catalogs) && isDeepStrictEqual(facts.routing, file.routing)
      && messages === saved.messages && dialogs === 0;
    await this.recordAttachmentRemoval({ phase: `text-${stage}`, exactUtf8Bytes: stage === 'staged', originalFilesUnchanged: true,
      stagedFiles: files, composer: view.composer, view, facts, messages, dialogs, composerAndNativeFactsUnchanged: unchanged });
    if (!unchanged) throw new Error('Text attachment staging or removal changed the exact unsent draft, selection, messages, catalogs or default routing');
  }

  async observeAttachmentScope(runtime: 'openclaw' | 'matcha-agent'): Promise<void> {
    const file = this.textAttachment;
    const saved = this.attachmentRemoval;
    if (!file || !saved?.ownedFile) throw new Error('The exact staged text attachment is required before switching its scope');
    const files = await this.waitForAttachmentRelease();
    const view = await this.sessionSearchView();
    const facts = await this.modelMenuFacts();
    const headerTitle = runtime === 'openclaw' ? 'OpenClaw / main' : 'Matcha Agent / Matcha';
    const expectedDraft = runtime === 'openclaw' ? '' : file.draft;
    const page = this.electron.page;
    const isolated = isDeepStrictEqual(files, saved.files) && view.composer === expectedDraft
      && view.selected.length === 0 && !view.searchOpen && view.headers.filter(header => header.active).length === 1
      && view.headers.some(header => header.title === headerTitle && header.active)
      && isDeepStrictEqual(facts.catalogs, saved.catalogs) && isDeepStrictEqual(facts.routing, file.routing)
      && await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() === 0
      && await page.getByTestId('chat-composer').locator('button[aria-label^="Remove "]').count() === 0
      && await page.getByRole('dialog').count() === 0;
    await this.recordAttachmentRemoval({ phase: `scope-${runtime}`, isolated, ownedStagedFileAbsent: !files.some(entry => entry.name === saved.ownedFile),
      originalFilesUnchanged: isDeepStrictEqual(files, saved.files), stagedFiles: files, exactDraftPreserved: view.composer === expectedDraft });
    if (!isolated) throw new Error('The retired attachment leaked into another peer, reappeared on return or changed original draft/native facts');
  }

  async observeStagedPng(): Promise<void> {
    const saved = this.attachmentRemoval;
    if (!saved || saved.ownedFile) throw new Error('The dropped PNG must be identified once against the original native staging baseline');
    const files = await this.stagedAttachmentFiles();
    const added = files.filter(file => !saved.files.some(original => original.name === file.name));
    const expected = Buffer.from(TINY_PNG_BASE64, 'base64');
    if (added.length !== 1 || !/^[0-9a-f-]{36}\.png$/.test(added[0].name) || added[0].bytes !== expected.length
      || added[0].sha256 !== createHash('sha256').update(expected).digest('hex')
      || !isDeepStrictEqual(files.filter(file => file.name !== added[0].name), saved.files)) {
      throw new Error('The real drop must create exactly one native staged PNG with the fixture bytes and preserve every original file');
    }
    saved.ownedFile = added[0].name;
    await this.recordAttachmentRemoval({ phase: 'staged', file: added[0], originalFilesUnchanged: true });
  }

  async observeAttachmentPreview(): Promise<void> {
    if (!this.attachmentRemoval?.ownedFile) throw new Error('The exact staged PNG is required before preview verification');
    await this.electron.page.waitForFunction(() => {
      const images = document.querySelectorAll<HTMLImageElement>('[role="dialog"] img[alt="e2e-attachment.png"]');
      return images.length === 1 && images[0].complete && images[0].naturalWidth === 1 && images[0].naturalHeight === 1;
    }, undefined, { timeout: 15_000 });
    const image = await this.electron.page.getByRole('dialog', { name: 'e2e-attachment.png', exact: true })
      .getByRole('img', { name: 'e2e-attachment.png', exact: true }).evaluate(async element => {
        const image = element as HTMLImageElement;
        await image.decode();
        return { width: image.naturalWidth, height: image.naturalHeight, complete: image.complete, source: image.currentSrc };
      });
    if (!image.source.startsWith('data:image/png;base64,')) throw new Error('The unsent attachment preview must use the actual Main-generated PNG preview');
    await this.recordAttachmentRemoval({ phase: 'preview-decoded', width: image.width, height: image.height, complete: image.complete,
      previewSha256: createHash('sha256').update(image.source).digest('hex') });
  }

  private async waitForAttachmentRelease(): Promise<{ name: string; bytes: number; sha256: string }[]> {
    const saved = this.attachmentRemoval;
    if (!saved) throw new Error('The original attachment baseline is unavailable');
    const ownedFile = saved.ownedFile;
    if (ownedFile) {
      const deadline = Date.now() + 5_000;
      while ((await this.stagedAttachmentNames()).includes(ownedFile)) {
        if (Date.now() >= deadline) throw new Error('The confirmed owned staged attachment was not released');
        await delay(50);
      }
    }
    return this.stagedAttachmentFiles();
  }

  async confirmAttachmentRemovalRestored(): Promise<void> {
    const saved = this.attachmentRemoval;
    if (!saved) return;
    const files = await this.waitForAttachmentRelease();
    const page = this.electron.page;
    const view = await this.sessionSearchView();
    const catalogs = await this.nativeSessionCatalogs();
    const messages = await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count();
    const dialogs = await page.getByRole('dialog').count();
    const attachments = await page.getByTestId('chat-composer').locator('button[aria-label^="Remove "]').count();
    const routing = this.textAttachment ? (await this.modelMenuFacts()).routing : undefined;
    const restored = isDeepStrictEqual(files, saved.files) && isDeepStrictEqual(view, saved.view)
      && isDeepStrictEqual(catalogs, saved.catalogs) && messages === saved.messages && dialogs === 0 && attachments === 0
      && (!this.textAttachment || isDeepStrictEqual(routing, this.textAttachment.routing));
    await this.recordAttachmentRemoval({ phase: 'restored', restored, stagedFiles: files, view, catalogs, messages, dialogs, attachments, routing,
      nativeCatalogsUnchanged: restored });
    if (!restored) throw new Error('Removing the unsent attachment must release its native staged file and restore the exact original files, composer, messages, selection and catalogs');
  }

  private async persistedQuickPhrases(): Promise<{ stored: boolean; phrases: { id: string; text: string }[] }> {
    return this.electron.page.evaluate(() => {
      const raw = localStorage.getItem('matchaclaw:chat:quick-phrases');
      const phrases: unknown = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(phrases) || phrases.some(phrase => !phrase || typeof phrase.id !== 'string' || typeof phrase.text !== 'string')) {
        throw new Error('Persisted quick phrases must be a valid list');
      }
      return { stored: raw !== null, phrases };
    });
  }

  async rememberQuickPhrases(): Promise<{ first: string; second: string }> {
    const page = this.electron.page;
    const original = await this.persistedQuickPhrases();
    if (this.quickPhrases || original.phrases.length !== 0 || await page.getByRole('dialog').count() !== 0
      || await page.getByTestId('chat-composer-input').inputValue() !== '') throw new Error('Quick phrases require an empty dedicated phrase list and composer without other dialogs');
    const view = await this.sessionSearchView();
    if (view.selected.length !== 0 || view.headers.filter(header => header.active).length !== 1) throw new Error('Quick phrases require a restorable empty Agent draft');
    const id = randomUUID();
    const phrases = { first: `E2E phrase A ${id}`, second: `E2E phrase B ${id}` };
    this.quickPhrases = { ...phrases, view, catalogs: await this.nativeSessionCatalogs(), originallyStored: original.stored,
      messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count(), ids: new Map(), observations: [] };
    return phrases;
  }

  async restoreQuickPhraseDraft(): Promise<void> {
    const saved = this.quickPhrases;
    if (!saved) return;
    const view = await this.sessionSearchView();
    if (!isDeepStrictEqual({ ...view, composer: saved.view.composer }, saved.view)) {
      if (view.composer !== '') throw new Error('Do not leave a changed draft while restoring Quick phrases');
      await this.restoreEmptyAgentDraft({ headerTitle: saved.view.headers.find(header => header.active)!.title, headers: saved.view.headers });
    }
  }

  async observeQuickPhrases(expected: string[], restored = false): Promise<void> {
    const saved = this.quickPhrases;
    if (!saved) throw new Error('The original quick phrase baseline is unavailable');
    const current = await this.persistedQuickPhrases();
    const view = await this.sessionSearchView();
    let idsUnchanged = true;
    for (const phrase of current.phrases) {
      if (![saved.first, saved.second].includes(phrase.text) || !phrase.id
        || saved.ids.has(phrase.text) && saved.ids.get(phrase.text) !== phrase.id) idsUnchanged = false;
      else saved.ids.set(phrase.text, phrase.id);
    }
    const catalogsUnchanged = isDeepStrictEqual(await this.nativeSessionCatalogs(), saved.catalogs);
    const messagesUnchanged = await this.electron.page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() === saved.messages;
    const viewUnchanged = isDeepStrictEqual({ ...view, composer: saved.view.composer }, saved.view);
    const exactMatch = idsUnchanged && new Set(current.phrases.map(phrase => phrase.id)).size === current.phrases.length
      && isDeepStrictEqual(current.phrases.map(phrase => phrase.text), expected) && catalogsUnchanged && messagesUnchanged && viewUnchanged
      && (!restored || view.composer === saved.view.composer && await this.electron.page.getByRole('dialog').count() === 0);
    saved.observations.push({ expected, actual: current.phrases, exactMatch, catalogsUnchanged, messagesUnchanged, viewUnchanged, restored });
    await writeFile(join(this.electron.outputDirectory, 'quick-phrases.json'), JSON.stringify({
      original: { phrases: [], stored: saved.originallyStored }, observations: saved.observations, originalEmptyListRestored: restored && exactMatch,
      restorationScope: 'Semantic empty list via normal UI; an originally absent storage key may remain as []', modelMessagesSubmitted: 0,
    }, null, 2));
    if (!exactMatch) throw new Error('Quick phrases differ from the exact saved order/identities or changed the original native catalogs, messages, selection or composer');
  }

  private async publicSecurityPolicy(): Promise<unknown> {
    const reply = await this.electron.fetchHostApi({ path: '/api/security', method: 'GET' });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('Public permission policy is unavailable');
    return reply.data.json;
  }

  async rememberPermissionMenu(): Promise<void> {
    const view = await this.sessionSearchView();
    if (this.permissionMenu || view.composer !== '' || view.searchOpen || view.selected.length !== 0
      || view.headers.filter(header => header.active).length !== 1 || await this.electron.page.getByRole('menu').count() !== 0) {
      throw new Error('Permission menus require the original empty Agent draft without another menu or title filter');
    }
    this.permissionMenu = { view, catalogs: await this.nativeSessionCatalogs(), security: await this.publicSecurityPolicy(),
      messages: await this.electron.page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count(), observations: [] };
  }

  async observePermissionMenu(runtime: 'openclaw' | 'matcha-agent', reopened: boolean): Promise<void> {
    const saved = this.permissionMenu;
    if (!saved) throw new Error('The original permission menu baseline is unavailable');
    const page = this.electron.page;
    const menu = page.getByRole('menu');
    if (await menu.count() !== 1) throw new Error('Exactly one real permission menu is required');
    const options = await menu.getByRole('menuitemradio').evaluateAll(elements => elements.map(element => ({
      label: element.querySelectorAll('span.block')[0]?.textContent ?? '', description: element.querySelectorAll('span.block')[1]?.textContent ?? '',
      checked: element.getAttribute('aria-checked'), disabled: element.getAttribute('aria-disabled') === 'true',
    })));
    const expectedLabels = runtime === 'openclaw'
      ? [['默认', 'Default', 'デフォルト権限', 'Разрешения по умолчанию'], ['只读', 'Read-only'], ['受保护', 'Guarded'], ['工作区', 'Workspace'], ['完全访问', 'Full access']]
      : [['标准模式', 'Standard approval'], ['自动编辑', 'Accept edits'], ['跳过权限检查', 'Bypass approval'], ['规划模式', 'Plan mode'], ['不询问', 'Do not ask'], ['自动模式', 'Automatic review']];
    const view = await this.sessionSearchView();
    const peerHeader = runtime === 'openclaw' ? 'OpenClaw / main' : 'Matcha Agent / Matcha';
    const nativeFactsUnchanged = isDeepStrictEqual(await this.nativeSessionCatalogs(), saved.catalogs)
      && isDeepStrictEqual(await this.publicSecurityPolicy(), saved.security);
    const unchanged = nativeFactsUnchanged && view.composer === '' && view.selected.length === 0
      && view.headers.some(header => header.title === peerHeader && header.active)
      && await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() === saved.messages;
    const previous = saved.observations.find(entry => entry.runtime === runtime);
    const exactOptions = options.length === expectedLabels.length && options.every((option, index) => expectedLabels[index].includes(option.label)
      && option.description.trim().length > 0 && !option.description.startsWith('input.') && !option.disabled && option.checked === 'false')
      && (!reopened || previous && isDeepStrictEqual(options, previous.options));
    saved.observations.push({ runtime, reopened, options, exactOptions, nativeFactsUnchanged, originalMessagesUnchanged: unchanged });
    await writeFile(join(this.electron.outputDirectory, 'chat-permissions.json'), JSON.stringify({ observations: saved.observations,
      nativeFactsUnchanged, modelMessagesSubmitted: 0, permissionOptionsSelected: 0, permissionWritesSubmitted: 0 }, null, 2));
    if (!exactOptions || !unchanged) throw new Error('Permission menu options, pending selection or native policy/catalogs differ from the unchanged peer draft contract');
  }

  async restorePermissionMenu(): Promise<void> {
    const saved = this.permissionMenu;
    if (!saved) return;
    await this.restoreEmptyAgentDraft({ headerTitle: saved.view.headers.find(header => header.active)!.title, headers: saved.view.headers });
    const restored = isDeepStrictEqual(await this.sessionSearchView(), saved.view)
      && isDeepStrictEqual(await this.nativeSessionCatalogs(), saved.catalogs) && isDeepStrictEqual(await this.publicSecurityPolicy(), saved.security);
    await writeFile(join(this.electron.outputDirectory, 'chat-permissions.json'), JSON.stringify({ observations: saved.observations,
      originalDraftRestored: restored, nativeFactsUnchanged: restored, modelMessagesSubmitted: 0, permissionOptionsSelected: 0, permissionWritesSubmitted: 0 }, null, 2));
    if (!restored) throw new Error('Permission menu browsing did not restore the exact original draft, composer, disclosures and native policy/catalogs');
  }

  async rememberPeerDrafts(): Promise<{ openclaw: string; matcha: string }> {
    const view = await this.sessionSearchView();
    const page = this.electron.page;
    if (this.peerDrafts || view.composer !== '' || view.searchOpen || view.selected.length !== 0
      || view.headers.filter(header => header.active).length !== 1 || await page.getByRole('dialog').count() !== 0
      || await page.getByRole('menu').count() !== 0) throw new Error('Peer drafts require the original empty Agent composer without another dialog or filter');
    this.peerDrafts = { view, facts: await this.modelMenuFacts(), observations: [] };
    const id = randomUUID();
    return { openclaw: `E2E OpenClaw draft ${id}`, matcha: `E2E Matcha draft ${id}` };
  }

  async observePeerDraft(runtime: 'openclaw' | 'matcha-agent', expected: string, selectedTail: string): Promise<void> {
    const saved = this.peerDrafts;
    if (!saved) throw new Error('The original peer draft baseline is unavailable');
    const page = this.electron.page;
    const input = await page.getByTestId('chat-composer-input').evaluate((element: HTMLTextAreaElement) => ({
      text: element.value, start: element.selectionStart, end: element.selectionEnd, direction: element.selectionDirection,
      focused: element === document.activeElement,
    }));
    const view = await this.sessionSearchView();
    const nativeFactsUnchanged = isDeepStrictEqual(await this.modelMenuFacts(), saved.facts);
    const headerTitle = runtime === 'openclaw' ? 'OpenClaw / main' : 'Matcha Agent / Matcha';
    const exactMatch = input.text === expected && input.start === expected.length - selectedTail.length && input.end === expected.length
      && (!selectedTail || input.direction === 'backward') && (expected === '' || input.focused) && nativeFactsUnchanged
      && view.selected.length === 0 && view.headers.filter(header => header.active).length === 1
      && view.headers.some(header => header.title === headerTitle && header.active) && !view.searchOpen
      && await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() === 0;
    saved.observations.push({ runtime, textSha256: createHash('sha256').update(input.text).digest('hex'), length: input.text.length,
      selection: { start: input.start, end: input.end, direction: input.direction }, focused: input.focused, nativeFactsUnchanged, exactMatch });
    await writeFile(join(this.electron.outputDirectory, 'chat-drafts.json'), JSON.stringify({ observations: saved.observations, modelMessagesSubmitted: 0 }, null, 2));
    if (!exactMatch) throw new Error('The peer draft text, saved native selection, focus or unchanged native session/default facts differ');
  }

  async restorePeerDrafts(): Promise<void> {
    const saved = this.peerDrafts;
    if (!saved) return;
    await this.restoreEmptyAgentDraft({ headerTitle: saved.view.headers.find(header => header.active)!.title, headers: saved.view.headers });
    const restored = isDeepStrictEqual(await this.sessionSearchView(), saved.view) && isDeepStrictEqual(await this.modelMenuFacts(), saved.facts);
    await writeFile(join(this.electron.outputDirectory, 'chat-drafts.json'), JSON.stringify({ observations: saved.observations,
      originalEmptyDraftRestored: restored, nativeFactsUnchanged: restored, modelMessagesSubmitted: 0,
      scope: 'Renderer-memory text and selection across peer draft switches; not cross-reload persistence' }, null, 2));
    if (!restored) throw new Error('The peer draft journey did not restore the original empty composer, disclosures and native facts');
  }

  async rememberGoalDraft(): Promise<string> {
    const view = await this.sessionSearchView();
    const page = this.electron.page;
    if (this.goalDraft || view.composer !== '' || view.searchOpen || view.selected.length !== 0
      || view.headers.filter(header => header.active).length !== 1 || await page.getByRole('dialog').count() !== 0
      || await page.getByRole('menu').count() !== 0 || await page.getByRole('listbox').count() !== 0) {
      throw new Error('Goal draft cancellation requires an empty original Agent draft without another popup');
    }
    this.goalDraft = { view, facts: await this.modelMenuFacts(), observations: [] };
    return `E2E goal draft ${randomUUID()}\nKeep this text without submitting.`;
  }

  async observeGoalDraft(expected: string, goalMode: boolean): Promise<void> {
    const saved = this.goalDraft;
    if (!saved) throw new Error('The original Goal draft baseline is unavailable');
    const view = await this.sessionSearchView();
    const page = this.electron.page;
    const nativeFactsUnchanged = isDeepStrictEqual(await this.modelMenuFacts(), saved.facts);
    const exactMatch = view.composer === expected && view.selected.length === 0 && !view.searchOpen
      && view.headers.filter(header => header.active).length === 1
      && view.headers.some(header => header.title === 'OpenClaw / main' && header.active) && nativeFactsUnchanged
      && await page.getByRole('menu').count() === 0 && await page.getByRole('listbox').count() === 0
      && await page.getByTestId('chat-composer').getByRole('alert').count() === 0
      && await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() === 0;
    saved.observations.push({ goalMode, textSha256: createHash('sha256').update(view.composer).digest('hex'), length: view.composer.length,
      nativeFactsUnchanged, exactMatch });
    await writeFile(join(this.electron.outputDirectory, 'goal-draft.json'), JSON.stringify({ observations: saved.observations,
      nativeFactsUnchanged, modelMessagesSubmitted: 0, nativeGoalsSubmitted: 0 }, null, 2));
    if (!exactMatch) throw new Error('Goal draft entry or cancellation changed the original text, native catalogs, default routing or empty history');
  }

  async restoreGoalDraft(): Promise<void> {
    const saved = this.goalDraft;
    if (!saved) return;
    const page = this.electron.page;
    if (await page.getByTestId('chat-composer-input').inputValue() !== '' || await page.getByRole('menu').count() !== 0
      || await page.getByRole('listbox').count() !== 0
      || await page.getByTestId('chat-composer').getByRole('button', { name: /^(取消目标模式|Cancel goal mode|目標モードを解除|Отменить режим цели)$/ }).count() !== 0) {
      throw new Error('Cancel the owned Goal mode/popups and clear only exact owned text before restoring the original draft');
    }
    await this.restoreEmptyAgentDraft({ headerTitle: saved.view.headers.find(header => header.active)!.title, headers: saved.view.headers });
    const restored = isDeepStrictEqual(await this.sessionSearchView(), saved.view) && isDeepStrictEqual(await this.modelMenuFacts(), saved.facts);
    await writeFile(join(this.electron.outputDirectory, 'goal-draft.json'), JSON.stringify({ observations: saved.observations,
      originalEmptyDraftRestored: restored, nativeFactsUnchanged: restored, modelMessagesSubmitted: 0, nativeGoalsSubmitted: 0,
      scope: 'Draft mode only; no Goal start/update/clear or model execution' }, null, 2));
    if (!restored) throw new Error('Goal cancellation did not restore the exact original empty draft, sidebar disclosures and native facts');
  }

  private async nativeDraftThinking(runtime: 'openclaw' | 'matcha-agent', modelSelectionId?: string): Promise<DraftThinkingProfile> {
    const scope = { kind: 'agent', endpoint: { kind: 'native-runtime', runtimeAdapterId: runtime, runtimeInstanceId: 'local' }, agentId: runtime === 'openclaw' ? 'main' : 'matcha' };
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'session.thinking', operationId: 'sessions.thinking.get', scope, target: scope,
      input: modelSelectionId ? { modelSelectionId } : {},
    } });
    const profile = (reply.ok ? reply.data.json : undefined) as DraftThinkingProfile | undefined;
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || profile?.outcome !== 'available' || profile.runtime !== runtime
      || !Array.isArray(profile.options) || profile.options.length < 2 || new Set(profile.options).size !== profile.options.length
      || profile.options.some(option => typeof option !== 'string' || !option.trim())
      || profile.level !== null && typeof profile.level !== 'string' || profile.effectiveLevel !== null && typeof profile.effectiveLevel !== 'string') {
      throw new Error(`The real ${runtime} default model must expose a valid thinking profile with at least two effort levels`);
    }
    return profile;
  }

  async rememberThinkingDrafts(): Promise<void> {
    const page = this.electron.page;
    const view = await this.sessionSearchView();
    if (this.thinkingDrafts || view.composer !== '' || view.searchOpen || view.selected.length !== 0
      || view.headers.filter(header => header.active).length !== 1 || await page.getByRole('dialog').count() !== 0
      || await page.getByRole('menu').count() !== 0 || await page.getByRole('listbox').count() !== 0) {
      throw new Error('Thinking effort requires an empty original Agent draft without another popup or selected native session');
    }
    const facts = await this.modelMenuFacts();
    const route = (facts.routing as { routing: { routes: { capability: string; primary: { accountId: string; modelId: string } }[] } }).routing.routes.find(route => route.capability === 'chat')!;
    const reply = await this.electron.fetchHostApi({ path: '/api/provider-models/selectable?capability=chat', method: 'GET' });
    const models = ((reply.ok ? reply.data.json : undefined) as { models?: { accountId: string; modelId: string; selectionId: string }[] } | undefined)?.models;
    const matches = models?.filter(model => model.accountId === route.primary.accountId && model.modelId === route.primary.modelId);
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || matches?.length !== 1 || !matches[0].selectionId) {
      throw new Error('The authorized default model must have exactly one selectable account-bound entry');
    }
    const modelSelectionId = matches[0].selectionId;
    const profiles = { openclaw: await this.nativeDraftThinking('openclaw'), 'matcha-agent': await this.nativeDraftThinking('matcha-agent', modelSelectionId) };
    this.thinkingDrafts = { view, facts, modelSelectionId, profiles, observations: [] };
  }

  async observeThinkingDraft(runtime: 'openclaw' | 'matcha-agent', selection: 'native' | 'first' | 'last', stage: string): Promise<void> {
    const saved = this.thinkingDrafts;
    if (!saved) throw new Error('The original thinking draft baseline is unavailable');
    const page = this.electron.page;
    const dialog = page.getByRole('dialog', { name: /^(切换当前 Agent 模型|Switch model for this chat|モデルを切り替え|Переключить модель)$/ });
    if (await dialog.count() !== 1) throw new Error('Exactly one real model dialog must contain the effort slider');
    const slider = await dialog.locator('input[type="range"]').evaluate((element: HTMLInputElement) => ({
      value: element.value, minimum: element.min, maximum: element.max, step: element.step,
      label: element.getAttribute('aria-valuetext'), disabled: element.getAttribute('aria-disabled'),
      focused: element === document.activeElement, unpositioned: element.parentElement?.getAttribute('data-unpositioned'),
    }));
    const profile = saved.profiles[runtime];
    const options = runtime === 'matcha-agent' ? [null, ...profile.options] : profile.options;
    const initial = runtime === 'matcha-agent' ? profile.level : profile.effectiveLevel ?? profile.level;
    const expectedIndex = selection === 'first' ? 0 : selection === 'last' ? options.length - 1 : options.indexOf(initial!);
    const expectedLevel = options[expectedIndex];
    const exactLabel = expectedLevel === null
      ? ['恢复默认', 'Reset to default', 'デフォルトに戻す', 'Вернуть значение по умолчанию'].includes(slider.label ?? '')
      : slider.label === expectedLevel;
    const currentProfile = await this.nativeDraftThinking(runtime, runtime === 'matcha-agent' ? saved.modelSelectionId : undefined);
    const nativeFactsUnchanged = isDeepStrictEqual(currentProfile, profile) && isDeepStrictEqual(await this.modelMenuFacts(), saved.facts);
    const view = await this.sessionSearchView();
    const header = runtime === 'openclaw' ? 'OpenClaw / main' : 'Matcha Agent / Matcha';
    const exactMatch = expectedIndex >= 0 && slider.value === String(expectedIndex) && slider.minimum === '0' && slider.maximum === String(options.length - 1)
      && slider.step === '1' && slider.disabled === 'false' && slider.unpositioned === null && exactLabel
      && (stage !== 'keyboard' || slider.focused) && nativeFactsUnchanged && view.composer === '' && view.selected.length === 0
      && !view.searchOpen && view.headers.filter(header => header.active).length === 1 && view.headers.some(entry => entry.title === header && entry.active)
      && await page.getByTestId('chat-model-picker').getAttribute('title') === 'personal/gpt-6-luna'
      && await page.getByTestId('chat-composer').getByRole('alert').count() === 0
      && await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() === 0;
    saved.observations.push({ runtime, selection, stage, options, expectedIndex, slider, exactMatch, nativeFactsUnchanged });
    await writeFile(join(this.electron.outputDirectory, 'thinking-drafts.json'), JSON.stringify({
      profiles: saved.profiles, observations: saved.observations, modelMessagesSubmitted: 0, nativeThinkingWritesSubmitted: 0,
    }, null, 2));
    if (!exactMatch) throw new Error('The draft effort slider, exact native options, peer isolation or unchanged native facts differ');
  }

  async restoreThinkingDrafts(): Promise<void> {
    const saved = this.thinkingDrafts;
    if (!saved) return;
    if (await this.electron.page.getByTestId('chat-composer-input').inputValue() !== '' || await this.electron.page.getByRole('dialog').count() !== 0) {
      throw new Error('Do not overwrite a nonempty thinking draft or restore while its model dialog remains open');
    }
    await this.restoreEmptyAgentDraft({ headerTitle: saved.view.headers.find(header => header.active)!.title, headers: saved.view.headers });
    const profiles = { openclaw: await this.nativeDraftThinking('openclaw'), 'matcha-agent': await this.nativeDraftThinking('matcha-agent', saved.modelSelectionId) };
    const restored = isDeepStrictEqual(await this.sessionSearchView(), saved.view) && isDeepStrictEqual(await this.modelMenuFacts(), saved.facts)
      && isDeepStrictEqual(profiles, saved.profiles);
    await writeFile(join(this.electron.outputDirectory, 'thinking-drafts.json'), JSON.stringify({
      profiles: saved.profiles, observations: saved.observations, originalEmptyDraftRestored: restored, nativeFactsUnchanged: restored,
      modelMessagesSubmitted: 0, nativeThinkingWritesSubmitted: 0, scope: 'Draft effort intent only; no native session thinking.set or model execution',
    }, null, 2));
    if (!restored) throw new Error('Thinking effort selection did not restore the original empty Chat and unchanged native profiles, catalogs and routing');
  }

  private async messageReuseHistory(target: Pick<MessageReuseTarget, 'identity' | 'endpointSessionId'>): Promise<{ items: { itemId: string; kind: string; text: string; status: string; content: { kind: string }[] }[]; window: unknown; facts: unknown }> {
    const scope = { kind: 'session', identity: target.identity };
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'session.management', operationId: 'sessions.window', scope, target: scope,
      input: { sessionKey: target.identity.sessionKey, sessionIdentity: target.identity, endpointSessionId: target.endpointSessionId, mode: 'latest', limit: 50, includeCanonical: true },
    } });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('The selected existing session must have readable public native history');
    type Items = { itemId: string; kind: string; text: string; status: string; content: { kind: string }[] }[];
    type Runtime = { activeRunId: string | null; phase: string; issue: string | null };
    const view = reply.data.json as {
      identity: unknown; endpointSessionId: unknown; requestPending: boolean;
      items?: { complete?: Items; incomplete?: { facts: Items; gaps: string[] } };
      window?: { complete?: { isAtLatest: boolean; hasNewer: boolean } };
      runtime?: { complete?: Runtime; incomplete?: { facts: Runtime; gaps: string[] } };
    };
    const items = view.items?.complete ?? view.items?.incomplete?.facts;
    const runtime = view.runtime?.complete ?? view.runtime?.incomplete?.facts;
    if (!isDeepStrictEqual(view.identity, target.identity) || view.endpointSessionId !== target.endpointSessionId || !Array.isArray(items)
      || !view.window?.complete?.isAtLatest || view.window.complete.hasNewer || view.requestPending !== false
      || runtime?.activeRunId !== null || runtime.issue !== null || !['completed', 'cancelled', 'failed', 'interrupted'].includes(runtime.phase)) {
      throw new Error('Message reuse requires readable latest item facts from the exact inactive existing session');
    }
    return { items, window: view.window.complete, facts: { items: view.items, runtime: view.runtime } };
  }

  async rememberMessageReuse(evidence: HistoryEvidence): Promise<void> {
    const view = await this.sessionSearchView();
    const page = this.electron.page;
    if (this.messageReuse || view.composer !== '' || view.searchOpen || view.selected.length !== 0
      || view.headers.filter(header => header.active).length !== 1 || await page.getByRole('dialog').count() !== 0
      || await page.getByRole('menu').count() !== 0 || await page.getByRole('listbox').count() !== 0
      || (evidence !== 'message-reuse' && await page.locator('[data-workspace-pane="side"] [role="tab"], [data-workspace-pane="main"] [role="tab"][data-page-id]').count() !== 0)) {
      throw new Error('Opening existing history requires an empty original Agent draft and no unrelated popup or workspace page');
    }
    this.messageReuse = { evidence, view, facts: await this.modelMenuFacts(), observations: [] };
  }

  async prepareMessageReuse(): Promise<Pick<MessageReuseTarget, 'title' | 'text' | 'itemId' | 'marker'> & { agentRowCount: number }> {
    const saved = this.messageReuse;
    if (!saved || saved.target) throw new Error('The original reuse baseline is required and the historical target must be chosen only once');
    const rows = (await this.sessionSearchRows()).filter(row => row.agent === 'Matcha Agent / Matcha');
    const catalog = saved.facts.catalogs[1] as { sessions: { displayName: string; key: string; endpointSessionId: string; kind: string; sessionIdentity: MessageReuseTarget['identity']; ownership: { kind: string } }[] };
    const candidates = catalog.sessions.filter(session => session.kind === 'session' && session.ownership.kind === 'ordinary'
      && session.sessionIdentity.agentId === 'matcha' && session.sessionIdentity.endpoint.runtimeAdapterId === 'matcha-agent'
      && rows.filter(row => row.title === session.displayName).length === 1
      && (saved.evidence !== 'session-search-open' || rows.some(row => !row.title.toLocaleLowerCase().includes(session.displayName.toLocaleLowerCase()))));
    for (const session of candidates) {
      const history = await this.messageReuseHistory({ identity: session.sessionIdentity, endpointSessionId: session.endpointSessionId });
      const item = history.items.find(item => item.kind === 'userMessage' && item.status === 'final' && typeof item.text === 'string'
        && item.text.trim().length > 0 && item.text.length <= 2_000 && !item.text.includes('<')
        && Array.isArray(item.content) && item.content.every(content => content.kind === 'text'));
      if (!item) continue;
      const target: MessageReuseTarget = { title: session.displayName, identity: session.sessionIdentity, endpointSessionId: session.endpointSessionId,
        text: item.text, itemId: item.itemId, marker: `E2E replace only ${randomUUID()}` };
      saved.target = target;
      saved.history = history;
      return { title: target.title, text: target.text, itemId: target.itemId, marker: target.marker, agentRowCount: rows.length };
    }
    throw new Error('An existing inactive ordinary Matcha session with one visible, plain final user message is required');
  }

  async observeMessageReuse(expected: string, stage: string): Promise<void> {
    const saved = this.messageReuse;
    const target = saved?.target;
    if (!saved || !target || !saved.history) throw new Error('The exact original history and reuse target are unavailable');
    const page = this.electron.page;
    const input = await page.getByTestId('chat-composer-input').evaluate((element: HTMLTextAreaElement) => ({
      text: element.value, start: element.selectionStart, end: element.selectionEnd, focused: element === document.activeElement,
    }));
    const view = await this.sessionSearchView();
    const history = await this.messageReuseHistory(target);
    const nativeFactsUnchanged = isDeepStrictEqual(await this.modelMenuFacts(), saved.facts) && isDeepStrictEqual(history, saved.history);
    const item = page.getByTestId('chat-message-stack').locator(`[data-chat-item-kind="user-message"][data-chat-item-key=${JSON.stringify(target.itemId)}]`);
    const itemCount = await item.count();
    const body = itemCount === 1 ? await item.locator('p.whitespace-pre-wrap').textContent() : null;
    const search = view.searchOpen ? await page.getByTestId('agent-sessions-pane').getByRole('searchbox').inputValue() : null;
    const matcha = view.headers.find(header => header.title === 'Matcha Agent / Matcha');
    const collapsed = stage === 'group-collapsed';
    const exactMatch = input.text === expected && input.start === expected.length && input.end === expected.length
      && (expected === '' || input.focused) && isDeepStrictEqual(view.selected, collapsed ? [] : [target.title])
      && search === (stage === 'opened-from-search' ? target.title : null)
      && view.headers.filter(header => header.active).length === 1 && matcha?.active
      && (saved.evidence !== 'session-group-disclosure' || matcha.expanded === String(!collapsed))
      && body === target.text && nativeFactsUnchanged
      && await page.getByRole('dialog').count() === 0 && await page.getByTestId('chat-composer').getByRole('alert').count() === 0;
    saved.observations.push({ stage, length: input.text.length, textSha256: createHash('sha256').update(input.text).digest('hex'),
      start: input.start, end: input.end, focused: input.focused, exactMatch, nativeFactsUnchanged,
      ...(saved.evidence !== 'message-reuse' ? {
        search, selected: view.selected, visibleMatchaRows: (await this.sessionSearchRows()).filter(row => row.agent === 'Matcha Agent / Matcha').map(row => row.title),
        itemCount, bodySha256: body === null ? null : createHash('sha256').update(body).digest('hex'),
        nativeHistorySha256: createHash('sha256').update(JSON.stringify(history)).digest('hex'),
        ...(saved.evidence === 'session-group-disclosure' ? { groupExpanded: matcha?.expanded } : {}),
      } : {}),
    });
    await this.saveMessageReuse();
    if (!exactMatch) throw new Error('The selected history, matching search or reused text differs from the original native facts');
  }

  private async saveMessageReuse(restored?: boolean): Promise<void> {
    const { evidence, observations, target, history } = this.messageReuse!;
    await writeFile(join(this.electron.outputDirectory, `${evidence}.json`), JSON.stringify({
      observations, modelMessagesSubmitted: 0,
      ...(restored === undefined ? {} : { originalEmptyDraftRestored: restored, nativeFactsUnchanged: restored }),
      ...(evidence !== 'message-reuse' && target ? {
        target: { title: target.title, identity: target.identity, endpointSessionId: target.endpointSessionId, itemId: target.itemId,
          textSha256: createHash('sha256').update(target.text).digest('hex'), historySha256: createHash('sha256').update(JSON.stringify(history)).digest('hex') },
      } : {}),
    }, null, 2));
  }

  async restoreMessageReuse(): Promise<void> {
    const saved = this.messageReuse;
    if (!saved) return;
    if (await this.electron.page.getByTestId('chat-composer-input').inputValue() !== '') throw new Error('Clear only known owned reuse text before restoring the original draft');
    await this.restoreEmptyAgentDraft({ headerTitle: saved.view.headers.find(header => header.active)!.title, headers: saved.view.headers });
    const historyUnchanged = !saved.target || isDeepStrictEqual(await this.messageReuseHistory(saved.target), saved.history);
    const restored = isDeepStrictEqual(await this.sessionSearchView(), saved.view) && isDeepStrictEqual(await this.modelMenuFacts(), saved.facts) && historyUnchanged;
    await this.saveMessageReuse(restored);
    if (!restored) throw new Error('The original empty Chat, disclosures and native history/catalogs were not restored');
  }

  async rememberOriginalAgentDraft(): Promise<void> {
    const view = await this.sessionSearchView();
    const page = this.electron.page;
    if (this.originalAgentDraft || view.composer !== '' || view.searchOpen || view.selected.length !== 0
      || view.headers.filter(header => header.active).length !== 1 || await page.getByRole('dialog').count() !== 0
      || await page.getByRole('menu').count() !== 0 || await page.getByRole('listbox').count() !== 0) {
      throw new Error('A restorable empty Agent draft without another popup is required');
    }
    this.originalAgentDraft = { view, facts: await this.modelMenuFacts() };
  }

  async restoreOriginalAgentDraft(evidence: 'matcha-history-ui' | 'workspace-csv-ui' | 'workspace-html-ui' | 'workspace-image-ui' | 'workspace-sheet-ui' | 'workspace-audio-ui' | 'workspace-audio-recovery-ui' | 'workspace-code-ui' | 'workspace-pdf-ui' | 'workspace-video-ui' | 'workspace-text-ui' | 'workspace-text-reselect-ui' | 'workspace-file-reveal-ui' | 'workspace-file-open-ui' | 'workspace-reader-ui' | 'workspace-preview-limit-ui' | 'workspace-launcher-ui' | 'workspace-folder-open-ui' | 'workspace-markdown-disclosure-ui' | 'workspace-file-identity-ui' | 'workspace-directory-refresh-ui' | 'workspace-directory-tree-ui' | 'workspace-directory-retry-ui' | 'workspace-stale-file-ui' | 'workspace-tab-drag-ui' | 'workspace-tab-fullscreen-drag-ui' | 'workspace-tab-fullscreen-drag-cancel-ui' | 'workspace-tab-closed-side-drag-ui' | 'workspace-agent-switch-ui' | 'workspace-tab-overflow-ui'): Promise<void> {
    const saved = this.originalAgentDraft;
    if (!saved) return;
    if (await this.electron.page.getByTestId('chat-composer-input').inputValue() !== '') throw new Error('Clear only the exact owned text before restoring the original draft');
    const headerTitle = saved.view.headers.find(header => header.active)!.title;
    await this.restoreEmptyAgentDraft({ headerTitle, headers: saved.view.headers });
    await this.electron.page.waitForFunction(({ titles, selected }) => {
      const pane = document.querySelector('[data-testid="agent-sessions-pane"]');
      const headers = Array.from(pane?.querySelectorAll<HTMLElement>('section > div:first-child > button[aria-controls]') ?? []);
      return headers.length === titles.length && headers.every((header, index) => header.title === titles[index])
        && !pane?.querySelector('button[aria-current="true"]') && headers.some(header => header.title === selected && header.parentElement?.classList.contains('bg-secondary/50'));
    }, { titles: saved.view.headers.map(header => header.title), selected: headerTitle }, { timeout: 15_000 });
    const restored = isDeepStrictEqual(await this.sessionSearchView(), saved.view);
    const nativeFactsRestored = isDeepStrictEqual(await this.modelMenuFacts(), saved.facts);
    await writeFile(join(this.electron.outputDirectory, `${evidence}-${randomUUID()}.json`), JSON.stringify({ originalEmptyDraftRestored: restored, nativeFactsRestored }, null, 2));
    if (!restored || !nativeFactsRestored) throw new Error('The original empty draft, disclosures and unrelated native catalogs/routing were not restored');
  }

  private async nativeSlashSkills(): Promise<SlashSkill[]> {
    const scope = { kind: 'agent', endpoint: { kind: 'native-runtime', runtimeAdapterId: 'matcha-agent', runtimeInstanceId: 'local' }, agentId: 'matcha' };
    const reply = await this.electron.fetchHostApi({ path: `/api/skills/status?scope=${encodeURIComponent(JSON.stringify(scope))}`, method: 'GET' });
    const status = (reply.ok ? reply.data.json : undefined) as { skills?: SlashSkill[]; ready?: boolean; error?: string | null } | undefined;
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || status?.ready === false || status?.error || !Array.isArray(status?.skills)) {
      throw new Error('The exact Matcha Agent must expose its readable native skill catalog');
    }
    return status.skills;
  }

  async rememberSlashSkills(): Promise<{ id: string; name: string; text: string; noMatch: string }> {
    const view = await this.sessionSearchView();
    const page = this.electron.page;
    if (this.slashSkills || view.composer !== '' || view.searchOpen || view.selected.length !== 0
      || view.headers.filter(header => header.active).length !== 1 || await page.getByRole('dialog').count() !== 0
      || await page.getByRole('menu').count() !== 0 || await page.getByRole('listbox').count() !== 0
      || await page.getByTestId('chat-composer').locator('button[aria-label^="remove skill "]').count() !== 0) {
      throw new Error('Slash skill selection requires an empty original draft with no selected skill or popup');
    }
    const skills = await this.nativeSlashSkills();
    const eligible = skills.filter(skill => skill.disabled === false && skill.eligible === true);
    const skill = eligible.find(skill => /^[a-z][a-z0-9-]+$/i.test(skill.skillKey) && eligible.filter(other =>
      [other.skillKey, other.name || other.skillKey, other.slug ?? '', other.description ?? ''].some(field => field.toLowerCase().includes(skill.skillKey.toLowerCase()))).length === 1);
    if (!skill) throw new Error('An enabled, eligible existing Matcha skill with an unambiguous slash query is required; do not install or enable one');
    const target = { id: skill.skillKey, name: skill.name || skill.skillKey, text: `E2E skill draft ${randomUUID()}`, noMatch: `e2e-no-skill-${randomUUID()}` };
    this.slashSkills = { view, facts: await this.modelMenuFacts(), skills, target, observations: [] };
    return target;
  }

  async observeSlashSkills(expected: string, selected: boolean, query: string | null, stage: string): Promise<void> {
    const saved = this.slashSkills;
    if (!saved) throw new Error('The original slash skill baseline is unavailable');
    const page = this.electron.page;
    const view = await this.sessionSearchView();
    const composer = page.getByTestId('chat-composer');
    const labels = await composer.locator('button[aria-label^="remove skill "]').evaluateAll(elements => elements.map(element => element.getAttribute('aria-label')));
    const listboxes = page.getByRole('listbox');
    const actualIds = await listboxes.getByRole('option').evaluateAll(elements => elements.map(element => element.lastElementChild?.textContent ?? '').sort());
    const expectedIds = query === null ? [] : saved.skills.filter(skill => skill.disabled === false && skill.eligible === true
      && (!selected || skill.skillKey !== saved.target.id)
      && [skill.skillKey, skill.name || skill.skillKey, skill.slug ?? '', skill.description ?? ''].some(field => field.toLowerCase().includes(query.toLowerCase())))
      .map(skill => `/${skill.skillKey}`).sort();
    const nativeFactsUnchanged = isDeepStrictEqual(await this.nativeSlashSkills(), saved.skills) && isDeepStrictEqual(await this.modelMenuFacts(), saved.facts);
    const focused = await page.getByTestId('chat-composer-input').evaluate(element => element === document.activeElement);
    const exactMatch = view.composer === expected && view.selected.length === 0 && !view.searchOpen
      && view.headers.filter(header => header.active).length === 1 && view.headers.some(header => header.title === 'Matcha Agent / Matcha' && header.active)
      && isDeepStrictEqual(labels, selected ? [`remove skill ${saved.target.name}`] : []) && isDeepStrictEqual(actualIds, expectedIds)
      && await listboxes.count() === (query === null ? 0 : 1) && await page.getByRole('dialog').count() === 0 && await page.getByRole('menu').count() === 0
      && await composer.getByRole('alert').count() === 0 && await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() === 0
      && focused && nativeFactsUnchanged;
    saved.observations.push({ stage, selected, query, textLength: view.composer.length, textSha256: createHash('sha256').update(view.composer).digest('hex'),
      expectedIds, actualIds, focused, exactMatch, nativeFactsUnchanged });
    await writeFile(join(this.electron.outputDirectory, 'slash-skills.json'), JSON.stringify({ observations: saved.observations, modelMessagesSubmitted: 0 }, null, 2));
    if (!exactMatch) throw new Error('Slash options, exact text, selected skill, focus or unchanged native skills/catalogs/routing differ');
  }

  async restoreSlashSkills(): Promise<void> {
    const saved = this.slashSkills;
    if (!saved) return;
    const page = this.electron.page;
    if (await page.getByTestId('chat-composer-input').inputValue() !== '' || await page.getByRole('listbox').count() !== 0
      || await page.getByTestId('chat-composer').locator('button[aria-label^="remove skill "]').count() !== 0) {
      throw new Error('Clear only owned slash text and remove its exact selected skill before restoring the original draft');
    }
    await this.restoreEmptyAgentDraft({ headerTitle: saved.view.headers.find(header => header.active)!.title, headers: saved.view.headers });
    const restored = isDeepStrictEqual(await this.sessionSearchView(), saved.view) && isDeepStrictEqual(await this.modelMenuFacts(), saved.facts)
      && isDeepStrictEqual(await this.nativeSlashSkills(), saved.skills);
    await writeFile(join(this.electron.outputDirectory, 'slash-skills.json'), JSON.stringify({ observations: saved.observations,
      originalEmptyDraftRestored: restored, nativeFactsUnchanged: restored, modelMessagesSubmitted: 0,
      scope: 'Composer skill selection only; no installation, enabling, native execution or send' }, null, 2));
    if (!restored) throw new Error('Slash skills did not restore the original empty Chat and unchanged native skill/catalog/routing facts');
  }

  async prepareWorkspaceAgent(previousIds: string[]) {
    if (this.workspaceAgent) throw new Error('Workspace Agent creation must not be retried');
    const facts = await this.modelMenuFacts();
    const route = (facts.routing as { routing: { routes: { capability: string; primary: { accountId: string; modelId: string } }[] } }).routing.routes.find(route => route.capability === 'chat')!;
    const reply = await this.electron.fetchHostApi({ path: '/api/provider-models/selectable?capability=chat', method: 'GET' });
    const models = ((reply.ok ? reply.data.json : undefined) as { models?: { accountId: string; modelId: string; selectionId: string }[] } | undefined)?.models;
    const matches = models?.filter(model => model.accountId === route.primary.accountId && model.modelId === route.primary.modelId);
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || matches?.length !== 1 || !matches[0].selectionId) {
      throw new Error('Workspace Agent creation requires the unique account-bound authorized luna model');
    }
    const name = `serenity-workspace-${randomUUID()}`;
    this.workspaceAgent = { name, previousIds, submitted: false };
    return { name, model: matches[0].selectionId };
  }

  submitWorkspaceAgent(): void {
    if (!this.workspaceAgent || this.workspaceAgent.submitted) throw new Error('Workspace Agent creation must be submitted only once');
    this.workspaceAgent.submitted = true;
  }

  confirmWorkspaceAgent(id: string, name: string, title: string, moreLabel: string, chatLabel: string): string {
    const agent = this.workspaceAgent;
    if (!agent?.submitted || name !== agent.name || !id || id === 'main' || title !== id || agent.previousIds.includes(id)
      || ![`更多操作 ${id}`, `More actions ${id}`].includes(moreLabel)
      || ![`会话 ${id}`, `Chat ${id}`].includes(chatLabel)) {
      throw new Error('Workspace Agent creation was not confirmed; no retry or name-based cleanup is allowed');
    }
    agent.createdId = id;
    return id;
  }

  submitWorkspaceAgentDeletion(id: string): void {
    const agent = this.workspaceAgent;
    if (!agent?.createdId || agent.createdId !== id || agent.deletionSubmitted) {
      throw new Error('Only the confirmed Workspace Agent may be deleted, once');
    }
    agent.deletionSubmitted = true;
  }

  constructor(private readonly electron: UseElectron) {
    super();
  }

  async rememberPngSessionBaseline(): Promise<void> {
    if (this.pngSessionBaseline) throw new Error('The PNG session baseline must be captured before the only send');
    this.pngSessionBaseline = await this.electron.page.getByTestId('session-list-scroll-area')
      .locator('[data-testid^="session-avatar-"]').evaluateAll(elements => elements.map(element => element.getAttribute('data-testid')!));
  }

  async rememberPngSession(): Promise<string> {
    if (!this.pngSessionBaseline) throw new Error('The PNG send requires its original complete directory baseline');
    const avatars = this.electron.page.getByTestId('session-list-scroll-area').locator('[data-testid^="session-avatar-"]');
    const selected = await avatars.evaluateAll(elements => elements.filter(element => {
      const row = element.closest('button')?.parentElement;
      return row?.classList.contains('bg-secondary') && row.classList.contains('text-foreground');
    }).map(element => element.getAttribute('data-testid')!));
    if (selected.length !== 1) throw new Error('The sent PNG must belong to one confirmed current session');
    const identity = JSON.parse(selected[0].slice('session-avatar-'.length)) as {
      type?: string; endpoint?: { kind?: string; runtimeAdapterId?: string; runtimeInstanceId?: string }; agentId?: string; sessionKey?: string;
    };
    if (identity.type !== 'session-identity' || identity.endpoint?.kind !== 'native-runtime'
      || identity.endpoint.runtimeAdapterId !== 'openclaw' || identity.endpoint.runtimeInstanceId !== 'local'
      || identity.agentId !== 'main' || !identity.sessionKey) {
      throw new Error('The sent PNG session is not the selected local OpenClaw main Agent session');
    }
    if (this.pngSessionBaseline.includes(selected[0]) || (this.pngSession && this.pngSession !== selected[0])) {
      throw new Error('The PNG session must be new and retain its complete identity after the only send');
    }
    const sessionIdentity = {
      endpoint: { kind: identity.endpoint.kind, runtimeAdapterId: identity.endpoint.runtimeAdapterId, runtimeInstanceId: identity.endpoint.runtimeInstanceId },
      agentId: identity.agentId, sessionKey: identity.sessionKey,
    };
    const startedAt = Date.now();
    const persistenceDeadline = startedAt + 30_000;
    const diagnosticDeadline = startedAt + 130_000;
    let persistenceFailure = 'The only PNG send was not persisted in its exact identity before the readback deadline; never resend';
    do {
      const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', timeoutMs: 8_000,
        body: { id: 'session.management', operationId: 'sessions.load', scope: { kind: 'session', identity: sessionIdentity },
          target: { kind: 'session', identity: sessionIdentity }, input: { sessionIdentity, sessionKey: identity.sessionKey, limit: 100 } } });
      if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('The new PNG session history could not be confirmed; never resend');
      type Runtime = { phase: string };
      const view = reply.data.json as { identity?: typeof sessionIdentity; sessionKey?: string;
        items?: { complete?: Array<{ kind: string; text?: string }>; incomplete?: { facts: Array<{ kind: string; text?: string }> } };
        runtime?: { complete?: Runtime; incomplete?: { facts: Runtime } } };
      const actual = view.identity;
      const items = view.items?.complete ?? view.items?.incomplete?.facts;
      if (actual?.sessionKey !== sessionIdentity.sessionKey || actual.agentId !== sessionIdentity.agentId
        || actual.endpoint.kind !== sessionIdentity.endpoint.kind || actual.endpoint.runtimeAdapterId !== sessionIdentity.endpoint.runtimeAdapterId
        || actual.endpoint.runtimeInstanceId !== sessionIdentity.endpoint.runtimeInstanceId || view.sessionKey !== sessionIdentity.sessionKey
        || !Array.isArray(items)) throw new Error('The PNG history crossed identity or did not contain real facts');
      const phase = (view.runtime?.complete ?? view.runtime?.incomplete?.facts)?.phase;
      if (phase === 'failed' || phase === 'cancelled') {
        persistenceFailure = 'The PNG run failed or was cancelled; never resend';
        break;
      }
      const count = items.filter(item => item.kind === 'userMessage' && item.text === 'Describe this image.').length;
      if (count > 1) throw new Error('The PNG session contains duplicate original user messages; never resend');
      if (count === 1) {
        if (Date.now() >= persistenceDeadline) break;
        this.pngSession = selected[0];
        return this.pngSession;
      }
      await delay(250);
    } while (Date.now() < diagnosticDeadline);
    const diagnostics = await this.electron.page.evaluate(async sessionHash => {
      const unavailable = { readOutcome: 'unavailable', stages: [] };
      try {
        const bridge = (window as unknown as { electron: { ipcRenderer: { invoke(channel: string, request: unknown): Promise<unknown> } } }).electron.ipcRenderer;
        const reply = await bridge.invoke('hostapi:fetch', {
          requestId: crypto.randomUUID(), path: '/api/openclaw/logs?tailLines=500', method: 'GET', timeoutMs: 8_000,
        }) as { ok?: boolean; data?: { ok?: boolean; status?: number; json?: { content?: string } } };
        if (reply?.ok !== true || reply.data?.ok !== true || reply.data.status !== 200
          || typeof reply.data.json?.content !== 'string') return unavailable;
        const pattern = /\[matcha-chat-stage\] runHash=(sha256:[0-9a-f]{12}|-) sessionHash=(sha256:[0-9a-f]{12}|-) stage=(ack_sent|dispatch_entered|inbound_entered|followup_deferred|followup_adopted|embedded_entered|lane_wait|lane_admitted|model_call_started|agent_started|agent_terminal|dispatch_returned|dispatch_failed|post_dispatch_completed|finalize_entered|finalize_completed|publication_import_entered|publication_import_returned|publication_entered|publication_replacement_wait|publication_owner_wait|publication_returned|admission_entered|admission_ticket_returned|admission_returned|inbound_claim_entered|inbound_claim_returned|before_dispatch_entered|before_dispatch_returned|reply_dispatch_entered|reply_dispatch_returned|resolver_import_entered|resolver_import_returned|workspace_entered|workspace_returned|remote_media_entered|remote_media_returned|media_understanding_entered|media_understanding_returned|session_init_entered|session_init_returned|prepared_reply_entered|prepared_reply_returned|agent_preflight_entered|compaction_entered|compaction_returned|user_commit_entered|user_commit_returned|projection_retry_entered|projection_retry_returned) elapsedMs=([0-9]{1,16}) state=(none|queued|inline|completed|failed|cancelled|unknown|client-retry|retry|reconcile|terminal) agentRunHash=(sha256:[0-9a-f]{12}|-)(?=$|[\s"\\}])/g;
        const stages = Array.from(reply.data.json.content.matchAll(pattern))
          .filter(match => match[2] === sessionHash && Number.isSafeInteger(Number(match[4])))
          .slice(-64).map(match => ({ runHash: match[1], sessionHash: match[2], stage: match[3],
            elapsedMs: Number(match[4]), state: match[5], agentRunHash: match[6] }));
        return { readOutcome: stages.length ? 'observed' : 'unknown', stages };
      } catch { return unavailable; }
    }, `sha256:${createHash('sha256').update(identity.sessionKey.trim()).digest('hex').slice(0, 12)}`)
      .catch(() => ({ readOutcome: 'unavailable', stages: [] }));
    throw new Error(`${persistenceFailure}; nativeStages=${JSON.stringify(diagnostics)}`);
  }

  async waitForSentImage(): Promise<boolean> {
    await this.electron.page.waitForFunction(() => {
      const rows = Array.from(document.querySelectorAll('[data-testid="chat-message-stack"] [data-chat-item-kind="user-message"]'))
        .filter(row => Array.from(row.querySelectorAll('p')).some(text => text.textContent === 'Describe this image.'));
      if (rows.length !== 1) return false;
      const images = rows[0].querySelectorAll<HTMLImageElement>('img:not([alt="user-avatar"])');
      return images.length === 1 && images[0].complete && images[0].naturalWidth > 0 && images[0].naturalHeight > 0
        && !rows[0].querySelector('[data-testid="chat-missing-image-preview"], [data-testid="chat-image-preview-unavailable"]');
    }, undefined, { timeout: 15_000 });
    return true;
  }

  async dropPng(): Promise<void> {
    await this.electron.page.getByTestId('chat-composer-input').evaluate((textarea, base64) => {
      const target = textarea.closest('[data-testid="chat-composer"]');
      if (!target) throw new Error('Chat composer drop target is missing');
      const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], 'e2e-attachment.png', { type: 'image/png' }));
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    }, TINY_PNG_BASE64);
  }
}

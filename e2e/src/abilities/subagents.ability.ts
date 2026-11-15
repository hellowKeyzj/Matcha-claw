import { Ability } from '@serenity-js/core';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readdir, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { repositoryRoot } from '../config/electron.js';
import { UseElectron, type PublicHostApiReply } from './use-electron.ability.js';
import { observeOpenedTextEditor } from './workspace-file-open.ability.js';
import { observeExplorerFileSelection, observeExplorerFolder, rememberExplorerWindows } from './workspace-file-reveal.ability.js';
import { observeWorkspaceOpenPath } from './workspace-open-path.ability.js';

const openClawEndpoint = { kind: 'native-runtime', runtimeAdapterId: 'openclaw', runtimeInstanceId: 'local' } as const;
const nativeEndpoint = { kind: 'native-runtime', runtimeAdapterId: 'matcha-agent', runtimeInstanceId: 'local' } as const;
const forbiddenPublicKey = /^(?:sourcePath|sourceDir|configDir|workspaceDir|skillsDir|configPath|token|secret|session)$/i;
type Roster = { success: true; defaultId: string; agents: { id: string; name?: string; model: string | null; kind: 'agent' | 'system'; sealed: boolean }[] };
type DraftRuntime = 'openclaw' | 'matcha-agent';
type DraftUi = {
  runtimeName: string | null; name: string; description: string; model: string; initialModel: string; workspaceReadOnly: boolean;
  duplicateNames: number; enabled: boolean; tabs: number; selectedAvatar: string | null;
  avatars: { label: string | null; src: string | null }[];
};
type Template = { id: string; name: string; summary?: string; categoryId?: string; files: string[] };
type TemplateCatalog = { categories: { id: string; order?: number }[]; templates: Template[] };
type TemplateUi = {
  runtime: string | null; search: string; category: string; list: boolean; count: string; empty: number;
  categories: { id: string | null; text: string }[];
  cards: { name: string; category: string; summary: string }[];
};
type TemplatePreviewUi = { runtime: string | null; title: string | null; name: string; id: string; summary: string; model: string; nativeModel: number; enabled: boolean };
type AgentDirectoryUi = { runtime: string | null; search: string; list: boolean; grid: boolean; count: string; empty: string[]; cards: { id: string; name: string }[] };
type SkillView = {
  agentId: string; support: { supportType: string; reason?: string }; selectionMode: string;
  explicitSkillKeys: string[]; options: { skillKey: string; displayName: string; selectable: boolean }[];
};
type ToolView = {
  agentId: string; support: { supportType: string }; selectionMode: string;
  toolPolicy: { profile: string; allow: string[]; deny: string[] } | null;
  toolProfiles: { profileKey: string }[]; revision: string;
};
type MatchaToolUi = { basic: AvatarUi['basic']; inherit: string | null; profile: string | null; profiles: (string | null)[]; toolSelectors: number };
type AgentMutationCall = {
  callId: string; module: string; command: string; status: string;
  detail: { endpoint: string; agentId: string | null; outcome: string | null };
};
type AgentMutationResult = {
  callId: string; operationId: string; status: number;
  body: { success: boolean; agent?: { id: string }; view?: { agentId: string } };
};
const personaFileNames = ['AGENTS.md', 'SOUL.md', 'USER.md', 'MEMORY.md'] as const;
type PersonaFile = { name: string; missing: boolean; size: number | null; updatedAtMs: number | null; content: string | null };
type AvatarPresentation = { avatarSeed?: string; avatarStyle?: string };
type AvatarUi = {
  basic: { name: string; description: string; workspace: string; model: string };
  selected: string[]; styles: { label: string | null; selected: boolean }[]; preview: string | null;
  avatars: { label: string | null; src: string | null }[];
};

type PersonaUi = {
  runtime: string | null; title: string; content: string; editors: number;
  files: { name: string; selected: string | null }[];
  basic: { name: string; description: string; workspace: string; model: string };
};

type WorkspaceRenameKind = 'directory-refresh' | 'stale-file';
type WorkspaceTabDragKind = 'tab-drag' | 'tab-fullscreen-drag' | 'tab-fullscreen-drag-cancel' | 'tab-closed-side-drag';
type WorkspaceFileKind = 'csv' | 'html' | 'image' | 'sheet' | 'audio' | 'audio-recovery' | 'code' | 'pdf' | 'video' | 'text' | 'text-reselect' | 'file-reveal' | 'file-open' | 'reader' | 'markdown' | 'identity' | 'agent-switch' | 'tab-overflow' | 'directory-tree' | 'directory-retry' | 'preview-limit' | 'launcher' | 'folder-open' | WorkspaceRenameKind | WorkspaceTabDragKind;
const workspaceFilePurpose = { csv: 'workspace', html: 'workspace-html', image: 'workspace-image', sheet: 'workspace-sheet', audio: 'workspace-audio', 'audio-recovery': 'workspace-audio-recovery', code: 'workspace-code', pdf: 'workspace-pdf', video: 'workspace-video', text: 'workspace-text', 'text-reselect': 'workspace-text-reselect', 'file-reveal': 'workspace-file-reveal', 'file-open': 'workspace-file-open', reader: 'workspace-reader', 'preview-limit': 'workspace-preview-limit', launcher: 'workspace-launcher', 'folder-open': 'workspace-folder-open', markdown: 'workspace-markdown-disclosure', identity: 'workspace-file-identity', 'directory-refresh': 'workspace-directory-refresh', 'directory-tree': 'workspace-directory-tree', 'directory-retry': 'workspace-directory-retry', 'stale-file': 'workspace-stale-file', 'tab-drag': 'workspace-tab-drag', 'tab-fullscreen-drag': 'workspace-tab-fullscreen-drag', 'tab-fullscreen-drag-cancel': 'workspace-tab-fullscreen-drag-cancel', 'tab-closed-side-drag': 'workspace-tab-closed-side-drag', 'agent-switch': 'workspace-agent-switch', 'tab-overflow': 'workspace-tab-overflow' } as const;
export type MatchaAgentSlot = 'primary' | 'peer';
type MatchaLifecycle = {
  purpose: 'basic' | 'tools' | 'avatar' | 'template' | 'session-empty-group' | (typeof workspaceFilePurpose)[WorkspaceFileKind];
  baseline: Awaited<ReturnType<Subagents['draftFacts']>>; displayBefore: Awaited<ReturnType<Subagents['displayConfiguration']>>; callsBefore: string[]; avatarsBefore: Record<string, Record<string, AvatarPresentation>>;
  name: string; editedName: string; description: string; agentId?: string; createCallId?: string; createSubmitted: boolean; deleteSubmitted: boolean;
  observations: Record<string, unknown>[]; workspace?: string; files?: PersonaFile[];
  cleanupMutations?: { calls: AgentMutationCall[]; results: AgentMutationResult[]; fileCalls: AgentMutationCall[] };
};
type WorkspaceDirectoryTreePhase = 'root-ready' | 'folder-expanded' | 'nested-expanded' | 'folder-collapsed' | 'folder-reopened' | 'empty-expanded';
type WorkspaceDirectoryTreeUi = { actedAt: number; paths: { folder: (string | null)[]; nested: (string | null)[]; empty: (string | null)[]; file: (string | null)[] } };
type WorkspaceRenamedFileObservation =
  | { phase: 'rejected'; title: string; description: string; tabs: number; workspaceSelected: string | null }
  | { phase: 'recovered'; textSelector: string };
type WorkspaceFileFixture = { directory: string; file: string; relativePath: string; root: string };
type WorkspaceFileBytes = WorkspaceFileFixture & { bytes: number; sha256: string };
type WorkspacePreviewLimitUi = { openedAt: number; selectedPath: string | null; notice: string; bodyPreviews: number; openExternallyEnabled: boolean; revealEnabled: boolean };
type WorkspaceFileIdentityPhase = 'first-opened' | 'second-opened' | 'first-selected' | 'second-reselected' | 'directory-closed' | 'second-closed';
type WorkspaceAgentSwitchFixture = WorkspaceFileBytes & { agentId: string; source: string };
type WorkspaceAgentSwitchPhase = 'primary-opened' | 'peer-tree' | 'peer-opened' | 'primary-tree' | 'primary-reopened';
type WorkspaceHtmlFixture = WorkspaceFileFixture & { imagePath: string };
type WorkspaceFileAuditPage = { before: string | null; next: string | null; items: { callId: string; command: string; status: string; start: number; end: number | null; detail: unknown }[] };
type WorkspaceCsvUi = { openedAt: number; expandedAt: number | null; folderPaths: (string | null)[]; filePaths: (string | null)[]; headers: string[]; rows: string[][] };
const workspaceDisplayKey = (path: string) => path.replace(/^\\\\\?\\/, '').replaceAll('\\', '/').toLowerCase();
const workspaceHtmlHeading = '工作区网页预览';
const workspaceHtmlParagraph = '同一张工作区图片的两个位置';
const workspaceHtmlCaptions = ['抹茶封面一', '抹茶封面二'];
// 96 × 64 RGB: green left half, yellow right half.
const workspaceImagePng = 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABACAIAAABqVuVZAAAAd0lEQVR42u3QMREAMAgEMFShpZoqoBax0BEbP+QuClJ9T5Q/L0oJEiRIkCBBggQJEiRIkCBBggQJEiRIkCBBggQJEiRIkCBBggQJEiRIkCBBggQJEiRIkCBBggQJEiRIkCBBggQJEiRIkCBBggQJEiRIkCBBeUEL2Zqed3LkTJQAAAAASUVORK5CYII=';

const workspaceWorkbook = {
  库存明细: [['编号', '品名', '在库', '备注'], ...Array.from({ length: 201 }, (_, offset) => {
    const id = offset + 1;
    return [id, `茶品-${String(id).padStart(3, '0')}`, id % 2 === 1, id === 201 ? '补货' : null];
  })],
  库存汇总: [['仓位', '批次', '启用', '说明'], ['冷藏柜', -7, false, '汇总专用'], ['干货柜', 0, true, null]],
};
const workspaceCodeLines = ['{', '  "first": "MATCHA_MARK 茶叶",', '  "count": 2,', '  "second": "抹茶 MATCHA_MARK",', '  "ready": true', '}'];
const workspaceTextSource = [
  '茶室值班记录 🍵', '', '  带两个前导空格\t制表符后保留两个空格  ', '# 这行保留井号，不当标题', '<note>这行保留尖括号</note>',
  ...Array.from({ length: 64 }, (_, index) => `记录 ${String(index + 1).padStart(2, '0')}：茶具已清点`),
  '', '页尾：全部记录已读完。', '',
].join('\r\n');
const workspaceMarkdownSource = [
  '# 茶室收班指南', '', '<details>', '<summary>交接清单</summary>', '',
  '**茶具已经清点。**', '', '- 值班人核对抹茶罐', '- 最后一位关闭茶室', '',
  '</details>', '', '交接内容仅供查阅。', '',
].join('\n');
const agentMutationCommands = new Set([
  'subagents.create', 'subagents.update', 'subagents.delete', 'subagents.description.set', 'subagents.model.set',
  'subagents.skills.set', 'subagentSkills.set', 'subagentTools.set', 'subagents.files.set', 'subagents.package.install',
  'subagents.package.export', 'subagents.package.exportCloud',
]);

function isPublic(value: unknown): boolean {
  if (Array.isArray(value)) return value.every(isPublic);
  if (!value || typeof value !== 'object') return true;
  return Object.entries(value).every(([key, child]) => !forbiddenPublicKey.test(key) && isPublic(child));
}

function responseBody(reply: PublicHostApiReply, status: number, operation: string): unknown {
  if (!isPublic(reply)) throw new Error(`${operation} exposed a forbidden private field`);
  if (!reply.ok) throw new Error(`${operation} did not reach the public Host API: ${reply.error.code}`);
  if (reply.data.status !== status || reply.data.ok !== (status >= 200 && status < 300)) {
    throw new Error(`${operation} requires HTTP ${status}; received ${reply.data.status}. No unavailable branch was accepted.`);
  }
  return reply.data.json;
}

export class Subagents extends Ability {
  private drafts?: {
    name: string; description: string; model: string; baseline: { rosters: Roster[]; routing: unknown; catalogs: unknown[] };
  };
  private readonly draftObservations: Record<string, unknown>[] = [];
  private templates?: {
    catalog: TemplateCatalog; baseline: Awaited<ReturnType<Subagents['draftFacts']>>; language: string;
    labels: Record<string, { name: string; summary?: string }>; categoryLabels: Record<string, string>;
    model: string; target: Template; observations: Record<string, unknown>[];
  };
  private configurationJourney?: {
    baseline: Awaited<ReturnType<Subagents['draftFacts']>>; purpose: 'configuration' | 'avatar' | 'basic'; callsBefore: string[]; modelReferences: string[]; agentId?: string;
    observations: Record<string, unknown>[]; configurations: { agentId: string; skills: SkillView; tools: ToolView }[];
  };

  private persona?: {
    baseline: Awaited<ReturnType<Subagents['draftFacts']>>; callsBefore: string[]; language: string;
    targets: Record<DraftRuntime, { agentId: string; files: PersonaFile[]; contents: Record<string, string> }>;
    observations: Record<string, unknown>[];
  };

  private avatar?: {
    baseline: Record<string, Record<string, AvatarPresentation>>; observations: Record<string, unknown>[];
    created?: Record<string, Record<string, AvatarPresentation>>;
    nativeFiles?: PersonaFile[]; nativeConfiguration?: { display: unknown; skills?: SkillView; tools?: ToolView }; expected?: AvatarPresentation; basic?: AvatarUi['basic'];
  };

  private basic?: {
    avatarsBefore: Record<string, Record<string, AvatarPresentation>>; displayBefore: Awaited<ReturnType<Subagents['displayConfiguration']>>;
    expected?: { name: string; description: string }; created?: { fields: AvatarUi['basic']; avatars: Record<string, Record<string, AvatarPresentation>>; files: PersonaFile[]; display: Awaited<ReturnType<Subagents['displayConfiguration']>>; skills: SkillView; tools: ToolView };
    observations: Record<string, unknown>[];
  };

  private directory?: {
    baseline: Awaited<ReturnType<Subagents['draftFacts']>>; callsBefore: string[]; avatarsBefore: Record<string, Record<string, AvatarPresentation>>;
    displays: Awaited<ReturnType<Subagents['displayConfiguration']>>[]; language: string; countFormat: string; emptyText: string;
    targets: Record<DraftRuntime, { id: string; name: string }>; noMatch: string; observations: Record<string, unknown>[];
  };
  private importRejections?: {
    baseline: Awaited<ReturnType<Subagents['draftFacts']>>; callsBefore: string[]; avatarsBefore: Record<string, Record<string, AvatarPresentation>>;
    displays: unknown[]; filesBefore: { runtime: DraftRuntime; agentId: string; files: PersonaFile[] }[];
    name: string; source: string; language: string; pickerTitle: string; errorFormat: string; inputs: { id: string; path: string; bytes: number; sha256: string; expectedError: string }[];
    selected: string[]; observations: Record<string, unknown>[];
  };
  private matchaTemplate?: { template: Template & { fileContents: Record<string, string> }; observations: Record<string, unknown>[]; basic?: AvatarUi['basic'] };
  private matchaTools?: { created: ToolView; basic: AvatarUi['basic']; avatars: Record<string, Record<string, AvatarPresentation>>; observations: Record<string, unknown>[] };
  private readonly matchaLifecycles: Partial<Record<MatchaAgentSlot, MatchaLifecycle>> = {};
  private get matchaLifecycle() { return this.matchaLifecycles.primary; }
  private workspaceCsv?: WorkspaceFileBytes;
  private workspaceHtml?: WorkspaceHtmlFixture;
  private workspaceImage?: WorkspaceFileBytes;
  private workspaceSheet?: WorkspaceFileBytes;
  private workspaceAudio?: WorkspaceFileBytes;
  private workspaceAudioUrl?: string;
  private workspaceCode?: WorkspaceFileBytes;
  private workspacePdf?: WorkspaceFileBytes;
  private workspacePdfUrl?: string;
  private workspaceVideo?: WorkspaceFileBytes;
  private workspaceVideoUrl?: string;
  private workspaceText?: WorkspaceFileBytes;
  private workspacePreviewLimit?: WorkspaceFileFixture & { bytes: number };
  private workspaceMarkdown?: WorkspaceFileBytes;
  private workspaceIdentity?: { first: WorkspaceFileBytes; second: WorkspaceFileBytes };
  private workspaceAgentSwitch?: {
    fixtures: Record<MatchaAgentSlot, WorkspaceAgentSwitchFixture>;
    primaryPreview?: string; directoryPanel?: string;
  };
  private workspaceDirectoryTree?: WorkspaceFileBytes;
  private workspaceDirectoryRetry?: WorkspaceFileBytes & { displacedAt?: number; restoredAt?: number };
  private workspaceRename?: {
    kind: WorkspaceRenameKind; original: WorkspaceFileBytes; renamed: WorkspaceFileBytes; renamedAt?: number;
    staleAttempt?: { clickedAt: number; observedAt: number; requestedAt: number; receivedAt: number };
  };
  private readonly workspaceCsvViews: Record<string, unknown>[] = [];

  constructor(private readonly electron: UseElectron) { super(); }

  async draftFacts() {
    const rosters = [await this.openClawRoster(), await this.roster({ kind: 'runtime-instance', endpoint: nativeEndpoint }, { kind: 'runtime-instance' })];
    const routing = responseBody(await this.electron.fetchHostApi({ path: '/api/provider-routing', method: 'GET' }), 200, 'Provider routing');
    const chat = (routing as { routing?: { routes?: { capability: string; primary: { accountId: string; modelId: string }; fallbacks: unknown[] }[] } })
      .routing?.routes?.find(route => route.capability === 'chat');
    if (chat?.primary.modelId !== 'personal/gpt-6-luna' || chat.fallbacks.length !== 0) throw new Error('Agent drafts require only the authorized default gpt-6-luna model');
    const catalogs = [];
    for (const endpoint of [openClawEndpoint, nativeEndpoint]) {
      const catalog = responseBody(await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
        id: 'session.management', operationId: 'sessions.list', scope: { kind: 'runtime-instance', endpoint },
        target: { kind: 'runtime-endpoint' }, input: { endpoint },
      } }), 200, 'Native session catalog') as { sessions: unknown[] };
      if (!Array.isArray(catalog.sessions)) throw new Error('Both native session catalogs must be readable before Agent drafts');
      catalogs.push(catalog);
    }
    return { rosters, routing, catalogs };
  }

  async prepareDrafts() {
    if (this.drafts) throw new Error('Agent draft baseline must be captured once');
    const baseline = await this.draftFacts();
    const route = (baseline.routing as { routing: { routes: { capability: string; primary: { accountId: string; modelId: string } }[] } }).routing.routes.find(route => route.capability === 'chat')!;
    const catalog = responseBody(await this.electron.fetchHostApi({ path: '/api/provider-models/selectable?capability=chat', method: 'GET' }), 200, 'Selectable model catalog') as {
      models: { accountId: string; modelId: string; selectionId: string }[];
    };
    const models = catalog.models.filter(model => model.accountId === route.primary.accountId && model.modelId === route.primary.modelId);
    if (models.length !== 1 || !models[0].selectionId) throw new Error('The authorized model must have exactly one selectable account-bound entry');
    const name = `e2e-agent-draft-${randomUUID()}`;
    if (baseline.rosters.some(roster => roster.agents.some(agent => agent.id === name || agent.name === name))) throw new Error('Owned Agent draft identity already exists');
    this.drafts = { name, description: `Agent draft only ${name}\n第二行，不保存。`, model: models[0].selectionId, baseline };
    await this.saveDrafts();
    return { name, description: this.drafts.description, model: this.drafts.model, openclaw: baseline.rosters[0].defaultId, matcha: baseline.rosters[1].defaultId };
  }

  async observeDraft(runtime: DraftRuntime, phase: string, ui: DraftUi): Promise<void> {
    const draft = this.drafts;
    if (!draft) throw new Error('Agent draft baseline is unavailable');
    const images = await this.electron.page.getByRole('dialog', { name: /^(新增Agent|Create Subagent)$/i })
      .locator('button[aria-label^="pick-avatar-"] img').evaluateAll(elements => elements.map(element => {
        const image = element as HTMLImageElement;
        return { src: image.getAttribute('src'), complete: image.complete, width: image.naturalWidth, height: image.naturalHeight, rendering: image.style.imageRendering };
      }));
    const fact = await this.draftFacts();
    const entry = { runtime, phase, ui, images, facts: fact, factsUnchanged: isDeepStrictEqual(fact, draft.baseline),
      imageHashes: images.map(image => createHash('sha256').update(image.src ?? '').digest('hex')) };
    this.draftObservations.push(entry);
    await this.saveDrafts();
    if (!entry.factsUnchanged) throw new Error('Agent create drafts changed a native roster, session catalog or model routing');
    if (ui.runtimeName !== (runtime === 'openclaw' ? 'OpenClaw' : 'Matcha Agent') || ui.tabs !== 0 || !ui.workspaceReadOnly
      || ui.avatars.length !== 15 || images.length !== 15 || new Set(ui.avatars.map(avatar => avatar.label)).size !== 15
      || images.some((image, index) => !image.complete || image.width <= 0 || image.height <= 0 || image.src !== ui.avatars[index].src)) {
      throw new Error('The real runtime-specific create form or its 15 decoded avatar options does not match the UI contract');
    }
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `agent-draft-${runtime}-${phase}.png`) });
  }

  async confirmDraftsUnchanged(): Promise<void> {
    if (!this.drafts) return;
    const final = await this.draftFacts();
    const unchanged = isDeepStrictEqual(final, this.drafts.baseline);
    await this.saveDrafts({ final, finalUnchanged: unchanged });
    if (!unchanged) throw new Error('Agent draft cleanup did not preserve both native rosters, session catalogs and routing');
  }

  private async saveDrafts(extra = {}): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'agent-create-drafts.json'), JSON.stringify({
      ...this.drafts, observations: this.draftObservations, ...extra, agentMutationsSubmitted: 0, modelMessagesSubmitted: 0,
    }, null, 2));
  }

  async prepareTemplates(purpose: 'preview' | 'matcha-application' = 'preview') {
    if (this.templates) throw new Error('Template catalog baseline must be captured once');
    const catalog = responseBody(await this.electron.fetchHostApi({ path: '/api/openclaw/subagent-templates', method: 'GET' }), 200, 'Real template catalog') as TemplateCatalog;
    if (!Array.isArray(catalog.categories) || !Array.isArray(catalog.templates) || !catalog.templates.length
      || new Set(catalog.templates.map(template => template.id)).size !== catalog.templates.length
      || catalog.templates.some(template => !template.id || !template.name || !Array.isArray(template.files) || !template.files.length
        || template.files.some(file => !['AGENTS.md', 'SOUL.md', 'USER.md', 'MEMORY.md'].includes(file)))) throw new Error('A complete nonempty public template catalog is required');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    if (!['en', 'zh', 'ja', 'ru'].includes(language)) throw new Error('The real saved UI language is unavailable');
    const labels = (JSON.parse(await readFile(join(repositoryRoot, `src/plugins/agents/locales/${language}/subagent-templates.json`), 'utf8')) as { templates: Record<string, { name: string; summary?: string }> }).templates;
    const categoryLabels = (JSON.parse(await readFile(join(repositoryRoot, `src/plugins/agents/locales/${language}/subagents.json`), 'utf8')) as { templates: { categories: Record<string, string> } }).templates.categories;
    const baseline = await this.draftFacts();
    const target = catalog.templates.find(template => template.categoryId
      && (purpose === 'preview' || isDeepStrictEqual(template.files, [...personaFileNames])
        && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(template.id)
        && !baseline.rosters[1].agents.some(agent => agent.name === template.name || agent.name === (labels[template.id]?.name ?? template.name)))
      && catalog.templates.filter(candidate => candidate.id.toLowerCase().includes(template.id.toLowerCase())
        || (labels[candidate.id]?.name ?? candidate.name).toLowerCase().includes(template.id.toLowerCase())
        || (labels[candidate.id]?.summary ?? candidate.summary ?? '').toLowerCase().includes(template.id.toLowerCase())).length === 1);
    if (!target?.categoryId) throw new Error('A categorized real template with an unambiguous ID search and no owned-name conflict is required');
    const route = (baseline.routing as { routing: { routes: { capability: string; primary: { accountId: string; modelId: string } }[] } }).routing.routes.find(route => route.capability === 'chat')!;
    const models = (responseBody(await this.electron.fetchHostApi({ path: '/api/provider-models/selectable?capability=chat', method: 'GET' }), 200, 'Selectable model catalog') as {
      models: { accountId: string; modelId: string; selectionId: string }[];
    }).models.filter(model => model.accountId === route.primary.accountId && model.modelId === route.primary.modelId);
    if (models.length !== 1 || !models[0].selectionId) throw new Error('The authorized luna model must be uniquely selectable');
    this.templates = { catalog, baseline, language, labels, categoryLabels, model: models[0].selectionId, target, observations: [] };
    await this.saveTemplates();
    return { id: target.id, category: target.categoryId, categoryCount: catalog.templates.filter(template => template.categoryId === target.categoryId).length,
      total: catalog.templates.length, model: models[0].selectionId, name: labels[target.id]?.name ?? target.name };
  }

  private filteredTemplates(ui: Pick<TemplateUi, 'search' | 'category'>) {
    if (!this.templates) throw new Error('Template baseline is unavailable');
    const { catalog, labels, categoryLabels } = this.templates;
    const search = ui.search.trim().toLocaleLowerCase();
    return catalog.templates.filter(template => (ui.category === 'all' || template.categoryId === ui.category)
      && (!search || `${template.id} ${labels[template.id]?.name ?? template.name} ${labels[template.id]?.summary ?? template.summary ?? ''}`.toLocaleLowerCase().includes(search)))
      .map(template => ({ name: labels[template.id]?.name ?? template.name,
        category: template.categoryId ? categoryLabels[template.categoryId] ?? template.categoryId : (this.templates!.language === 'zh' ? '模板' : 'Template'),
        summary: labels[template.id]?.summary ?? template.summary ?? '' }));
  }

  private templateCatalogMatches(ui: TemplateUi): boolean {
    const expected = this.filteredTemplates(ui);
    return isDeepStrictEqual(ui.cards, expected) && (Number(ui.count.replace(/\D/g, '')) === expected.length)
      && ui.empty === (expected.length === 0 ? 1 : 0);
  }

  async observeTemplates(phase: string, ui: TemplateUi): Promise<void> {
    const state = this.templates;
    if (!state) throw new Error('Template catalog baseline is unavailable');
    const facts = await this.draftFacts();
    const catalog = responseBody(await this.electron.fetchHostApi({ path: '/api/openclaw/subagent-templates', method: 'GET' }), 200, 'Real template catalog') as TemplateCatalog;
    const matches = this.templateCatalogMatches(ui);
    const unchanged = isDeepStrictEqual(catalog, state.catalog) && isDeepStrictEqual(facts, state.baseline);
    state.observations.push({ phase, ui, facts, catalog, matches, unchanged });
    await this.saveTemplates();
    if (!matches || !unchanged) throw new Error('The complete visible template catalog or unchanged native facts differ');
    const counts = new Map<string, number>();
    for (const template of state.catalog.templates) if (template.categoryId) counts.set(template.categoryId, (counts.get(template.categoryId) ?? 0) + 1);
    const categoryKeys = ui.categories.slice(1).map(category => category.id);
    if (ui.categories.length !== counts.size + 1 || new Set(categoryKeys).size !== counts.size || ui.categories[0]?.id !== 'all'
      || Number(ui.categories[0].text.replace(/\D/g, '')) !== state.catalog.templates.length
      || ui.categories.slice(1).some(category => !category.id || Number(category.text.replace(/\D/g, '')) !== counts.get(category.id))) {
      throw new Error('Template category options and their real counts differ');
    }
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `agent-templates-${phase}.png`) });
  }

  async observeTemplatePreview(runtime: DraftRuntime, phase: string, ui: TemplatePreviewUi): Promise<void> {
    const state = this.templates;
    if (!state) throw new Error('Template preview baseline is unavailable');
    const detail = responseBody(await this.electron.fetchHostApi({ path: `/api/openclaw/subagent-templates/${encodeURIComponent(state.target.id)}`, method: 'GET' }), 200, 'Selected template detail') as {
      template: Template & { fileContents: Record<string, string> };
    };
    const facts = await this.draftFacts();
    const name = state.labels[state.target.id]?.name ?? state.target.name;
    const matches = detail.template.id === state.target.id && detail.template.name === state.target.name
      && isDeepStrictEqual(detail.template.files, state.target.files) && ui.id === state.target.id && ui.name === name
      && ui.summary === (state.labels[state.target.id]?.summary ?? state.target.summary ?? '')
      && ui.runtime === (runtime === 'openclaw' ? 'OpenClaw' : 'Matcha Agent') && ui.enabled
      && ui.nativeModel === (runtime === 'matcha-agent' ? 1 : 0)
      && ui.model === (runtime === 'matcha-agent' ? '' : state.model)
      && (ui.title === `加载模板：${name}` || ui.title === `Load Template: ${name}`);
    const unchanged = isDeepStrictEqual(facts, state.baseline);
    state.observations.push({ phase, runtime, ui, detail, facts, matches, unchanged });
    await this.saveTemplates();
    if (!matches || !unchanged) throw new Error('The exact template preview, runtime model control or native facts differ');
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `agent-template-preview-${runtime}-${phase}.png`) });
  }

  async confirmTemplatesUnchanged(): Promise<void> {
    if (!this.templates) return;
    const final = await this.draftFacts();
    const unchanged = isDeepStrictEqual(final, this.templates.baseline);
    await this.saveTemplates({ final, finalUnchanged: unchanged });
    if (!unchanged) throw new Error('Template browsing changed native Agent/session rosters or routing');
  }

  private async saveTemplates(extra = {}): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'agent-template-library.json'), JSON.stringify({
      ...this.templates, ...extra, agentMutationsSubmitted: this.matchaLifecycle?.purpose === 'template'
        ? (await this.mutationCalls()).filter(call => !this.matchaLifecycle!.callsBefore.includes(call.callId)).length : 0, modelMessagesSubmitted: 0,
    }, null, 2));
  }

  private async personaFiles(runtime: DraftRuntime, agentId: string): Promise<PersonaFile[]> {
    const endpoint = runtime === 'openclaw' ? openClawEndpoint : nativeEndpoint;
    return Promise.all(personaFileNames.map(async name => {
      const result = responseBody(await this.electron.fetchHostApi({ path: '/api/subagents/agents', method: 'POST', body: {
        id: 'subagent.management', operationId: 'subagents.files.get', scope: { kind: 'agent', endpoint, agentId },
        target: { kind: 'subagent', subagentId: agentId }, input: { kind: 'filesGet', endpoint, agentId, name },
      } }), 200, `${runtime} ${name} public read`) as { success: boolean; file: PersonaFile };
      if (!result.success || result.file?.name !== name || typeof result.file.missing !== 'boolean'
        || (result.file.content !== null && typeof result.file.content !== 'string')) throw new Error('Persona file read returned the wrong public file identity or content');
      return result.file;
    }));
  }

  async preparePersona() {
    if (this.persona) throw new Error('Persona viewing requires exactly one native baseline');
    const baseline = await this.draftFacts();
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    if (!['en', 'zh', 'ja', 'ru'].includes(language)) throw new Error('The real persona UI language is unavailable');
    const labels = JSON.parse(await readFile(join(repositoryRoot, `src/plugins/agents/locales/${language}/subagents.json`), 'utf8')) as { manage: { emptyFileContent: string } };
    const targets = {} as Record<DraftRuntime, { agentId: string; files: PersonaFile[]; contents: Record<string, string> }>;
    const candidates: { runtime: DraftRuntime; agentId: string; files: PersonaFile[] }[] = [];
    for (const [index, runtime] of (['openclaw', 'matcha-agent'] as const).entries()) {
      const roster = baseline.rosters[index];
      const agents = roster.agents.filter(agent => !agent.sealed && (agent.kind === 'agent' || agent.id === roster.defaultId));
      for (const agent of agents) {
        const files = await this.personaFiles(runtime, agent.id);
        candidates.push({ runtime, agentId: agent.id, files });
        if (runtime === 'matcha-agent' ? agent.id === roster.defaultId : files.some(file => file.content?.trim())) {
          targets[runtime] = { agentId: agent.id, files, contents: Object.fromEntries(files.map(file => [file.name, file.content?.trim() || labels.manage.emptyFileContent])) };
          break;
        }
      }
    }
    this.persona = { baseline, callsBefore: (await this.mutationCalls()).map(call => call.callId), language, targets, observations: [] };
    await this.savePersona({ candidates });
    if (!targets.openclaw || !targets['matcha-agent']) throw new Error('Persona coverage requires an existing editable OpenClaw Agent with real nonempty content and the real Matcha default Agent');
    return { targets };
  }

  async observePersona(runtime: DraftRuntime, phase: string, name: string, ui: PersonaUi): Promise<void> {
    const state = this.persona;
    if (!state) throw new Error('Persona file baseline is unavailable');
    const target = state.targets[runtime];
    const files = await this.personaFiles(runtime, target.agentId);
    const facts = await this.draftFacts();
    const mutations = (await this.mutationCalls()).filter(call => !state.callsBefore.includes(call.callId));
    const dom = await this.electron.page.getByRole('dialog', { name: /^(编辑子Agent|Edit Subagent)$/i })
      .locator('[role="tabpanel"][data-state="active"] article pre').evaluate(element => ({
        content: element.textContent ?? '', editable: (element as HTMLElement).isContentEditable,
      }));
    const matches = ui.runtime === (runtime === 'openclaw' ? 'OpenClaw' : 'Matcha Agent') && ui.title === name
      && ui.content === target.contents[name] && dom.content === target.contents[name] && !dom.editable && ui.editors === 0
      && isDeepStrictEqual(ui.files, personaFileNames.map(file => ({ name: file, selected: file === name ? 'true' : 'false' })));
    const unchanged = isDeepStrictEqual(files, target.files) && isDeepStrictEqual(facts, state.baseline) && mutations.length === 0;
    state.observations.push({ runtime, phase, name, agentId: target.agentId, ui, dom, files, facts, mutations, matches, unchanged });
    await this.savePersona();
    if (!matches || !unchanged) throw new Error('Persona full content, four-file selection, read-only state or unchanged native facts differ');
    if (name === 'AGENTS.md') await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `agent-persona-${runtime}-${phase}.png`) });
  }

  async confirmPersonaUnchanged(): Promise<void> {
    const state = this.persona;
    if (!state) return;
    const final = await this.draftFacts();
    const files = {
      openclaw: await this.personaFiles('openclaw', state.targets.openclaw.agentId),
      'matcha-agent': await this.personaFiles('matcha-agent', state.targets['matcha-agent'].agentId),
    };
    const mutations = (await this.mutationCalls()).filter(call => !state.callsBefore.includes(call.callId));
    const unchanged = isDeepStrictEqual(final, state.baseline) && mutations.length === 0
      && isDeepStrictEqual(files.openclaw, state.targets.openclaw.files) && isDeepStrictEqual(files['matcha-agent'], state.targets['matcha-agent'].files);
    await this.savePersona({ final, finalFiles: files, finalMutations: mutations, finalUnchanged: unchanged });
    if (!unchanged) throw new Error('Persona browsing changed native files, Agent/session directories or routing');
  }

  private async savePersona(extra = {}): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'agent-persona-files.json'), JSON.stringify({
      ...this.persona, ...extra, agentMutationsSubmitted: 0, modelMessagesSubmitted: 0,
    }, null, 2));
  }

  private async openClawRoster(): Promise<Roster> {
    const directory = responseBody(await this.electron.fetchHostApi({ path: '/api/runtime-endpoints/list', method: 'GET' }), 200, 'Runtime endpoint directory') as {
      endpoints: { endpointRef: { kind: string; runtimeAdapterId?: string; runtimeInstanceId?: string }; defaultAgentId: string }[];
    };
    const runtime = directory.endpoints.find(entry => entry.endpointRef.kind === 'native-runtime'
      && entry.endpointRef.runtimeAdapterId === 'openclaw' && entry.endpointRef.runtimeInstanceId === 'local');
    if (!runtime?.defaultAgentId) throw new Error('Slice17 requires the real local OpenClaw management Agent in the public runtime directory');
    return this.roster({ kind: 'agent', endpoint: openClawEndpoint, agentId: runtime.defaultAgentId }, { kind: 'agent', agentId: runtime.defaultAgentId });
  }

  private async roster(scope: unknown, target: unknown): Promise<Roster> {
    const endpoint = (scope as { endpoint: unknown }).endpoint;
    const roster = responseBody(await this.electron.fetchHostApi({ path: '/api/subagents/agents', method: 'POST', body: JSON.stringify({
      id: 'subagent.management', operationId: 'subagents.list', scope, target, input: { kind: 'list', endpoint },
    }) }), 200, 'Subagent roster') as Roster;
    if (roster.success !== true || !Array.isArray(roster.agents) || !roster.agents.some(agent => agent.id === roster.defaultId)) {
      throw new Error('Subagent roster must contain its real default Agent');
    }
    return roster;
  }

  async inspectOpenClawBoundary() {
    const roster = await this.openClawRoster();
    const missingId = `serenity-missing-${randomUUID()}`;
    if (roster.agents.some(agent => agent.id === missingId)) throw new Error('Missing-Agent probe identity collided with the real roster');
    const view = await this.configuration<SkillView>('skills', 'subagentSkills.get', missingId);
    return { ids: roster.agents.map(agent => agent.id), missingAgentId: view.agentId, requestedAgentId: missingId, support: view.support, redacted: true };
  }

  async inspectNativeAndInvalidRequest() {
    const roster = await this.roster({ kind: 'runtime-instance', endpoint: nativeEndpoint }, { kind: 'runtime-instance' });
    const rejected = responseBody(await this.electron.fetchHostApi({ path: '/api/subagents/agents', method: 'POST', body: '{}' }), 503, 'Invalid Subagent request');
    return { nativeRosterReady: true, defaultId: roster.defaultId, rejected, redacted: true };
  }

  async inspectDeletedRoute() {
    const reply = await this.electron.fetchHostApi({ path: '/api/subagents/list', method: 'POST', body: '{}' });
    if (!isPublic(reply) || /(?:[A-Za-z]:[\\/]|token|secret|configDir|workspaceDir|session)/i.test(JSON.stringify(reply))) {
      throw new Error('Deleted Subagent route exposed private details');
    }
    if (reply.ok) throw new Error('The deleted historical Subagent route became reachable');
    return { rejected: true, message: reply.error.message, redacted: true };
  }

  async inspectKnownTemplate() {
    const catalog = responseBody(await this.electron.fetchHostApi({ path: '/api/openclaw/subagent-templates', method: 'GET' }), 200, 'Subagent template catalog') as { templates: { id: string }[] };
    const knownId = catalog.templates[0]?.id;
    if (!knownId) throw new Error('Slice17 requires at least one real public Subagent template');
    const detail = responseBody(await this.electron.fetchHostApi({ path: `/api/openclaw/subagent-templates/${encodeURIComponent(knownId)}`, method: 'GET' }), 200, 'Known Subagent template detail');
    if (!detail || typeof detail !== 'object' || !('template' in detail)
      || !detail.template || typeof detail.template !== 'object' || !('id' in detail.template)
      || detail.template.id !== knownId) throw new Error('Known Subagent template detail must contain the same catalog template.id');
    return { knownId, detailId: detail.template.id, redacted: true };
  }

  private async mutationCalls(): Promise<AgentMutationCall[]> {
    const catalog = responseBody(await this.electron.fetchHostApi({ path: '/api/calls/list', method: 'POST', body: { module: 'subagents', limit: 200 } }), 200, 'Agent mutation calls') as { items: AgentMutationCall[] };
    if (!Array.isArray(catalog.items)) throw new Error('The public Agent call catalog must be readable');
    const calls = catalog.items.filter(call => agentMutationCommands.has(call.command));
    if (calls.some(call => call.module !== 'subagents' || !/^[a-f0-9]{32}$/.test(call.callId) || !call.detail)) throw new Error('An Agent mutation call has invalid public identity');
    return calls;
  }

  async rememberRoster(purpose: 'configuration' | 'avatar' | 'basic' = 'configuration'): Promise<string[]> {
    if (this.configurationJourney) throw new Error('The Agent configuration journey must have one native baseline');
    const baseline = await this.draftFacts();
    const routing = baseline.routing as { routing: { routes: { capability: string; primary: { accountId: string; modelId: string } }[] } };
    const route = routing.routing.routes.find(route => route.capability === 'chat')!;
    const models = (responseBody(await this.electron.fetchHostApi({ path: '/api/provider-models/selectable?capability=chat', method: 'GET' }), 200, 'Authorized Agent model') as {
      models: { accountId: string; modelId: string; modelReferences: string[] }[];
    }).models.filter(model => model.accountId === route.primary.accountId && model.modelId === route.primary.modelId);
    if (models.length !== 1 || !models[0].modelReferences.length) throw new Error('The authorized Agent model requires its real native references');
    this.configurationJourney = { baseline, purpose, callsBefore: (await this.mutationCalls()).map(call => call.callId), modelReferences: models[0].modelReferences, observations: [], configurations: [] };
    await this.saveConfigurationJourney();
    if (purpose === 'avatar') {
      this.avatar = { baseline: await this.avatarPresentations(), observations: [] };
      await this.saveAvatar();
    }
    if (purpose === 'basic') {
      this.basic = { avatarsBefore: await this.avatarPresentations(), displayBefore: await this.displayConfiguration('openclaw', baseline.rosters[0].defaultId), observations: [] };
      await this.saveBasic();
    }
    return baseline.rosters[0].agents.map(agent => agent.id);
  }

  async observeConfigurationJourney(agentId: string, phase: string, name?: string): Promise<void> {
    const state = this.configurationJourney;
    if (!state || state.baseline.rosters[0].agents.some(agent => agent.id === agentId) || (state.agentId && state.agentId !== agentId)) {
      throw new Error('Only this journey’s new native Agent may be observed or removed');
    }
    state.agentId = agentId;
    const facts = await this.draftFacts();
    const calls = (await this.mutationCalls()).filter(call => !state.callsBefore.includes(call.callId));
    const results: AgentMutationResult[] = [];
    for (const call of calls) {
      const result = responseBody(await this.electron.fetchHostApi({ path: '/api/subagents/results', method: 'POST', body: {
        callId: call.callId, operationId: call.command, endpoint: openClawEndpoint,
        ...(call.command === 'subagents.create' ? {} : { agentId }),
      } }), 200, 'Exact Agent mutation result') as AgentMutationResult;
      results.push(result);
    }
    const deleted = phase === 'deleted';
    const owned = facts.rosters[0].agents.filter(agent => agent.id === agentId);
    const otherFacts = { ...facts, rosters: [{ ...facts.rosters[0], agents: facts.rosters[0].agents.filter(agent => agent.id !== agentId) }, facts.rosters[1]] };
    const expectedCommands = state.purpose === 'basic'
      ? (deleted ? ['subagents.create', 'subagents.update', 'subagents.description.set', 'subagents.delete']
        : phase === 'created' || phase === 'basic-created' ? ['subagents.create'] : ['subagents.create', 'subagents.update', 'subagents.description.set'])
      : state.purpose === 'avatar'
        ? (deleted ? ['subagents.create', 'subagents.delete'] : ['subagents.create'])
        : deleted ? ['subagents.create', 'subagentSkills.set', 'subagentTools.set', 'subagentSkills.set', 'subagentTools.set', 'subagents.delete']
          : phase === 'restored' ? ['subagents.create', 'subagentSkills.set', 'subagentTools.set', 'subagentSkills.set', 'subagentTools.set']
            : phase === 'created' ? ['subagents.create'] : ['subagents.create', 'subagentSkills.set', 'subagentTools.set'];
    const expectedOutcomes: Record<string, string> = {
      'subagents.create': 'created', 'subagents.delete': 'deleted', 'subagents.update': 'updated', 'subagents.description.set': 'configurationApplied',
      'subagentSkills.set': 'skillConfigurationUpdated', 'subagentTools.set': 'toolConfigurationUpdated',
    };
    const commandsMatch = isDeepStrictEqual(calls.map(call => call.command).sort(), expectedCommands.sort());
    const receiptsMatch = calls.every((call, index) => call.status === 'succeeded' && call.detail.endpoint === 'openclaw:local'
      && call.detail.agentId === agentId && call.detail.outcome === expectedOutcomes[call.command]
      && results[index].callId === call.callId && results[index].operationId === call.command && results[index].status === 200
      && results[index].body.success === true && (call.command === 'subagents.description.set'
        || (results[index].body.agent?.id ?? results[index].body.view?.agentId) === agentId));
    const nativeIdentityMatches = deleted ? owned.length === 0 : owned.length === 1 && owned[0].name === name
      && state.modelReferences.includes(owned[0].model ?? '');
    const otherFactsUnchanged = isDeepStrictEqual(otherFacts, state.baseline);
    state.observations.push({ phase, agentId, name, facts, calls, results, commandsMatch, receiptsMatch, nativeIdentityMatches, otherFactsUnchanged });
    await this.saveConfigurationJourney();
    if (!commandsMatch || !receiptsMatch || !nativeIdentityMatches || !otherFactsUnchanged) {
      throw new Error('Agent creation/configuration/deletion lacks exact successful same-call native results or changed unrelated native facts');
    }
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `agent-${state.purpose}-${phase}.png`) });
  }

  private async saveConfigurationJourney(extra = {}): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, `agent-${this.configurationJourney?.purpose ?? 'configuration'}-journey.json`), JSON.stringify({
      ...this.configurationJourney, ...extra, modelMessagesSubmitted: 0,
    }, null, 2));
  }

  async confirmConfigurationJourney(): Promise<void> {
    if (!this.configurationJourney) return;
    const final = await this.draftFacts();
    const unchanged = isDeepStrictEqual(final, this.configurationJourney.baseline);
    await this.saveConfigurationJourney({ final, finalUnchanged: unchanged });
    if (!unchanged) throw new Error('The Agent configuration journey did not restore both native Agent/session directories and routing');
  }

  async findCreatedAgent(name: string, previousIds: string[]): Promise<string | undefined> {
    const state = this.configurationJourney;
    if (!state) throw new Error('Unconfirmed Agent recovery requires the original call baseline');
    const matches = (await this.openClawRoster()).agents.filter(agent => agent.name === name);
    const calls = (await this.mutationCalls()).filter(call => !state.callsBefore.includes(call.callId) && call.command === 'subagents.create');
    if (matches.length === 0 && calls.length === 0) return undefined;
    if (matches.length !== 1 || previousIds.includes(matches[0].id) || calls.length !== 1 || calls[0].detail.agentId !== matches[0].id
      || calls[0].detail.endpoint !== 'openclaw:local' || !['created', 'workspaceInitializationFailed'].includes(calls[0].detail.outcome ?? '')) {
      throw new Error('Owned Subagent creation is unconfirmed; refusing a resend or roster-only cleanup');
    }
    const result = responseBody(await this.electron.fetchHostApi({ path: '/api/subagents/results', method: 'POST', body: {
      callId: calls[0].callId, operationId: 'subagents.create', endpoint: openClawEndpoint,
    } }), 200, 'Unconfirmed Agent same-call recovery') as AgentMutationResult;
    state.observations.push({ phase: 'reconciled-create', name, calls, result });
    await this.saveConfigurationJourney();
    if (result.callId !== calls[0].callId || result.operationId !== 'subagents.create' || result.body.agent?.id !== matches[0].id
      || !((calls[0].status === 'succeeded' && result.status === 200 && result.body.success)
        || (calls[0].status === 'failed' && result.status === 503 && !result.body.success))) throw new Error('The same-call result does not prove the owned native Agent identity');
    return matches[0].id;
  }

  private async avatarPresentations(): Promise<Record<string, Record<string, AvatarPresentation>>> {
    return this.electron.page.evaluate(() => Object.fromEntries(Object.keys(localStorage)
      .filter(key => key.startsWith('matchaclaw-subagent-avatar-presentations:')).sort()
      .map(key => [key, JSON.parse(localStorage.getItem(key)!)])));
  }

  async observeMatchaAvatar(phase: string, ui?: AvatarUi): Promise<void> {
    const lifecycle = this.matchaLifecycle;
    if (!lifecycle?.agentId || lifecycle.purpose !== 'avatar') throw new Error('Matcha avatar requires this journey’s confirmed Agent');
    if (phase === 'saved' || phase === 'reloaded') await this.observeMatchaLifecycle(phase, ui?.basic);
    await this.observeAvatar(lifecycle.agentId, phase, ui, 'matcha-agent');
  }

  async observeAvatar(agentId: string, phase: string, ui?: AvatarUi, runtime: DraftRuntime = 'openclaw'): Promise<void> {
    const state = this.avatar;
    const journey = runtime === 'openclaw' ? this.configurationJourney : this.matchaLifecycle;
    if (!state || !journey || journey.purpose !== 'avatar' || journey.agentId !== agentId) throw new Error('Avatar observation requires this journey’s confirmed new Agent');
    const storage = await this.avatarPresentations();
    const files = await this.personaFiles(runtime, agentId);
    const nativeConfiguration = runtime === 'matcha-agent'
      ? { display: await this.displayConfiguration(runtime, journey.baseline.rosters[1].defaultId) }
      : {
        display: await this.displayConfiguration(runtime, journey.baseline.rosters[0].defaultId),
        skills: await this.configuration<SkillView>('skills', 'subagentSkills.get', agentId),
        tools: await this.configuration<ToolView>('tools', 'subagentTools.get', agentId),
      };
    const keys = Object.keys(storage).filter(key => storage[key][agentId]);
    if (keys.length !== 1) throw new Error('The owned Agent must have exactly one runtime-scoped stored avatar presentation');
    const key = keys[0];
    const scope = JSON.parse(key.slice('matchaclaw-subagent-avatar-presentations:'.length)) as { kind: string; agentId?: string; endpoint: { runtimeAdapterId: string; runtimeInstanceId: string } };
    const scoped = (runtime === 'openclaw' ? scope.kind === 'agent' && scope.agentId === journey.baseline.rosters[0].defaultId : scope.kind === 'runtime-instance')
      && scope.endpoint.runtimeAdapterId === runtime && scope.endpoint.runtimeInstanceId === 'local';
    if (phase === 'created') {
      state.created = storage;
      state.nativeFiles = files;
      state.nativeConfiguration = nativeConfiguration;
    }
    let images: { src: string | null; complete: boolean; width: number; height: number; rendering: string }[] = [];
    if (ui) {
      images = await this.electron.page.getByRole('dialog', { name: /^(编辑子Agent|Edit Subagent)$/i })
        .locator('button[aria-label^="pick-avatar-"] img').evaluateAll(elements => elements.map(element => {
          const image = element as HTMLImageElement;
          return { src: image.getAttribute('src'), complete: image.complete, width: image.naturalWidth, height: image.naturalHeight, rendering: image.style.imageRendering };
        }));
      if (phase === 'initial') state.basic = ui.basic;
      if (phase === 'draft-selected') {
        const selected = ui.selected[0];
        const style = ui.styles.filter(option => option.selected)[0]?.label?.replace('avatar-style-', '');
        if (ui.selected.length !== 1 || !selected?.startsWith('pick-avatar-picker:') || !selected.endsWith(':page:1:option:4') || style !== 'botttsNeutral') {
          throw new Error('Avatar draft must select the intended non-first option, new batch and neutral style');
        }
        state.expected = { avatarSeed: selected.slice('pick-avatar-'.length), avatarStyle: style };
      }
    }
    const expectedStorage = JSON.parse(JSON.stringify(state.created)) as Record<string, Record<string, AvatarPresentation>>;
    const persisted = ['saved', 'reopened', 'reloaded'].includes(phase);
    if (persisted) {
      if (!state.expected) throw new Error('The exact owned avatar draft was not recorded before saving');
      expectedStorage[key][agentId] = state.expected;
    }
    const otherStorage = Object.fromEntries(Object.entries(storage).flatMap(([storageKey, entries]) => {
      const other = Object.fromEntries(Object.entries(entries).filter(([id]) => id !== agentId));
      return Object.keys(other).length ? [[storageKey, other]] : [];
    }));
    const baselineOtherStorage = Object.fromEntries(Object.entries(state.baseline).filter(([, entries]) => Object.keys(entries).length));
    const storageMatches = isDeepStrictEqual(storage, expectedStorage) && isDeepStrictEqual(otherStorage, baselineOtherStorage);
    const nativeFilesUnchanged = isDeepStrictEqual(files, state.nativeFiles);
    const nativeConfigurationUnchanged = isDeepStrictEqual(nativeConfiguration, state.nativeConfiguration);
    let previewMatches = !ui;
    if (ui && persisted && state.expected?.avatarSeed) {
      const reference = this.electron.page.getByRole('dialog', { name: /^(编辑子Agent|Edit Subagent)$/i })
        .getByRole('button', { name: `pick-avatar-${state.expected.avatarSeed}`, exact: true });
      previewMatches = await reference.count() === 1 && await reference.locator('img').getAttribute('src') === ui.preview;
    }
    const cardImage = await this.electron.page.getByTestId(`agent-avatar-${agentId}`).locator('img').evaluate(element => {
      const image = element as HTMLImageElement;
      return { src: image.getAttribute('src'), complete: image.complete, width: image.naturalWidth, height: image.naturalHeight, rendering: image.style.imageRendering };
    });
    const storedStyle = storage[key][agentId].avatarStyle;
    const cardMatches = cardImage.complete && cardImage.width > 0 && cardImage.height > 0
      && cardImage.rendering === (storedStyle === 'pixelArt' ? 'pixelated' : 'auto')
      && (!ui || !persisted || cardImage.src === ui.preview);
    const style = phase === 'initial' ? 'pixelArt' : phase === 'bottts' ? 'bottts' : 'botttsNeutral';
    const batch = phase === 'initial' || phase === 'bottts' ? 0 : 1;
    const uiMatches = !ui || (ui.avatars.length === 12 && images.length === 12 && new Set(ui.avatars.map(option => option.label)).size === 12
      && ui.avatars.every((option, index) => option.label === `pick-avatar-picker:${ui.basic.name}:page:${batch}:option:${index}`)
      && isDeepStrictEqual(ui.basic, state.basic) && ui.styles.filter(option => option.selected).length === 1
      && ui.styles.find(option => option.selected)?.label === `avatar-style-${style}`
      && images.every((image, index) => image.complete && image.width > 0 && image.height > 0 && image.src === ui.avatars[index].src
        && image.rendering === (ui.styles.find(option => option.selected)?.label === 'avatar-style-pixelArt' ? 'pixelated' : 'auto'))
      && (!persisted || (previewMatches && ui.selected.length === 1 && ui.selected[0] === `pick-avatar-${state.expected?.avatarSeed}`
        && ui.styles.find(option => option.selected)?.label === `avatar-style-${state.expected?.avatarStyle}`)));
    state.observations.push({ phase, agentId, storage, expectedStorage, files, nativeConfiguration, ui, images, cardImage, cardMatches, scoped, storageMatches, nativeFilesUnchanged, nativeConfigurationUnchanged, previewMatches, uiMatches });
    await this.saveAvatar();
    if (!scoped || !storageMatches || !nativeFilesUnchanged || !nativeConfigurationUnchanged || !uiMatches || !cardMatches) throw new Error('Owned avatar draft/persistence, decoded options/card, runtime scope, basic fields or native files/configuration differ');
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `${runtime === 'matcha-agent' ? 'matcha-agent' : 'agent'}-avatar-${phase}.png`) });
  }

  async confirmAvatarRestored(): Promise<void> {
    if (!this.avatar) return;
    const final = await this.avatarPresentations();
    const unchanged = isDeepStrictEqual(final, this.avatar.baseline);
    await this.saveAvatar({ final, finalUnchanged: unchanged });
    if (!unchanged) throw new Error('Deleting the owned Agent did not restore both runtime-scoped avatar stores');
  }

  private async saveAvatar(extra = {}): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, this.matchaLifecycle?.purpose === 'avatar' ? 'matcha-agent-avatar-persistence.json' : 'agent-avatar-persistence.json'), JSON.stringify({
      ...this.avatar, ...extra, modelMessagesSubmitted: 0,
    }, null, 2));
  }

  private async saveBasic(extra = {}): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'agent-basic-persistence.json'), JSON.stringify({ ...this.basic, ...extra, modelMessagesSubmitted: 0 }, null, 2));
  }

  async observeBasic(agentId: string, phase: 'created' | 'saved' | 'reloaded', fields: AvatarUi['basic']) {
    const state = this.basic;
    const journey = this.configurationJourney;
    if (!state || !journey || journey.purpose !== 'basic' || journey.agentId !== agentId) throw new Error('Basic-info observation requires only this journey’s confirmed new Agent');
    const files = await this.personaFiles('openclaw', agentId);
    const display = await this.displayConfiguration('openclaw', journey.baseline.rosters[0].defaultId);
    const avatars = await this.avatarPresentations();
    const skills = await this.configuration<SkillView>('skills', 'subagentSkills.get', agentId);
    const tools = await this.configuration<ToolView>('tools', 'subagentTools.get', agentId);
    if (phase === 'created') {
      state.created = { fields, files, display, avatars, skills, tools };
      state.expected = { name: `${fields.name}-edited`, description: `独立 OpenClaw Agent ${fields.name}\n第二行：名称简介保存后保持。` };
    }
    if (!state.created || !state.expected) throw new Error('The exact basic-info draft must be recorded before saving');
    const expectedFields = phase === 'created' ? state.created.fields : { ...state.created.fields, ...state.expected };
    const expectedDisplay = phase === 'created' ? state.created.display : { ...state.created.display,
      agents: state.created.display.agents.map(agent => agent.id === agentId ? { ...agent, description: state.expected!.description } : agent),
    };
    const otherDisplay = { ...display, agents: display.agents.filter(agent => agent.id !== agentId) };
    const selection = (view: SkillView | ToolView) => Object.fromEntries(Object.entries(view).filter(([key]) => key !== 'revision'));
    const matches = isDeepStrictEqual(fields, expectedFields) && isDeepStrictEqual(display, expectedDisplay)
      && isDeepStrictEqual(otherDisplay, state.displayBefore) && isDeepStrictEqual(files, state.created.files)
      && isDeepStrictEqual(avatars, state.created.avatars) && isDeepStrictEqual(selection(skills), selection(state.created.skills))
      && isDeepStrictEqual(selection(tools), selection(state.created.tools));
    state.observations.push({ phase, agentId, fields, files, display, avatars, skills, tools, expectedFields, matches });
    await this.saveBasic();
    if (!matches) throw new Error('Agent basic-info persistence changed unrelated native files, model, workspace, skills, tools or avatar presentation');
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `agent-basic-fields-${phase}.png`) });
    return state.expected;
  }

  async reconcileBasicName(agentId: string): Promise<string> {
    const journey = this.configurationJourney;
    if (!journey || journey.purpose !== 'basic' || journey.agentId !== agentId) throw new Error('Basic-info cleanup requires the exact originally confirmed Agent');
    const calls = (await this.mutationCalls()).filter(call => !journey.callsBefore.includes(call.callId));
    const results: AgentMutationResult[] = [];
    for (const call of calls) {
      if (!['succeeded', 'failed', 'rejected'].includes(call.status) || call.detail.endpoint !== 'openclaw:local' || call.detail.agentId !== agentId) {
        throw new Error('Basic-info mutation is unresolved; refusing deletion or a save resend');
      }
      const result = responseBody(await this.electron.fetchHostApi({ path: '/api/subagents/results', method: 'POST', body: {
        callId: call.callId, operationId: call.command, endpoint: openClawEndpoint, ...(call.command === 'subagents.create' ? {} : { agentId }),
      } }), 200, 'Basic-info same-call cleanup reconciliation') as AgentMutationResult;
      results.push(result);
      if (result.callId !== call.callId || result.operationId !== call.command || (call.status === 'succeeded' ? result.status !== 200 || !result.body.success : result.body.success !== false)) {
        throw new Error('Basic-info same-call result is unresolved; refusing deletion');
      }
    }
    const agent = (await this.openClawRoster()).agents.find(agent => agent.id === agentId);
    if (!agent?.name) throw new Error('The confirmed basic-info Agent no longer has a readable native name');
    this.basic!.observations.push({ phase: 'cleanup-reconciled', agentId, name: agent.name, calls, results });
    await this.saveBasic();
    return agent.name;
  }

  async confirmBasicRestored(): Promise<void> {
    const state = this.basic;
    const journey = this.configurationJourney;
    if (!state || !journey) return;
    const display = await this.displayConfiguration('openclaw', journey.baseline.rosters[0].defaultId);
    const avatars = await this.avatarPresentations();
    const unchanged = isDeepStrictEqual(display, state.displayBefore) && isDeepStrictEqual(avatars, state.avatarsBefore);
    await this.saveBasic({ finalDisplay: display, finalAvatars: avatars, finalUnchanged: unchanged });
    if (!unchanged) throw new Error('Agent basic-info journey did not restore original native configuration and avatar stores');
  }

  private async displayConfiguration(runtime: DraftRuntime, defaultId: string): Promise<{ success: boolean; agents: { id: string; description: string | null; model: unknown }[] }> {
    const endpoint = runtime === 'openclaw' ? openClawEndpoint : nativeEndpoint;
    return responseBody(await this.electron.fetchHostApi({ path: '/api/subagents/agents', method: 'POST', body: {
      id: 'subagent.management', operationId: 'subagents.displayConfig.get',
      scope: runtime === 'openclaw' ? { kind: 'agent', endpoint, agentId: defaultId } : { kind: 'runtime-instance', endpoint },
      target: runtime === 'openclaw' ? { kind: 'agent', agentId: defaultId } : { kind: 'runtime-instance' },
      input: { kind: 'displayConfiguration', endpoint },
    } }), 200, `${runtime} native display configuration`) as { success: boolean; agents: { id: string; description: string | null; model: unknown }[] };
  }

  async prepareMatchaLifecycle(purpose: MatchaLifecycle['purpose'] = 'basic', slot: MatchaAgentSlot = 'primary') {
    if (this.matchaLifecycles[slot] || (slot === 'peer' && (purpose !== 'workspace-agent-switch'
      || this.matchaLifecycle?.purpose !== purpose || !this.matchaLifecycle.workspace || this.matchaLifecycle.deleteSubmitted))) {
      throw new Error('Each Matcha lifecycle must be prepared once; the workspace peer requires the confirmed primary');
    }
    const baseline = await this.draftFacts();
    const name = purpose === 'template' ? this.templates!.target.name : `e2e-matcha-agent-${randomUUID()}`;
    const editedName = purpose === 'template' ? this.templates!.labels[this.templates!.target.id]?.name ?? name : `${name}-edited`;
    const state: MatchaLifecycle = {
      purpose, baseline, displayBefore: await this.displayConfiguration('matcha-agent', baseline.rosters[1].defaultId),
      callsBefore: (await this.mutationCalls()).map(call => call.callId), avatarsBefore: await this.avatarPresentations(),
      name, editedName, description: `独立 Matcha Agent ${name}\n第二行：保存与重载后保持。`,
      createSubmitted: false, deleteSubmitted: false, observations: [],
    };
    this.matchaLifecycles[slot] = state;
    await this.saveMatchaLifecycle({}, slot);
    if (purpose === 'avatar') this.avatar = { baseline: state.avatarsBefore, observations: [] };
    return { name: purpose === 'template' ? editedName : name, editedName: state.editedName, description: state.description };
  }

  async submitMatchaCreate(slot: MatchaAgentSlot = 'primary'): Promise<void> {
    const state = this.matchaLifecycles[slot];
    if (!state || state.createSubmitted) throw new Error('The Matcha Agent create may be submitted only once');
    state.createSubmitted = true;
    await this.saveMatchaLifecycle({}, slot);
  }

  async confirmMatchaAgent(id?: string, slot: MatchaAgentSlot = 'primary'): Promise<string | undefined> {
    const state = this.matchaLifecycles[slot];
    if (!state?.createSubmitted) return;
    const facts = await this.draftFacts();
    const matches = facts.rosters[1].agents.filter(agent => agent.name === state.name || agent.name === state.editedName);
    const calls = (await this.mutationCalls()).filter(call => !state.callsBefore.includes(call.callId) && call.command === 'subagents.create'
      && call.callId !== this.matchaLifecycles[slot === 'primary' ? 'peer' : 'primary']?.createCallId);
    if (!id && matches.length === 0 && calls.length === 0) return;
    if (matches.length !== 1 || (id && matches[0].id !== id) || state.baseline.rosters[1].agents.some(agent => agent.id === matches[0].id)
      || calls.length !== 1 || calls[0].detail.endpoint !== 'matcha-agent:local' || calls[0].detail.agentId !== matches[0].id) {
      throw new Error('Matcha create identity is unconfirmed; refusing a resend or name-only cleanup');
    }
    const result = responseBody(await this.electron.fetchHostApi({ path: '/api/subagents/results', method: 'POST', body: {
      callId: calls[0].callId, operationId: 'subagents.create', endpoint: nativeEndpoint,
    } }), 200, 'Matcha Agent same-call create result') as AgentMutationResult;
    state.observations.push({ phase: 'confirmed-create', facts, calls, result });
    await this.saveMatchaLifecycle({}, slot);
    if (!/^[a-f0-9-]{36}$/.test(matches[0].id) || result.callId !== calls[0].callId || result.operationId !== 'subagents.create'
      || result.body.agent?.id !== matches[0].id || !((calls[0].status === 'succeeded' && result.status === 200 && result.body.success)
        || (calls[0].status === 'failed' && result.status === 503 && !result.body.success && calls[0].detail.outcome === 'workspaceInitializationFailed'))) {
      throw new Error('The exact Matcha create result does not prove the newly owned Agent');
    }
    state.agentId = matches[0].id;
    state.createCallId = calls[0].callId;
    await this.saveMatchaLifecycle({}, slot);
    return state.agentId;
  }

  async submitMatchaDelete(agentId: string, slot: MatchaAgentSlot = 'primary'): Promise<void> {
    const state = this.matchaLifecycles[slot];
    if (!state || state.agentId !== agentId || state.deleteSubmitted) throw new Error('Only this lifecycle’s confirmed Matcha Agent may be deleted once');
    state.deleteSubmitted = true;
    await this.saveMatchaLifecycle({}, slot);
  }

  async observeMatchaLifecycle(phase: 'created' | 'saved' | 'reloaded' | 'deleted' | 'configured' | 'restored', ui?: AvatarUi['basic'], slot: MatchaAgentSlot = 'primary'): Promise<void> {
    const state = this.matchaLifecycles[slot];
    if (!state?.agentId) throw new Error('Matcha lifecycle requires the exact confirmed Agent identity');
    const agentId = state.agentId;
    const facts = await this.draftFacts();
    const allCalls = (await this.mutationCalls()).filter(call => !state.callsBefore.includes(call.callId));
    const ownCalls = state.purpose === 'workspace-agent-switch'
      ? allCalls.filter(call => call.detail.endpoint === 'matcha-agent:local' && call.detail.agentId === agentId)
      : allCalls;
    const fileCalls = state.purpose === 'template' ? ownCalls.filter(call => call.command === 'subagents.files.set') : [];
    const calls = state.purpose === 'template' ? ownCalls.filter(call => call.command !== 'subagents.files.set') : ownCalls;
    const results: AgentMutationResult[] = [];
    for (const call of calls) results.push(responseBody(await this.electron.fetchHostApi({ path: '/api/subagents/results', method: 'POST', body: {
      callId: call.callId, operationId: call.command, endpoint: nativeEndpoint, ...(call.command === 'subagents.create' ? {} : { agentId }),
    } }), 200, 'Matcha exact mutation result') as AgentMutationResult);
    const deleted = phase === 'deleted';
    const createAndDeleteOnly = state.purpose === 'avatar' || state.purpose === 'session-empty-group'
      || Object.values(workspaceFilePurpose).some(purpose => purpose === state.purpose);
    const expected = state.purpose === 'template' ? ['subagents.create', ...(state.name === state.editedName ? [] : ['subagents.update']), ...(deleted ? ['subagents.delete'] : [])] : createAndDeleteOnly ? (deleted ? ['subagents.create', 'subagents.delete'] : ['subagents.create']) : state.purpose === 'tools'
      ? (phase === 'created' ? ['subagents.create'] : deleted ? ['subagents.create', 'subagentTools.set', 'subagentTools.set', 'subagents.delete']
        : phase === 'restored' ? ['subagents.create', 'subagentTools.set', 'subagentTools.set'] : ['subagents.create', 'subagentTools.set'])
      : phase === 'created' ? ['subagents.create']
        : deleted ? ['subagents.create', 'subagents.update', 'subagents.description.set', 'subagents.delete']
          : ['subagents.create', 'subagents.update', 'subagents.description.set'];
    const cleanup = deleted && (state.purpose === 'tools' || state.purpose === 'template') ? state.cleanupMutations : undefined;
    const commandsMatch = deleted && (state.purpose === 'tools' || state.purpose === 'template')
      ? !!cleanup && calls.length === cleanup.calls.length + 1 && calls.filter(call => call.command === 'subagents.delete').length === 1
        && isDeepStrictEqual(calls.filter(call => call.command !== 'subagents.delete'), cleanup.calls)
      : isDeepStrictEqual(calls.map(call => call.command).sort(), expected.sort());
    const outcomes: Record<string, string> = { 'subagents.create': 'created', 'subagents.update': 'updated', 'subagents.description.set': 'configurationApplied', 'subagents.delete': 'deleted', 'subagentTools.set': 'toolConfigurationUpdated' };
    const receiptsMatch = calls.every((call, index) => {
      if (cleanup && call.command !== 'subagents.delete') {
        const original = cleanup.calls.findIndex(value => value.callId === call.callId);
        return original !== -1 && isDeepStrictEqual(call, cleanup.calls[original]) && isDeepStrictEqual(results[index], cleanup.results[original]);
      }
      return call.status === 'succeeded' && call.detail.endpoint === 'matcha-agent:local'
        && call.detail.agentId === agentId && call.detail.outcome === outcomes[call.command] && results[index].callId === call.callId
        && results[index].operationId === call.command && results[index].status === 200 && results[index].body.success
        && (call.command === 'subagents.description.set' || (results[index].body.agent?.id ?? results[index].body.view?.agentId) === agentId);
    });
    const fileCallsMatch = state.purpose !== 'template' || (deleted
      ? !!cleanup && isDeepStrictEqual(fileCalls, cleanup.fileCalls)
      : fileCalls.length === 4 && fileCalls.every(call => call.status === 'succeeded' && call.detail.endpoint === 'matcha-agent:local'
        && call.detail.agentId === agentId && call.detail.outcome === 'fileReturned'));
    const owned = facts.rosters[1].agents.filter(agent => agent.id === agentId);
    const otherFacts = { ...facts, rosters: [facts.rosters[0], { ...facts.rosters[1], agents: facts.rosters[1].agents.filter(agent => agent.id !== agentId) }] };
    const unchanged = isDeepStrictEqual(otherFacts, state.baseline);
    const expectedName = state.purpose === 'template' ? state.editedName : phase === 'created' || state.purpose !== 'basic' ? state.name : state.editedName;
    const expectedDescription = phase === 'created' || state.purpose !== 'basic' ? null : state.description;
    const nativeIdentityMatches = deleted ? owned.length === 0 : owned.length === 1 && owned[0].name === expectedName && owned[0].model === null;
    const display = await this.displayConfiguration('matcha-agent', facts.rosters[1].defaultId);
    const config = display.agents.filter(agent => agent.id === agentId);
    const configurationMatches = (deleted ? config.length === 0 : config.length === 1 && config[0].description === expectedDescription && config[0].model === null)
      && isDeepStrictEqual({ ...display, agents: display.agents.filter(agent => agent.id !== agentId) }, state.displayBefore);
    const workspace = join(this.electron.profileRoot, 'user-data', 'matcha-agent', 'agents', agentId, 'workspace');
    let exists = false;
    try { exists = (await lstat(workspace)).isDirectory(); } catch (error) { if ((error as { code?: string }).code !== 'ENOENT') throw error; }
    const files = deleted ? undefined : await this.personaFiles('matcha-agent', agentId);
    if (phase === 'created') { state.workspace = workspace; state.files = files; }
    const workspaceMatches = deleted ? !exists : exists && owned.length === 1 && (owned[0] as { workspace?: string }).workspace?.replace(/^\\\\\?\\/, '').toLowerCase() === workspace.toLowerCase();
    const filesUnchanged = deleted || isDeepStrictEqual(files, state.files);
    const uiMatches = !ui || ui.name === expectedName && ui.description === (expectedDescription ?? '') && ui.model === '' && ui.workspace.replace(/^\\\\\?\\/, '').toLowerCase() === workspace.toLowerCase();
    state.observations.push({ phase, agentId, facts, calls, results, fileCalls, fileCallsMatch, display, files, ui, workspace, exists, commandsMatch, receiptsMatch, unchanged, nativeIdentityMatches, configurationMatches, workspaceMatches, filesUnchanged, uiMatches });
    await this.saveMatchaLifecycle({}, slot);
    if (!commandsMatch || !receiptsMatch || !fileCallsMatch || !unchanged || !nativeIdentityMatches || !configurationMatches || !workspaceMatches || !filesUnchanged || !uiMatches) {
      throw new Error('Matcha Agent lifecycle lacks exact successful native results, persisted basic information, managed workspace cleanup or unchanged peer facts');
    }
    const label = state.purpose === 'basic' ? '' : state.purpose === 'avatar' ? 'avatar-lifecycle-' : `${state.purpose}-`;
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `matcha-agent-${label}${slot === 'peer' ? 'peer-' : ''}${phase}.png`) });
  }

  private async ownWorkspaceFile(kind: WorkspaceFileKind, file: string, slot: MatchaAgentSlot = 'primary', directory = `e2e-${kind}-${randomUUID()}`): Promise<WorkspaceFileFixture> {
    const lifecycle = this.matchaLifecycles[slot];
    if (this.workspaceCsv || this.workspaceHtml || this.workspaceImage || this.workspaceSheet || this.workspaceAudio || this.workspaceCode || this.workspacePdf || this.workspaceVideo || this.workspaceText || this.workspacePreviewLimit || this.workspaceMarkdown || this.workspaceIdentity || this.workspaceAgentSwitch || this.workspaceRename || this.workspaceDirectoryTree || this.workspaceDirectoryRetry || lifecycle?.purpose !== workspaceFilePurpose[kind] || !lifecycle.agentId || !lifecycle.workspace || lifecycle.deleteSubmitted) {
      throw new Error('File fixtures require one confirmed, newly owned Matcha workspace');
    }
    const root = lifecycle.workspace;
    const owned = await lstat(root);
    if (!owned.isDirectory() || owned.isSymbolicLink() || await realpath(root) !== join(await realpath(this.electron.profileRoot), 'user-data', 'matcha-agent', 'agents', lifecycle.agentId, 'workspace')) {
      throw new Error('The native workspace is not the exact managed directory under the test profile');
    }
    await mkdir(join(root, directory));
    return { root, directory, file, relativePath: `${directory}/${file}` };
  }

  async prepareWorkspaceCsv(): Promise<WorkspaceFileBytes> {
    const fixture = await this.ownWorkspaceFile('csv', '样本.csv');
    const source = Buffer.from('Name,Note,Count\r\n抹茶,"hello, world",2\r\nPeach,"quote ""inside""",\r\nPear\r\n', 'utf8');
    await writeFile(join(fixture.root, fixture.relativePath), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, 'workspace-csv-source.csv'), source, { flag: 'wx' });
    this.workspaceCsv = { ...fixture, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
    return this.workspaceCsv;
  }

  private async readOwnedWorkspaceFile(route: 'list-dir' | 'read-text' | 'binary', operationId: 'files.listDir' | 'files.readText' | 'files.readBinary' | 'files.stat', relativePath: string, options: { includeHidden?: boolean; maxBytes?: number } = {}, slot: MatchaAgentSlot = 'primary') {
    const lifecycle = this.matchaLifecycles[slot];
    if (!lifecycle?.agentId || !lifecycle.workspace || lifecycle.deleteSubmitted) throw new Error('Native file reads require the exact confirmed owned workspace');
    const agentId = lifecycle.agentId;
    const scope = { kind: 'agent', endpoint: nativeEndpoint, agentId };
    const path = `/api/files/${route}`;
    const body = { id: 'workspace.file', operationId, scope, target: { kind: 'workspace-file' }, input: { endpoint: nativeEndpoint, agentId, relativePath, ...options } };
    const requestedAt = Date.now();
    const reply = await this.electron.fetchHostApi({ path, method: 'POST', body });
    return { path, body, requestedAt, receivedAt: Date.now(), reply };
  }

  async observeWorkspaceCsv(phase: 'opened' | 'reopened', ui: WorkspaceCsvUi): Promise<void> {
    const fixture = this.workspaceCsv;
    const agentId = this.matchaLifecycle?.agentId;
    if (!fixture || !agentId) throw new Error('CSV observations require their original owned Agent and source file');
    const page = this.electron.page;
    const uiAt = Date.now();
    const draft = { composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() };
    const screenshot = join(this.electron.outputDirectory, `workspace-csv-${phase}.png`);
    await page.screenshot({ path: screenshot });
    const listing = await this.readOwnedWorkspaceFile('list-dir', 'files.listDir', fixture.directory, { includeHidden: false });
    const text = await this.readOwnedWorkspaceFile('read-text', 'files.readText', fixture.relativePath, { maxBytes: 1024 });
    const directory = responseBody(listing.reply, 200, 'Owned native CSV directory');
    const native = responseBody(text.reply, 200, 'Owned native CSV bytes');
    const disk = await readFile(join(fixture.root, fixture.relativePath));
    const diskSha256 = createHash('sha256').update(disk).digest('hex');
    const expectedFolder = workspaceDisplayKey(join(fixture.root, fixture.directory));
    const expectedFile = workspaceDisplayKey(join(fixture.root, fixture.relativePath));
    const matches = draft.composer === '' && draft.messages === 0 && diskSha256 === fixture.sha256 && disk.length === fixture.bytes
      && isDeepStrictEqual(directory, { entries: [{ relativePath: fixture.relativePath, display: fixture.file, isDirectory: false, size: disk.length }] })
      && isDeepStrictEqual(native, { name: fixture.file, content: disk.toString('utf8'), size: disk.length })
      && isDeepStrictEqual(ui.folderPaths.map(path => path && workspaceDisplayKey(path)), [expectedFolder])
      && isDeepStrictEqual(ui.filePaths.map(path => path && workspaceDisplayKey(path)), [expectedFile])
      && isDeepStrictEqual(ui.headers, ['Name', 'Note', 'Count'])
      && isDeepStrictEqual(ui.rows, [['抹茶', 'hello, world', '2'], ['Peach', 'quote "inside"', ''], ['Pear', '', '']]);
    this.workspaceCsvViews.push({ phase, uiAt, ui, draft, listing, text, diskSha256, matches });
    await writeFile(join(this.electron.outputDirectory, 'workspace-csv.json'), JSON.stringify({ agentId, fixture, views: this.workspaceCsvViews }, null, 2));
    if (!matches) throw new Error('The real CSV preview did not preserve the exact selected file, UTF-8 bytes and complete table');
  }

  async prepareWorkspaceHtml(): Promise<WorkspaceHtmlFixture> {
    const owned = await this.ownWorkspaceFile('html', '样本.html');
    const fixture = { ...owned, relativePath: `${owned.directory}/docs/${owned.file}`, imagePath: `${owned.directory}/assets/封面.svg` };
    const source = `<!doctype html><html lang="zh"><head><meta charset="utf-8"></head><body><h1>${workspaceHtmlHeading}</h1><p>${workspaceHtmlParagraph}</p>${workspaceHtmlCaptions.map(caption => `<img src="../assets/封面.svg" alt="${caption}">`).join('\n')}</body></html>`;
    const image = '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="32"><rect width="48" height="32" fill="#368a58"/><circle cx="24" cy="16" r="10" fill="#f8e796"/></svg>';
    for (const directory of ['docs', 'assets']) await mkdir(join(fixture.root, fixture.directory, directory));
    await writeFile(join(fixture.root, fixture.relativePath), source, { flag: 'wx' });
    await writeFile(join(fixture.root, fixture.imagePath), image, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, 'workspace-html-source.html'), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, 'workspace-html-image.svg'), image, { flag: 'wx' });
    this.workspaceHtml = fixture;
    return fixture;
  }

  async observeWorkspaceHtml(selector: string, openedAt: number, selectedPath: string | null): Promise<void> {
    const fixture = this.workspaceHtml;
    const agentId = this.matchaLifecycle?.agentId;
    if (!fixture || !agentId) throw new Error('HTML observations require the original owned Agent and fixtures');
    const page = this.electron.page;
    const preview = page.locator(selector);
    const frame = preview.contentFrame();
    await frame.locator('h1').waitFor({ state: 'visible', timeout: 10_000 });
    const images = frame.locator('img');
    const imageElements = await images.all();
    const decoded = await Promise.all(imageElements.map(image => image.evaluate(async element => {
      const node = element as HTMLImageElement;
      try { await node.decode(); } catch { /* Report broken images with the original source. */ }
      return { alt: node.alt, src: node.getAttribute('src'), complete: node.complete, width: node.naturalWidth, height: node.naturalHeight };
    }, undefined, { timeout: 10_000 })));
    const ui = {
      title: await preview.getAttribute('title'), sandbox: await preview.getAttribute('sandbox'), referrer: await preview.getAttribute('referrerpolicy'),
      headings: await frame.locator('h1').allTextContents(), paragraphs: await frame.locator('p').allTextContents(), decoded,
      composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count(),
    };
    const uiAt = Date.now();
    await page.screenshot({ path: join(this.electron.outputDirectory, 'workspace-html-preview.png') });
    const source = await readFile(join(fixture.root, fixture.relativePath));
    const image = await readFile(join(fixture.root, fixture.imagePath));
    const sourceRead = await this.readOwnedWorkspaceFile('read-text', 'files.readText', fixture.relativePath, { maxBytes: 1024 });
    const imageRead = await this.readOwnedWorkspaceFile('binary', 'files.readBinary', fixture.imagePath, { maxBytes: 1024 });
    await writeFile(join(this.electron.outputDirectory, 'workspace-html.json'), JSON.stringify({ fixture, agentId, openedAt, uiAt, selectedPath, ui, sourceRead, imageRead }, null, 2));
    const content = responseBody(sourceRead.reply, 200, 'Owned native HTML source');
    const binary = responseBody(imageRead.reply, 200, 'Owned native SVG resource');
    const encoded = image.toString('base64');
    if (!selectedPath || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))
      || ui.title !== fixture.file || ui.sandbox !== '' || ui.referrer !== 'no-referrer' || ui.composer !== '' || ui.messages !== 0
      || !isDeepStrictEqual(ui.headings, [workspaceHtmlHeading]) || !isDeepStrictEqual(ui.paragraphs, [workspaceHtmlParagraph])
      || !isDeepStrictEqual(decoded, workspaceHtmlCaptions.map(alt => ({ alt, src: `data:image/svg+xml;base64,${encoded}`, complete: true, width: 48, height: 32 })))
      || !isDeepStrictEqual(content, { name: fixture.file, content: source.toString('utf8'), size: source.length })
      || !isDeepStrictEqual(binary, { name: '封面.svg', data: encoded, size: image.length })) {
      throw new Error('The preview did not show the exact HTML and two decoded instances of the owned workspace image');
    }
  }

  async prepareWorkspaceImage(): Promise<WorkspaceFileBytes> {
    const owned = await this.ownWorkspaceFile('image', '横幅.png');
    const source = Buffer.from(workspaceImagePng, 'base64');
    await writeFile(join(owned.root, owned.relativePath), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, 'workspace-image-source.png'), source, { flag: 'wx' });
    this.workspaceImage = { ...owned, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
    return this.workspaceImage;
  }

  async observeWorkspaceImage(phase: 'opened' | 'reopened', panel: string, openedAt: number, selectedPath: string | null): Promise<void> {
    const fixture = this.workspaceImage;
    const agentId = this.matchaLifecycle?.agentId;
    if (!fixture || !agentId) throw new Error('Image observations require the original owned Agent and PNG');
    const page = this.electron.page;
    const preview = page.locator(panel).getByRole('img', { name: fixture.file, exact: true });
    await preview.waitFor({ state: 'visible', timeout: 15_000 });
    const ui = await preview.evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const pixels = canvas.getContext('2d')!;
      pixels.drawImage(image, 0, 0);
      const rgba = pixels.getImageData(0, 0, canvas.width, canvas.height).data;
      const data = await fetch(image.currentSrc).then(response => response.arrayBuffer());
      const sha256 = (bytes: BufferSource) => crypto.subtle.digest('SHA-256', bytes).then(hash => Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join(''));
      return {
        alt: image.alt, blob: image.currentSrc.startsWith('blob:'), complete: image.complete, width: canvas.width, height: canvas.height,
        bytes: data.byteLength, imageSha256: await sha256(data), pixelsSha256: await sha256(rgba),
      };
    }, undefined, { timeout: 15_000 });
    const uiAt = Date.now();
    const disk = await readFile(join(fixture.root, fixture.relativePath));
    const binary = await this.readOwnedWorkspaceFile('binary', 'files.readBinary', fixture.relativePath, { maxBytes: 1024 });
    const draft = { composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() };
    await writeFile(join(this.electron.outputDirectory, `workspace-image-${phase}.json`), JSON.stringify({ phase, fixture, agentId, openedAt, uiAt, selectedPath, ui, binary, draft }, null, 2), { flag: 'wx' });
    await page.screenshot({ path: join(this.electron.outputDirectory, `workspace-image-${phase}.png`), timeout: 5_000 });
    const native = responseBody(binary.reply, 200, 'Owned native PNG source');
    const row = Buffer.concat([Buffer.alloc(48 * 4, Buffer.from([54, 138, 88, 255])), Buffer.alloc(48 * 4, Buffer.from([248, 231, 150, 255]))]);
    if (!selectedPath || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))
      || !ui.blob || !ui.complete || ui.alt !== fixture.file || ui.width !== 96 || ui.height !== 64 || ui.bytes !== fixture.bytes || ui.imageSha256 !== fixture.sha256
      || ui.pixelsSha256 !== createHash('sha256').update(Buffer.concat(Array(64).fill(row))).digest('hex')
      || !disk.equals(Buffer.from(workspaceImagePng, 'base64')) || draft.composer !== '' || draft.messages !== 0
      || !isDeepStrictEqual(native, { name: fixture.file, data: disk.toString('base64'), size: disk.length })) {
      throw new Error('The workspace PNG did not display the decoded original bytes and exact pixels for the selected file');
    }
  }

  async prepareWorkspaceSheet(): Promise<WorkspaceFileBytes> {
    const owned = await this.ownWorkspaceFile('sheet', '库存.xlsx');
    const source = await readFile(join(repositoryRoot, 'e2e', 'test-data', 'workspace-stock.xlsx'));
    await writeFile(join(owned.root, owned.relativePath), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, 'workspace-sheet-source.xlsx'), source, { flag: 'wx' });
    this.workspaceSheet = { ...owned, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
    return this.workspaceSheet;
  }

  async observeWorkspaceSheet(phase: 'opened' | 'next' | 'summary' | 'returned' | 'next-again' | 'previous', selector: string, clickedAt: number, selectedPath: string | null): Promise<string | null> {
    const fixture = this.workspaceSheet;
    const agentId = this.matchaLifecycle?.agentId;
    if (!fixture || !agentId) throw new Error('Workbook observations require the original owned Agent and XLSX file');
    const page = this.electron.page;
    const viewer = page.locator(selector);
    await viewer.getByRole('table').waitFor({ state: 'visible', timeout: 10_000 });
    const ui = await viewer.evaluate(element => ({
      position: element.querySelector('button + span')?.textContent?.trim(),
      controls: Array.from(element.querySelectorAll('button'), button => ({ text: button.textContent?.trim(), disabled: button.disabled })),
      header: Array.from(element.querySelectorAll('table thead th'), cell => cell.textContent),
      body: Array.from(element.querySelectorAll('table tbody tr'), row => Array.from((row as HTMLTableRowElement).cells, cell => cell.textContent)),
    }));
    const uiAt = Date.now();
    const binary = phase === 'opened' ? await this.readOwnedWorkspaceFile('binary', 'files.readBinary', fixture.relativePath, { maxBytes: 64 * 1024 }) : null;
    const draft = { composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() };
    await writeFile(join(this.electron.outputDirectory, `workspace-sheet-${phase}.json`), JSON.stringify({ phase, fixture, agentId, clickedAt, uiAt, selectedPath, ui, binary, draft }, null, 2), { flag: 'wx' });
    if (phase === 'next' || phase === 'summary') await page.screenshot({ path: join(this.electron.outputDirectory, `workspace-sheet-${phase}.png`), timeout: 5_000 });
    const isSummary = phase === 'summary';
    const isLastPage = phase === 'next' || phase === 'next-again';
    const rows = isSummary ? workspaceWorkbook.库存汇总 : isLastPage ? workspaceWorkbook.库存明细.slice(200) : workspaceWorkbook.库存明细.slice(0, 200);
    const expectedCells = rows.map(row => row.map(cell => typeof cell === 'boolean' ? (cell ? 'TRUE' : 'FALSE') : String(cell ?? '')));
    const [firstRow, ...remainingRows] = expectedCells;
    const expectedHeader = isLastPage ? workspaceWorkbook.库存明细[0] : firstRow;
    const headerMatches = isDeepStrictEqual(ui.header, expectedHeader);
    const visibleCells = isLastPage && headerMatches ? ui.body : [ui.header, ...ui.body];
    const controls = [...Object.keys(workspaceWorkbook).map(text => ({ text, disabled: false })), { text: '', disabled: !isLastPage }, { text: '', disabled: isSummary || isLastPage }];
    if (!selectedPath || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))
      || ui.position !== (isSummary ? '1 / 1' : isLastPage ? '2 / 2' : '1 / 2') || !isDeepStrictEqual(ui.controls, controls)
      || !isDeepStrictEqual(visibleCells, expectedCells) || draft.composer !== '' || draft.messages !== 0) {
      throw new Error(`The ${phase} workbook view has incorrect cells, pagination controls or file identity`);
    }
    if (binary) {
      const disk = await readFile(join(fixture.root, fixture.relativePath));
      if (disk.length !== fixture.bytes || createHash('sha256').update(disk).digest('hex') !== fixture.sha256
        || !isDeepStrictEqual(responseBody(binary.reply, 200, 'Owned native XLSX source'), { name: fixture.file, data: disk.toString('base64'), size: disk.length })) {
        throw new Error('The original XLSX on disk does not match the exact native file read');
      }
    }
    if (!headerMatches || !isDeepStrictEqual(ui.body, isLastPage ? expectedCells : remainingRows)) {
      return `${phase}: the worksheet must retain its column headings and render every page record as a data row`;
    }
    return null;
  }

  async prepareWorkspaceAudio(kind: 'audio' | 'audio-recovery' = 'audio'): Promise<WorkspaceFileBytes> {
    const owned = await this.ownWorkspaceFile(kind, '试音.wav');
    const source = kind === 'audio' ? await readFile(join(repositoryRoot, 'e2e', 'test-data', 'workspace-tone.wav')) : Buffer.from('Not a WAV recording.\n', 'utf8');
    await writeFile(join(owned.root, owned.relativePath), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, kind === 'audio' ? 'workspace-audio-source.wav' : 'workspace-audio-recovery-damaged.wav'), source, { flag: 'wx' });
    this.workspaceAudio = { ...owned, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
    return this.workspaceAudio;
  }

  async replaceDamagedWorkspaceAudio(): Promise<void> {
    const fixture = this.workspaceAudio;
    if (!fixture || this.matchaLifecycle?.purpose !== 'workspace-audio-recovery') throw new Error('Only the confirmed damaged-audio fixture can be replaced');
    const path = join(fixture.root, fixture.relativePath);
    const original = await readFile(path);
    if (createHash('sha256').update(original).digest('hex') !== fixture.sha256) throw new Error('The damaged audio changed outside the scenario');
    const source = await readFile(join(repositoryRoot, 'e2e', 'test-data', 'workspace-tone.wav'));
    await writeFile(path, source);
    await writeFile(join(this.electron.outputDirectory, 'workspace-audio-recovery-repaired.wav'), source, { flag: 'wx' });
    this.workspaceAudio = { ...fixture, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
  }

  async observeWorkspaceAudioRecovery(phase: 'damaged' | 'reopened', selector: string, openedAt: number, selectedPath: string | null, message: string | null): Promise<void> {
    const fixture = this.workspaceAudio;
    const lifecycle = this.matchaLifecycle;
    if (!fixture || lifecycle?.purpose !== 'workspace-audio-recovery' || !lifecycle.agentId || !selectedPath
      || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))) {
      throw new Error('Audio recovery must use the exact same file in the confirmed owned workspace');
    }
    const page = this.electron.page;
    const player = page.locator(selector);
    const observedAt = Date.now();
    let playerState = null;
    if (phase === 'reopened') {
      await player.waitFor({ state: 'visible', timeout: 10_000 });
      await page.waitForFunction(selector => (document.querySelector<HTMLAudioElement>(selector)?.readyState ?? 0) >= 1, selector, { timeout: 10_000 });
      playerState = await player.evaluate(async (audio: HTMLAudioElement) => {
        const response = await fetch(audio.currentSrc);
        const source = await response.blob();
        const hash = await crypto.subtle.digest('SHA-256', await source.arrayBuffer());
        return { name: audio.getAttribute('aria-label'), controls: audio.controls, paused: audio.paused, time: audio.currentTime,
          duration: audio.duration, error: audio.error?.code ?? null, src: audio.currentSrc, ok: response.ok, type: source.type, bytes: source.size,
          sha256: Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('') };
      });
      this.workspaceAudioUrl = playerState.src;
    }
    const players = await player.count();
    const binary = await this.readOwnedWorkspaceFile('binary', 'files.readBinary', fixture.relativePath, { maxBytes: 64 * 1024 });
    const disk = await readFile(join(fixture.root, fixture.relativePath));
    await writeFile(join(this.electron.outputDirectory, `workspace-audio-recovery-${phase}.json`), JSON.stringify({
      fixture, agentId: lifecycle.agentId, openedAt, selectedPath, observedAt, message, players, playerState, binary,
    }, null, 2), { flag: 'wx' });
    await page.screenshot({ path: join(this.electron.outputDirectory, `workspace-audio-recovery-${phase}.png`), timeout: 5_000 });
    if (disk.length !== fixture.bytes || createHash('sha256').update(disk).digest('hex') !== fixture.sha256
      || !isDeepStrictEqual(responseBody(binary.reply, 200, 'Owned WAV recovery bytes'), { name: fixture.file, data: disk.toString('base64'), size: disk.length })
      || (phase === 'damaged' ? !message || players !== 0 : players !== 1 || !playerState || playerState.name !== fixture.file
        || !playerState.controls || !playerState.paused || playerState.time !== 0 || playerState.duration !== 6 || playerState.error !== null
        || !playerState.src.startsWith('blob:') || !playerState.ok || playerState.type !== 'audio/wav' || playerState.bytes !== fixture.bytes
        || playerState.sha256 !== fixture.sha256)) throw new Error(`The ${phase} audio view does not agree with the exact native file bytes`);
  }

  private async workspaceMediaControl(selector: string, part: 'play-button' | 'timeline') {
    const pseudo = `-webkit-media-controls-${part}`;
    const browser = await this.electron.connectBrowser();
    const pages = browser.contexts().flatMap(context => context.pages()).filter(page => !page.isClosed() && page.url() === this.electron.page.url());
    if (pages.length !== 1) throw new Error('The native media controls require the unique owned Renderer');
    const client = await pages[0].context().newCDPSession(pages[0]);
    try {
      const { root } = await client.send('DOM.getDocument');
      const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector });
      if (!nodeId) throw new Error('No visible owned media player in the Renderer');
      // Chromium's native controls live in a user-agent shadow root, outside normal page locators.
      const { node } = await client.send('DOM.describeNode', { nodeId, depth: -1, pierce: true });
      const findControl = (child: typeof node): typeof node | undefined => {
        if (child.attributes?.some((value, index, attrs) => index % 2 === 0 && value === 'pseudo' && attrs[index + 1] === pseudo)) return child;
        for (const nested of child.children ?? []) {
          const control = findControl(nested);
          if (control) return control;
        }
      };
      const shadow = node.shadowRoots?.find(scope => scope.shadowRootType === 'user-agent');
      const control = shadow && findControl(shadow);
      if (!shadow || !control || control.localName !== 'input') throw new Error(`The real Chromium ${part} was not found inside the owned media controls`);
      const { model } = await client.send('DOM.getBoxModel', { backendNodeId: control.backendNodeId });
      const [left, top, , , right, bottom] = model.content;
      if (right <= left || bottom <= top) throw new Error(`The real Chromium ${part} has no visible hit box`);
      return { x: left + (right - left) * (part === 'timeline' ? 0.75 : 0.5), y: (top + bottom) / 2, pseudo, shadow: shadow.shadowRootType };
    } finally {
      await client.detach();
    }
  }

  async playAndPauseWorkspaceAudio(selector: string, openedAt: number, selectedPath: string | null): Promise<void> {
    const fixture = this.workspaceAudio;
    const agentId = this.matchaLifecycle?.agentId;
    if (!fixture || !agentId || !selectedPath || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))) {
      throw new Error('Audio playback requires the original owned Agent and exact selected WAV');
    }
    const page = this.electron.page;
    const player = page.locator(selector);
    await player.waitFor({ state: 'visible', timeout: 15_000 });
    await page.waitForFunction(selector => (document.querySelector<HTMLAudioElement>(selector)?.readyState ?? 0) >= 1, selector, { timeout: 10_000 });
    if (await player.count() !== 1) throw new Error('An unambiguous visible audio player is required');
    const snapshot = () => player.evaluate((audio: HTMLAudioElement) => ({
      at: Date.now(), src: audio.currentSrc, name: audio.getAttribute('aria-label'), controls: audio.controls,
      autoplay: audio.autoplay, paused: audio.paused, ended: audio.ended, error: audio.error?.code ?? null,
      duration: audio.duration, time: audio.currentTime, readyState: audio.readyState,
    }));
    const initial = await snapshot();
    if (!initial.controls || initial.autoplay || !initial.paused || initial.ended || initial.error || initial.duration !== 6 || initial.time !== 0
      || initial.name !== fixture.file || !initial.src.startsWith('blob:')) throw new Error('The workspace WAV did not load paused with its six-second duration and native controls');
    this.workspaceAudioUrl = initial.src;
    const blob = await player.evaluate(async (audio: HTMLAudioElement) => {
      const response = await fetch(audio.currentSrc);
      const source = await response.blob();
      const digest = await crypto.subtle.digest('SHA-256', await source.arrayBuffer());
      return { ok: response.ok, type: source.type, bytes: source.size, sha256: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('') };
    });
    const control = await this.workspaceMediaControl(selector, 'play-button');
    const playAt = Date.now();
    await page.mouse.click(control.x, control.y);
    await page.waitForFunction(selector => {
      const audio = document.querySelector<HTMLAudioElement>(selector);
      return audio && !audio.paused && audio.currentTime >= 0.25;
    }, selector, { timeout: 5_000 });
    const playing = await snapshot();
    const pauseAt = Date.now();
    await page.mouse.click(control.x, control.y);
    await page.waitForFunction(selector => document.querySelector<HTMLAudioElement>(selector)?.paused === true, selector, { timeout: 5_000 });
    const paused = await snapshot();
    const binary = await this.readOwnedWorkspaceFile('binary', 'files.readBinary', fixture.relativePath, { maxBytes: 64 * 1024 });
    const stillPaused = await snapshot();
    const draft = { composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() };
    await writeFile(join(this.electron.outputDirectory, 'workspace-audio-playback.json'), JSON.stringify({ fixture, agentId, openedAt, selectedPath, blob, control, playAt, pauseAt, initial, playing, paused, stillPaused, binary, draft }, null, 2), { flag: 'wx' });
    await page.screenshot({ path: join(this.electron.outputDirectory, 'workspace-audio-paused.png'), timeout: 5_000 });
    const disk = await readFile(join(fixture.root, fixture.relativePath));
    if (!isDeepStrictEqual(blob, { ok: true, type: 'audio/wav', bytes: fixture.bytes, sha256: fixture.sha256 })
      || !isDeepStrictEqual(responseBody(binary.reply, 200, 'Owned native WAV source'), { name: fixture.file, data: disk.toString('base64'), size: disk.length })
      || disk.length !== fixture.bytes || createHash('sha256').update(disk).digest('hex') !== fixture.sha256
      || playing.paused || playing.readyState < 2 || playing.time < 0.25 || !paused.paused || paused.time < playing.time || paused.time >= paused.duration
      || !stillPaused.paused || stillPaused.time !== paused.time || [playing, paused, stillPaused].some(state => state.error || state.ended || state.src !== initial.src)
      || draft.composer !== '' || draft.messages !== 0) throw new Error('The real native controls did not play and pause the exact owned WAV without sending a message');
  }

  async confirmWorkspaceAudioReleased(selector: string): Promise<void> {
    const url = this.workspaceAudioUrl;
    if (!url) throw new Error('No observed audio preview URL to verify');
    const page = this.electron.page;
    const players = await page.locator(selector).count();
    const readable = await page.evaluate(url => fetch(url).then(() => true, () => false), url);
    const name = this.matchaLifecycle?.purpose === 'workspace-audio-recovery' ? 'workspace-audio-recovery-released.json' : 'workspace-audio-released.json';
    await writeFile(join(this.electron.outputDirectory, name), JSON.stringify({ at: Date.now(), players, readable }, null, 2), { flag: 'wx' });
    if (players !== 0 || readable) throw new Error('The closed workspace player did not release its original audio URL');
  }

  async prepareWorkspaceCode(): Promise<WorkspaceFileBytes> {
    const owned = await this.ownWorkspaceFile('code', '清单.json');
    const source = Buffer.from(workspaceCodeLines.join('\n'), 'utf8');
    await writeFile(join(owned.root, owned.relativePath), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, 'workspace-code-source.json'), source, { flag: 'wx' });
    this.workspaceCode = { ...owned, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
    return this.workspaceCode;
  }

  async observeWorkspaceCode(phase: 'opened' | 'first' | 'next' | 'previous' | 'empty' | 'closed', selector: string, openedAt: number, selectedPath: string | null): Promise<void> {
    const fixture = this.workspaceCode;
    const agentId = this.matchaLifecycle?.agentId;
    if (!fixture || !agentId) throw new Error('Code observations require the original owned Agent and JSON source');
    const page = this.electron.page;
    const ui = await page.locator(selector).evaluate(viewer => {
      const editor = viewer.querySelector('.monaco-editor');
      const lines = Array.from(viewer.querySelectorAll('.view-lines > .view-line'));
      const find = viewer.querySelector('.find-widget[aria-hidden="false"]');
      return {
        language: viewer.querySelector('[data-mode-id]')?.getAttribute('data-mode-id'), focused: editor?.contains(document.activeElement) ?? false,
        lines: lines.map(line => (line.textContent ?? '').replaceAll(' ', ' ')),
        marked: lines.flatMap((line, index) => Array.from(line.querySelectorAll('.currentFindMatchInline'), span => ({ line: index + 1, text: span.textContent }))),
        find: find ? { term: find.querySelector<HTMLInputElement | HTMLTextAreaElement>('.find-part [aria-label="Find"]')?.value,
          position: find.querySelector('.matchesCount')?.textContent, replaceDisabled: find.querySelector('[aria-label^="Toggle Replace"]')?.getAttribute('aria-disabled') } : null,
      };
    });
    const uiAt = Date.now();
    const text = phase === 'closed' ? await this.readOwnedWorkspaceFile('read-text', 'files.readText', fixture.relativePath, { maxBytes: 1024 }) : null;
    const draft = { composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() };
    await writeFile(join(this.electron.outputDirectory, `workspace-code-${phase}.json`), JSON.stringify({ phase, fixture, agentId, openedAt, selectedPath, uiAt, ui, text, draft }, null, 2), { flag: 'wx' });
    if (phase === 'next') await page.screenshot({ path: join(this.electron.outputDirectory, 'workspace-code-next.png'), timeout: 5_000 });
    const line = phase === 'next' ? 4 : phase === 'first' || phase === 'previous' ? 2 : null;
    const expectedFind = phase === 'empty' ? { term: 'NO_SUCH_MATCHA_MARK', position: 'No results', replaceDisabled: 'true' }
      : line ? { term: 'MATCHA_MARK', position: line === 2 ? '1 of 2' : '2 of 2', replaceDisabled: 'true' } : null;
    if (!selectedPath || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))
      || ui.language !== 'json' || !isDeepStrictEqual(ui.lines, workspaceCodeLines) || !isDeepStrictEqual(ui.find, expectedFind)
      || !isDeepStrictEqual(ui.marked, line ? [{ line, text: 'MATCHA_MARK' }] : []) || (phase === 'closed' && !ui.focused)
      || draft.composer !== '' || draft.messages !== 0) throw new Error(`The ${phase} Monaco view did not preserve the exact read-only text or expected search result`);
    if (text) {
      const disk = await readFile(join(fixture.root, fixture.relativePath));
      if (disk.length !== fixture.bytes || createHash('sha256').update(disk).digest('hex') !== fixture.sha256
        || !isDeepStrictEqual(responseBody(text.reply, 200, 'Owned native JSON source'), { name: fixture.file, content: disk.toString('utf8'), size: disk.length })) {
        throw new Error('The read-only JSON source did not retain its exact workspace bytes and native text receipt');
      }
    }
  }

  async prepareWorkspacePdf(): Promise<WorkspaceFileBytes> {
    const owned = await this.ownWorkspaceFile('pdf', '报名表.pdf');
    const source = await readFile(join(repositoryRoot, 'e2e', 'test-data', 'workspace-registration.pdf'));
    await writeFile(join(owned.root, owned.relativePath), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, 'workspace-pdf-source.pdf'), source, { flag: 'wx' });
    this.workspacePdf = { ...owned, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
    return this.workspacePdf;
  }

  async observeWorkspacePdf(selector: string, openedAt: number, selectedPath: string | null): Promise<boolean> {
    const fixture = this.workspacePdf;
    const agentId = this.matchaLifecycle?.agentId;
    if (!fixture || !agentId) throw new Error('PDF observations require the original owned Agent and source file');
    const page = this.electron.page;
    const frame = page.locator(selector);
    await frame.waitFor({ state: 'visible', timeout: 15_000 });
    const ui = await frame.evaluate(async (node: HTMLIFrameElement) => {
      const { src, title } = node;
      const response = await fetch(src);
      const data = await response.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', data);
      return { src, title, pdfViewerEnabled: navigator.pdfViewerEnabled, status: response.status,
        type: response.headers.get('content-type'), bytes: data.byteLength, sha256: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('') };
    }, undefined, { timeout: 10_000 });
    this.workspacePdfUrl = ui.src;
    const png = join(this.electron.outputDirectory, 'workspace-pdf-preview.png');
    let screenshot: Buffer;
    let raster: { width: number; height: number; green: number; plum: number };
    const deadline = Date.now() + 12_000;
    do {
      screenshot = await frame.screenshot({ timeout: 3_000, scale: 'css' });
      raster = await page.evaluate(async base64 => {
        // Verify painted document pixels, not just an iframe or a readable PDF Blob.
        const bytes = Uint8Array.from(atob(base64), byte => byte.charCodeAt(0));
        const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const { width, height } = image;
        const canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0);
        image.close();
        const { data } = context.getImageData(0, 0, width, height);
        let green = 0, plum = 0;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (Math.abs(r - 30) <= 3 && Math.abs(g - 153) <= 3 && Math.abs(b - 101) <= 3) green++;
          if (Math.abs(r - 205) <= 3 && Math.abs(g - 65) <= 3 && Math.abs(b - 128) <= 3) plum++;
        }
        return { width, height, green, plum };
      }, screenshot.toString('base64'));
      if (raster.green >= 1_000 && raster.plum >= 1_000) break;
      await delay(350);
    } while (Date.now() < deadline);
    const rendered = raster.green >= 1_000 && raster.plum >= 1_000;
    const uiAt = Date.now();
    await writeFile(png, screenshot, { flag: 'wx' });
    const binary = await this.readOwnedWorkspaceFile('binary', 'files.readBinary', fixture.relativePath, { maxBytes: 16 * 1024 });
    const disk = await readFile(join(fixture.root, fixture.relativePath));
    const draft = { composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() };
    await writeFile(join(this.electron.outputDirectory, 'workspace-pdf.json'), JSON.stringify({ fixture, agentId, openedAt, uiAt, selectedPath, ui, raster, rendered, binary, draft }, null, 2), { flag: 'wx' });
    if (!selectedPath || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))
      || ui.title !== fixture.file || !ui.src.startsWith('blob:') || ui.type !== 'application/pdf' || ui.status !== 200 || ui.bytes !== fixture.bytes || ui.sha256 !== fixture.sha256
      || disk.length !== fixture.bytes || createHash('sha256').update(disk).digest('hex') !== fixture.sha256
      || !isDeepStrictEqual(responseBody(binary.reply, 200, 'Owned native PDF source'), { name: fixture.file, data: disk.toString('base64'), size: disk.length })
      || draft.composer !== '' || draft.messages !== 0) throw new Error('The PDF preview did not receive the exact selected workspace document');
    return rendered;
  }

  async confirmWorkspacePdfReleased(selector: string): Promise<void> {
    const url = this.workspacePdfUrl;
    if (!url) throw new Error('No observed PDF preview URL to verify');
    const page = this.electron.page;
    const frames = await page.locator(selector).count();
    const readable = await page.evaluate(url => fetch(url).then(() => true, () => false), url);
    await writeFile(join(this.electron.outputDirectory, 'workspace-pdf-released.json'), JSON.stringify({ at: Date.now(), frames, readable }, null, 2), { flag: 'wx' });
    if (frames !== 0 || readable) throw new Error('The closed workspace preview did not release its original PDF URL');
  }

  async prepareWorkspaceVideo(): Promise<WorkspaceFileBytes> {
    const owned = await this.ownWorkspaceFile('video', '茶室短片.webm');
    const source = await readFile(join(repositoryRoot, 'e2e', 'test-data', 'workspace-tea-tour.webm'));
    await writeFile(join(owned.root, owned.relativePath), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, 'workspace-video-source.webm'), source, { flag: 'wx' });
    this.workspaceVideo = { ...owned, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
    return this.workspaceVideo;
  }

  async playAndSeekWorkspaceVideo(selector: string, openedAt: number, selectedPath: string | null): Promise<void> {
    const fixture = this.workspaceVideo;
    const agentId = this.matchaLifecycle?.agentId;
    if (!fixture || !agentId || !selectedPath || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))) {
      throw new Error('Video playback requires the original owned Agent and exact selected WebM');
    }
    const page = this.electron.page;
    const player = page.locator(selector);
    await player.waitFor({ state: 'visible', timeout: 15_000 });
    const ready = () => page.waitForFunction(selector => {
      const video = document.querySelector<HTMLVideoElement>(selector);
      return video && !video.seeking && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
    }, selector, { timeout: 10_000 });
    await ready();
    const snapshot = () => player.evaluate((video: HTMLVideoElement) => {
      const canvas = new OffscreenCanvas(video.videoWidth, video.videoHeight);
      const context = canvas.getContext('2d')!;
      context.drawImage(video, 0, 0);
      const [r, g, b] = context.getImageData(48, 66, 1, 1).data;
      return { at: Date.now(), src: video.currentSrc, name: video.getAttribute('aria-label'), controls: video.controls, autoplay: video.autoplay,
        paused: video.paused, seeking: video.seeking, error: video.error?.code ?? null, duration: video.duration, time: video.currentTime,
        width: video.videoWidth, height: video.videoHeight, pixel: [r, g, b] };
    });
    const initial = await snapshot();
    this.workspaceVideoUrl = initial.src;
    const blob = await player.evaluate(async (video: HTMLVideoElement) => {
      const response = await fetch(video.currentSrc);
      const source = await response.blob();
      const digest = await crypto.subtle.digest('SHA-256', await source.arrayBuffer());
      return { ok: response.ok, type: source.type, bytes: source.size, sha256: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('') };
    });
    await player.screenshot({ path: join(this.electron.outputDirectory, 'workspace-video-opened.png'), timeout: 5_000 });
    await player.hover();
    const play = await this.workspaceMediaControl(selector, 'play-button');
    const playAt = Date.now();
    await page.mouse.click(play.x, play.y);
    await page.waitForFunction(selector => {
      const video = document.querySelector<HTMLVideoElement>(selector);
      return video && !video.paused && video.currentTime >= 0.25;
    }, selector, { timeout: 5_000 });
    const playing = await snapshot();
    const pause = await this.workspaceMediaControl(selector, 'play-button');
    const pauseAt = Date.now();
    await page.mouse.click(pause.x, pause.y);
    await page.waitForFunction(selector => document.querySelector<HTMLVideoElement>(selector)?.paused === true, selector, { timeout: 5_000 });
    const paused = await snapshot();
    const timeline = await this.workspaceMediaControl(selector, 'timeline');
    const seekAt = Date.now();
    await page.mouse.click(timeline.x, timeline.y);
    await page.waitForFunction(selector => {
      const video = document.querySelector<HTMLVideoElement>(selector);
      return video && video.paused && !video.seeking && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
        && video.currentTime > 3.5 && video.currentTime < 5.5;
    }, selector, { timeout: 5_000 });
    const sought = await snapshot();
    const binary = await this.readOwnedWorkspaceFile('binary', 'files.readBinary', fixture.relativePath, { maxBytes: 64 * 1024 });
    const stable = await snapshot();
    const disk = await readFile(join(fixture.root, fixture.relativePath));
    const draft = { composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() };
    await player.screenshot({ path: join(this.electron.outputDirectory, 'workspace-video-sought.png'), timeout: 5_000 });
    await writeFile(join(this.electron.outputDirectory, 'workspace-video.json'), JSON.stringify({ fixture, agentId, openedAt, selectedPath, blob, play, pause, timeline, playAt, pauseAt, seekAt, initial, playing, paused, sought, stable, binary, draft }, null, 2), { flag: 'wx' });
    const states = [initial, playing, paused, sought, stable];
    const expectedColor = (pixel: number[], color: number[]) => pixel.every((value, i) => Math.abs(value - color[i]) <= 12);
    if (!initial.src.startsWith('blob:') || states.some(state => state.src !== initial.src || state.name !== fixture.file || !state.controls || state.autoplay
      || state.seeking || state.error || state.width !== 320 || state.height !== 180 || state.duration !== 6)
      || !initial.paused || initial.time !== 0 || playing.paused || playing.time < 0.25 || !paused.paused || paused.time < playing.time || paused.time >= 3
      || !sought.paused || sought.time <= 3.5 || sought.time >= 5.5 || !stable.paused || stable.time !== sought.time
      || [initial, playing, paused].some(state => !expectedColor(state.pixel, [35, 137, 93]))
      || [sought, stable].some(state => !expectedColor(state.pixel, [62, 91, 184]))
      || !isDeepStrictEqual(blob, { ok: true, type: 'video/webm', bytes: fixture.bytes, sha256: fixture.sha256 })
      || !isDeepStrictEqual(responseBody(binary.reply, 200, 'Owned native WebM source'), { name: fixture.file, data: disk.toString('base64'), size: disk.length })
      || disk.length !== fixture.bytes || createHash('sha256').update(disk).digest('hex') !== fixture.sha256
      || draft.composer !== '' || draft.messages !== 0) throw new Error('The video did not play, pause, and seek to the expected decoded scene from the exact workspace source');
  }

  async confirmWorkspaceVideoReleased(selector: string): Promise<void> {
    const url = this.workspaceVideoUrl;
    if (!url) throw new Error('No observed video preview URL to verify');
    const page = this.electron.page;
    const players = await page.locator(selector).count();
    const readable = await page.evaluate(url => fetch(url).then(() => true, () => false), url);
    await writeFile(join(this.electron.outputDirectory, 'workspace-video-released.json'), JSON.stringify({ at: Date.now(), players, readable }, null, 2), { flag: 'wx' });
    if (players !== 0 || readable) throw new Error('The closed workspace player did not release its original video URL');
  }

  async prepareWorkspaceText(kind: 'text' | 'text-reselect' | 'file-reveal' | 'file-open' | 'launcher' | 'folder-open' | 'reader' | WorkspaceTabDragKind = 'text'): Promise<WorkspaceFileBytes> {
    const owned = await this.ownWorkspaceFile(kind, '值班记录.txt');
    const source = Buffer.from(workspaceTextSource, 'utf8');
    await writeFile(join(owned.root, owned.relativePath), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, `workspace-${kind}-source.txt`), source, { flag: 'wx' });
    this.workspaceText = { ...owned, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
    return this.workspaceText;
  }

  async readWorkspaceReaderText(selectedPath: string | null, openedAt: number): Promise<string> {
    const fixture = this.workspaceText;
    const lifecycle = this.matchaLifecycle;
    if (!fixture || lifecycle?.purpose !== 'workspace-reader' || !lifecycle.agentId || !selectedPath
      || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))) {
      throw new Error('The reader must display the exact owned workspace text');
    }
    const disk = await readFile(join(fixture.root, fixture.relativePath));
    const native = await this.readOwnedWorkspaceFile('read-text', 'files.readText', fixture.relativePath, { maxBytes: 4096 });
    const text = disk.toString('utf8');
    await writeFile(join(this.electron.outputDirectory, 'workspace-reader-native-text.json'), JSON.stringify({
      fixture, agentId: lifecycle.agentId, selectedPath, openedAt, native,
    }, null, 2), { flag: 'wx' });
    if (disk.length !== fixture.bytes || createHash('sha256').update(disk).digest('hex') !== fixture.sha256
      || !isDeepStrictEqual(responseBody(native.reply, 200, 'Owned reader text'), { name: fixture.file, content: text, size: disk.length })) {
      throw new Error('The native text does not match the original owned file');
    }
    return text;
  }

  async openWorkspaceTextInSystem(kind: 'file-reveal' | 'file-open', selectedPath: string | null, openedAt: number, selector: string, click: () => Promise<void>): Promise<void> {
    const fixture = this.workspaceText;
    const lifecycle = this.matchaLifecycle;
    if (!fixture || lifecycle?.purpose !== workspaceFilePurpose[kind] || !lifecycle.agentId || lifecycle.deleteSubmitted
      || !selectedPath || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))) {
      throw new Error('A system file action requires the exact confirmed file in the owned Matcha workspace');
    }
    const file = join(fixture.root, fixture.relativePath);
    const bytes = await readFile(file);
    const diskSha256 = createHash('sha256').update(bytes).digest('hex');
    if (bytes.length !== fixture.bytes || diskSha256 !== fixture.sha256 || workspaceDisplayKey(await realpath(file)) !== workspaceDisplayKey(file)) {
      throw new Error('The system action must use the original, unredirected workspace text');
    }
    const page = this.electron.page;
    const reader = page.locator(selector);
    await reader.waitFor({ state: 'visible', timeout: 5000 });
    const before = await reader.textContent();
    const previewAt = Date.now();
    if (before !== bytes.toString('utf8')) throw new Error('The visible preview must contain the exact owned text before the system action');
    const { handles } = kind === 'file-reveal' ? await rememberExplorerWindows() : { handles: [] };
    const errors: unknown[] = [];
    let beganAt: number | null = null;
    let clickFinishedAt: number | null = null;
    const performClick = async (at: number) => {
      beganAt = at;
      try { await click(); } catch (error) { errors.push(error); }
      clickFinishedAt = Date.now();
    };
    let explorer: Awaited<ReturnType<typeof observeExplorerFileSelection>> | undefined;
    let editor: Awaited<ReturnType<typeof observeOpenedTextEditor>> | undefined;
    let shell: Parameters<Parameters<typeof observeWorkspaceOpenPath>[3]>[0] | undefined;
    if (kind === 'file-open') {
      let clickWork = Promise.resolve();
      try {
        await observeWorkspaceOpenPath(this.electron, file, async () => {
          try { editor = await observeOpenedTextEditor(file, at => { clickWork = performClick(at); }); }
          finally { await clickWork; }
        }, receipt => { shell = receipt; });
      } catch (error) { errors.push(error); }
      if (shell && (!shell.matchedPath || shell.result !== '')) errors.push(new Error('The native shell did not accept the exact owned text path'));
      if (editor && !editor.supported) {
        errors.push(new Error('System-open verification requires the local classic Notepad association; no system action was submitted'));
      } else if (editor && (beganAt === null || editor.beganAt !== beganAt || !editor.armedAt || editor.armedAt > beganAt || editor.candidates !== 1
        || !editor.pid || !editor.handle || !editor.startedAt || editor.startedAt < beganAt || !editor.observedAt || editor.observedAt < editor.startedAt
        || workspaceDisplayKey(editor.file ?? '') !== workspaceDisplayKey(file) || !editor.title?.includes(fixture.file)
        || editor.editorText !== before || editor.observeError)) {
        errors.push(new Error('The pre-armed observer did not verify the complete text in a new default-editor window for the exact owned file'));
      }
      if (editor?.pid && (!editor.closed || editor.closeError)) errors.push(new Error('The owned editor process did not confirm normal closure'));
    } else {
      const at = Date.now();
      await performClick(at);
      try {
        explorer = await observeExplorerFileSelection(file, handles);
        if (explorer.candidates !== 1 || !explorer.visible || !explorer.handle || handles.includes(explorer.handle)
          || explorer.selectionCount !== 1 || !explorer.observedAt || explorer.observedAt < at
          || workspaceDisplayKey(explorer.selectedPath ?? '') !== workspaceDisplayKey(file)
          || workspaceDisplayKey(explorer.folder ?? '') !== workspaceDisplayKey(join(fixture.root, fixture.directory))) {
          errors.push(new Error('Explorer did not select the exact owned file in a new window'));
        }
        if (explorer.handle && (!explorer.closed || explorer.closeError)) errors.push(new Error('The owned Explorer window was not confirmed closed'));
      } catch (error) { errors.push(error); }
    }
    const finishedAt = Date.now();
    try {
      const native = errors.length === 0 ? await this.readOwnedWorkspaceFile('read-text', 'files.readText', fixture.relativePath, { maxBytes: 4096 }) : null;
      const after = await reader.textContent({ timeout: 5000 });
      const afterSha256 = createHash('sha256').update(await readFile(file)).digest('hex');
      await writeFile(join(this.electron.outputDirectory, `workspace-${kind}.json`), JSON.stringify({
        fixture, agentId: lifecycle.agentId, selectedPath, openedAt, previewAt, beganAt, clickFinishedAt,
        ...(kind === 'file-open' ? { editorFinishedAt: finishedAt, editor, shell } : {
          explorerFinishedAt: finishedAt, priorWindowCount: handles.length, newExplorerWindow: !!explorer?.handle && !handles.includes(explorer.handle), explorer,
        }),
        before, after, diskSha256, afterSha256, native,
      }, null, 2), { flag: 'wx' });
      if (errors.length === 0 && (after !== before || afterSha256 !== diskSha256 || !native
        || !isDeepStrictEqual(responseBody(native.reply, 200, 'System-open native workspace file'), { name: fixture.file, content: before, size: fixture.bytes }))) {
        throw new Error('The system action must leave the workspace preview and source unchanged');
      }
    } catch (error) { errors.push(error); }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, 'System file action and independent cleanup or evidence failures are retained');
  }

  async readWorkspaceLauncherDirectory(ui: { openedAt: number; folderPath: string | null }): Promise<void> {
    const fixture = this.workspaceText;
    const lifecycle = this.matchaLifecycle;
    if (!fixture || lifecycle?.purpose !== 'workspace-launcher' || !lifecycle.agentId || !ui.folderPath
      || workspaceDisplayKey(ui.folderPath) !== workspaceDisplayKey(join(fixture.root, fixture.directory))) {
      throw new Error('The launcher must open the directory of the exact owned Matcha Agent');
    }
    const disk = await lstat(join(fixture.root, fixture.directory));
    const native = await this.readOwnedWorkspaceFile('list-dir', 'files.listDir', '', { includeHidden: false });
    const listing = responseBody(native.reply, 200, 'Native workspace launcher directory') as { entries: unknown[] };
    await writeFile(join(this.electron.outputDirectory, 'workspace-launcher-directory.json'), JSON.stringify({
      ui, fixture, agentId: lifecycle.agentId, diskDirectory: disk.isDirectory(), native,
    }, null, 2), { flag: 'wx' });
    if (!disk.isDirectory() || listing.entries.filter(entry => isDeepStrictEqual(entry, {
      display: fixture.directory, relativePath: fixture.directory, isDirectory: true, size: 0,
    })).length !== 1) throw new Error('The directory shown by the launcher must match the owned native root and disk');
  }

  async openWorkspaceFolderInExplorer(folderPath: string | null, openedAt: number, click: () => Promise<void>): Promise<void> {
    const fixture = this.workspaceText;
    const lifecycle = this.matchaLifecycle;
    if (!fixture || lifecycle?.purpose !== 'workspace-folder-open' || !lifecycle.agentId || lifecycle.deleteSubmitted || !folderPath
      || workspaceDisplayKey(folderPath) !== workspaceDisplayKey(join(fixture.root, fixture.directory))
      || workspaceDisplayKey(await realpath(fixture.root)) !== workspaceDisplayKey(fixture.root)) {
      throw new Error('File-manager open requires the exact owned workspace and its visible directory row');
    }
    const marker = join(fixture.root, fixture.directory);
    if (!(await lstat(marker)).isDirectory() || workspaceDisplayKey(await realpath(marker)) !== workspaceDisplayKey(marker)) {
      throw new Error('The observed directory marker must be the original owned folder');
    }
    const { handles } = await rememberExplorerWindows();
    let beganAt: number | null = null;
    let clickFinishedAt: number | null = null;
    const failures: unknown[] = [];
    let shell: Parameters<Parameters<typeof observeWorkspaceOpenPath>[3]>[0] | undefined;
    let explorer: Awaited<ReturnType<typeof observeExplorerFolder>> | undefined;
    try {
      await observeWorkspaceOpenPath(this.electron, fixture.root, async () => {
        const at = Date.now();
        beganAt = at;
        try { await click(); } catch (error) { failures.push(error); }
        clickFinishedAt = Date.now();
        explorer = await observeExplorerFolder(fixture.root, fixture.directory, handles);
        if (explorer.candidates !== 1 || !explorer.visible || !explorer.handle || handles.includes(explorer.handle)
          || !explorer.observedAt || explorer.observedAt < at || !explorer.foundOwnedEntry
          || workspaceDisplayKey(explorer.folder ?? '') !== workspaceDisplayKey(fixture.root)) {
          failures.push(new Error('Explorer did not open a new visible view of the exact owned workspace root and its marker folder'));
        }
        if (explorer.handle && (!explorer.closed || explorer.closeError)) failures.push(new Error('The owned workspace Explorer window was not confirmed closed'));
      }, receipt => { shell = receipt; });
    } catch (error) { failures.push(error); }
    if (shell && (!shell.matchedPath || shell.result !== '')) failures.push(new Error('The native shell did not accept the exact owned workspace root'));
    const explorerFinishedAt = Date.now();
    let native: Awaited<ReturnType<Subagents['readOwnedWorkspaceFile']>> | undefined;
    try {
      native = await this.readOwnedWorkspaceFile('list-dir', 'files.listDir', '', { includeHidden: false });
      const listing = responseBody(native.reply, 200, 'Native file-manager workspace root') as { entries: unknown[] };
      if (listing.entries.filter(entry => isDeepStrictEqual(entry, { display: fixture.directory, relativePath: fixture.directory, isDirectory: true, size: 0 })).length !== 1) {
        throw new Error('The directory shown by Explorer must match the exact marker in the native workspace root');
      }
    } catch (error) { failures.push(error); }
    try {
      await writeFile(join(this.electron.outputDirectory, 'workspace-folder-open.json'), JSON.stringify({
        fixture, agentId: lifecycle.agentId, folderPath, openedAt, beganAt, clickFinishedAt, explorerFinishedAt, explorer, shell, priorWindowCount: handles.length,
        newExplorerWindow: !!explorer?.handle && !handles.includes(explorer.handle), native,
      }, null, 2), { flag: 'wx' });
    } catch (error) { failures.push(error); }
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, 'Workspace folder open, cleanup and independent evidence failures are retained');
  }

  async prepareWorkspacePreviewLimit(): Promise<WorkspaceFileFixture & { bytes: number }> {
    const fixture = { ...await this.ownWorkspaceFile('preview-limit', '超限记录.txt'), bytes: 50 * 1024 * 1024 + 1 };
    const file = await open(join(fixture.root, fixture.relativePath), 'wx');
    try { await file.truncate(fixture.bytes); } finally { await file.close(); }
    const original = await lstat(join(fixture.root, fixture.relativePath));
    await writeFile(join(this.electron.outputDirectory, 'workspace-preview-limit-fixture.json'), JSON.stringify({ fixture, diskBytes: original.size, diskMtimeMs: original.mtimeMs }, null, 2), { flag: 'wx' });
    if (!original.isFile() || original.size !== fixture.bytes) throw new Error('The test-owned file must exceed the app preview limit by one byte');
    this.workspacePreviewLimit = fixture;
    return fixture;
  }

  async observeWorkspacePreviewLimit(ui: WorkspacePreviewLimitUi): Promise<void> {
    const fixture = this.workspacePreviewLimit;
    const lifecycle = this.matchaLifecycle;
    if (!fixture || lifecycle?.purpose !== 'workspace-preview-limit' || !lifecycle.agentId || lifecycle.deleteSubmitted || !ui.selectedPath
      || workspaceDisplayKey(ui.selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))) {
      throw new Error('The preview limit observation requires the exact confirmed owned file selected in the tree');
    }
    const observedAt = Date.now();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, 'workspace-preview-limit.png'), timeout: 5_000 });
    const stat = await this.readOwnedWorkspaceFile('binary', 'files.stat', fixture.relativePath);
    const disk = await lstat(join(fixture.root, fixture.relativePath));
    await writeFile(join(this.electron.outputDirectory, 'workspace-preview-limit.json'), JSON.stringify({ fixture, agentId: lifecycle.agentId, ui, observedAt, stat, diskBytes: disk.size, diskMtimeMs: disk.mtimeMs }, null, 2), { flag: 'wx' });
    const native = responseBody(stat.reply, 200, 'Owned oversized workspace file stat') as { name?: string; isDirectory?: boolean; size?: number; mtimeMs?: number };
    if (!ui.notice || ui.bodyPreviews !== 0 || !ui.openExternallyEnabled || !ui.revealEnabled || !disk.isFile() || disk.size !== fixture.bytes
      || native.name !== fixture.file || native.isDirectory !== false || native.size !== fixture.bytes || native.mtimeMs !== Math.trunc(disk.mtimeMs)) {
      throw new Error('The oversized file must show fallback choices without constructing an inline preview, and native metadata must match the original file');
    }
  }

  async readAndScrollWorkspaceText(selector: string, openedAt: number, selectedPath: string | null, reselect?: { tab: string; main: string; side: string; selectChat: () => Promise<void>; selectFile: () => Promise<void> }): Promise<void> {
    const fixture = this.workspaceText;
    const agentId = this.matchaLifecycle?.agentId;
    if (!fixture || !agentId || !selectedPath || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))
      || reselect && this.matchaLifecycle?.purpose !== 'workspace-text-reselect') {
      throw new Error('Plain text observations require the original owned Agent and exact selected file');
    }
    const page = this.electron.page;
    const reader = page.locator(selector);
    await reader.waitFor({ state: 'visible', timeout: 15_000 });
    const snapshot = () => reader.evaluate((element: HTMLPreElement) => {
      const scroller = element.closest<HTMLElement>('[data-stable-scroll]')!;
      const content = element.firstChild!;
      const text = element.textContent ?? '';
      const tail = text.trimEnd().split('\n').at(-1)!;
      const range = document.createRange();
      const start = text.lastIndexOf(tail);
      range.setStart(content, start);
      range.setEnd(content, start + tail.length);
      const last = range.getBoundingClientRect();
      const viewport = scroller.getBoundingClientRect();
      return { at: Date.now(), text, childElements: element.childElementCount, nodeType: content.nodeType,
        editable: element.isContentEditable, whiteSpace: getComputedStyle(element).whiteSpace,
        scrollTop: scroller.scrollTop, viewportHeight: scroller.clientHeight, scrollHeight: scroller.scrollHeight,
        tailVisible: last.height > 0 && last.top >= viewport.top && last.bottom <= viewport.bottom };
    });
    const initial = await snapshot();
    await reader.hover({ position: { x: 35, y: 35 } });
    await page.mouse.wheel(0, initial.scrollHeight);
    await page.waitForFunction(selector => {
      const scroller = document.querySelector(selector)?.closest('[data-stable-scroll]');
      return scroller && scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
    }, selector, { timeout: 5_000 });
    const scrolled = await snapshot();
    const kind = reselect ? 'text-reselect' : 'text';
    await page.screenshot({ path: join(this.electron.outputDirectory, `workspace-${kind}-scrolled.png`), timeout: 5_000 });
    const phases: Record<string, unknown>[] = [];
    const errors: unknown[] = [];
    if (reselect) {
      const original = await reader.elementHandle({ timeout: 5_000 });
      try {
        const { tab, main, side } = reselect;
        const pane = page.locator(main).locator(tab);
        const counts = () => Promise.all([pane.count(), page.locator(side).locator(tab).count()]);
        const pageId = await pane.getAttribute('data-page-id', { timeout: 5_000 });
        const view = () => original.evaluate((node, selector) => {
          const panel = node.closest<HTMLElement>('[role="tabpanel"]');
          const activeReader = document.querySelector(selector);
          return { at: Date.now(), connected: node.isConnected, panelId: panel?.id, hidden: panel?.hidden,
            current: node === activeReader, text: node.textContent, scrollTop: node.closest('[data-stable-scroll]')?.scrollTop };
        }, selector);
        const before = await view();
        phases.push({ phase: 'main', pageId, counts: await counts(), ...before });
        await reselect.selectChat();
        const hidden = await view();
        phases.push({ phase: 'chat', counts: await counts(), ...hidden });
        if (!hidden.connected || !hidden.hidden || hidden.current || hidden.panelId !== before.panelId) {
          throw new Error('Returning to Chat must keep the original hidden file preview mounted');
        }
        const clickedAt = Date.now();
        await reselect.selectFile();
        await reader.waitFor({ state: 'visible', timeout: 10_000 });
        const after = await view();
        const tabCounts = await counts();
        const selected = await pane.getAttribute('aria-selected', { timeout: 5_000 });
        const reselectedId = await pane.getAttribute('data-page-id');
        phases.push({ phase: 'reselected', clickedAt, pageId: reselectedId, counts: tabCounts, selected, ...after });
        await page.screenshot({ path: join(this.electron.outputDirectory, `workspace-${kind}-reselected.png`), timeout: 5_000 });
        if (!after.connected || after.hidden || !after.current || after.panelId !== before.panelId || after.text !== before.text
          || after.scrollTop !== scrolled.scrollTop || selected !== 'true' || !isDeepStrictEqual(tabCounts, [1, 0])
          || reselectedId !== pageId) throw new Error('Selecting the same file from the tree must return to the original main preview without resetting its reading position');
      } catch (error) { errors.push(error); }
      try { await original.dispose(); } catch (error) { errors.push(error); }
    }
    try {
      const native = errors.length === 0 ? await this.readOwnedWorkspaceFile('read-text', 'files.readText', fixture.relativePath, { maxBytes: 4096 }) : null;
      const disk = await readFile(join(fixture.root, fixture.relativePath));
      const draft = { composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() };
      await writeFile(join(this.electron.outputDirectory, `workspace-${kind}.json`), JSON.stringify({ fixture, agentId, openedAt, selectedPath, initial, scrolled, ...(reselect ? { phases } : {}), native, draft }, null, 2), { flag: 'wx' });
      if (errors.length === 0 && ([initial, scrolled].some(view => view.text !== workspaceTextSource || view.childElements !== 0 || view.nodeType !== 3 || view.editable || view.whiteSpace !== 'pre')
        || initial.scrollTop !== 0 || initial.scrollHeight <= initial.viewportHeight || initial.tailVisible || !scrolled.tailVisible
        || scrolled.scrollTop <= 0 || scrolled.scrollTop + scrolled.viewportHeight < scrolled.scrollHeight - 1
        || disk.length !== fixture.bytes || createHash('sha256').update(disk).digest('hex') !== fixture.sha256
        || !native || !isDeepStrictEqual(responseBody(native.reply, 200, 'Owned native plain text source'), { name: fixture.file, content: workspaceTextSource, size: fixture.bytes })
        || draft.composer !== '' || draft.messages !== 0)) throw new Error('The plain-text preview did not preserve literal UTF-8 text and reveal its last line by scrolling');
    } catch (error) { errors.push(error); }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, 'Workspace text preview and independent evidence failures are retained');
  }

  async dragWorkspaceTextTab(kind: WorkspaceTabDragKind, selectors: { tab: string; text: string; panes: Record<'main' | 'side', { header: string; drop: string }> }, openedAt: number, selectedPath: string | null): Promise<void> {
    const fixture = this.workspaceText;
    const lifecycle = this.matchaLifecycle;
    if (!fixture || lifecycle?.purpose !== workspaceFilePurpose[kind] || !lifecycle.agentId || lifecycle.deleteSubmitted
      || !selectedPath || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))) {
      throw new Error('A real drag requires the original preview from the confirmed owned Matcha workspace');
    }
    const page = this.electron.page;
    const tab = page.locator(selectors.tab);
    const reader = page.locator(selectors.text);
    const id = await tab.getAttribute('data-page-id');
    const panelId = await tab.getAttribute('aria-controls');
    if (!id || !panelId) throw new Error('The original tab and its exact panel identity are required');
    await reader.waitFor({ state: 'visible', timeout: 5_000 });
    const original = await reader.elementHandle({ timeout: 5_000 });
    const snapshot = async () => original.evaluate((node, sideHeader) => {
      const scroller = node.closest('[data-stable-scroll]');
      const panel = node.closest<HTMLElement>('[role="tabpanel"]');
      const header = panel?.getAttribute('aria-labelledby');
      const tab = header ? document.getElementById(header) : null;
      const shell = node.closest('[data-panel-fullscreen]');
      const pane = tab?.closest('[data-workspace-pane]');
      const side = panel?.parentElement?.querySelector<HTMLElement>(sideHeader);
      return { at: Date.now(), connected: node.isConnected, panelId: panel?.id, pageId: tab?.getAttribute('data-page-id'),
        pane: pane?.getAttribute('data-workspace-pane'), selected: tab?.getAttribute('aria-selected'),
        focused: !!tab && tab === document.activeElement, hidden: panel?.hidden, inert: panel?.inert, text: node.textContent,
        scrollTop: scroller?.scrollTop, scrollRange: scroller ? scroller.scrollHeight - scroller.clientHeight : null,
        fullscreen: shell?.getAttribute('data-panel-fullscreen'), shell: shell?.getBoundingClientRect().toJSON(),
        sideHeaderWidth: shell?.querySelector(sideHeader)?.getBoundingClientRect().width,
        sideVisible: !!side && !side.hidden && !side.inert && side.getBoundingClientRect().width > 0,
        messages: document.querySelectorAll('[data-testid="chat-message-stack"] [data-chat-item-kind="user-message"]').length };
    }, selectors.panes.side.header);
    const observations: Record<string, unknown>[] = [];
    const cancel = kind === 'tab-fullscreen-drag-cancel';
    const fullscreen = cancel || kind === 'tab-fullscreen-drag';
    const closedSide = kind === 'tab-closed-side-drag';
    const toMain = { from: 'side', to: 'main' } as const;
    const toSide = { from: 'main', to: 'side' } as const;
    const moves = fullscreen ? [toMain] : closedSide ? [toSide] : [toMain, toSide];
    const errors: unknown[] = [];
    try {
      await reader.hover({ position: { x: 35, y: 35 } });
      await page.mouse.wheel(0, 380);
      await page.waitForFunction(selector => (document.querySelector(selector)?.closest('[data-stable-scroll]')?.scrollTop ?? 0) > 0, selectors.text, { timeout: 5_000 });
      const initial = await snapshot();
      const sideDropCount = closedSide ? await page.locator(selectors.panes.side.drop).count() : undefined;
      observations.push({ phase: 'initial', ...initial, sideDropCount });
      if (initial.pane !== moves[0].from || initial.text !== workspaceTextSource || !initial.scrollTop) throw new Error('The original file must be open and measurably scrolled');
      if (closedSide) {
        if (initial.sideVisible || sideDropCount !== 0 || initial.selected !== 'true' || initial.hidden || initial.inert) {
          throw new Error('The drag must start with the original preview in the main pane and the side pane closed');
        }
        await page.screenshot({ path: join(this.electron.outputDirectory, `workspace-${kind}-closed.png`), timeout: 5_000 });
      }
      if (fullscreen && (initial.fullscreen !== 'true' || !initial.shell || !initial.sideHeaderWidth || Math.abs(initial.sideHeaderWidth - initial.shell.width) > 1)) {
        throw new Error('The original file must occupy the fullscreen workspace');
      }
      for (const { from, to } of moves) {
        const label = page.locator(selectors.panes[from].header).locator(selectors.tab).locator('> span');
        const box = await label.boundingBox({ timeout: 5_000 });
        if (!box) throw new Error(`The owned tab is not visible in ${from}`);
        const destination = page.locator(selectors.panes[to].drop);
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        const startedAt = Date.now();
        observations.push({ phase: `start-${to}`, from, to, startedAt, x, y });
        await page.mouse.move(x, y);
        await page.mouse.down();
        try {
          await page.mouse.move(x, y + 20, { steps: 4 });
          await destination.waitFor({ state: 'visible', timeout: 5_000 });
          if (closedSide) {
            await page.waitForFunction(selector => {
              const zone = document.querySelector(selector);
              if (!zone) return false;
              const { x, y, width, height } = zone.getBoundingClientRect();
              return width > 4 && height > 0 && zone.contains(document.elementFromPoint(x + width / 2 + 2, y + height / 2));
            }, selectors.panes[to].drop, { timeout: 5_000 });
          }
          const target = await destination.boundingBox();
          if (!target) throw new Error(`No visible drop target in ${to}`);
          const point = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
          await page.mouse.move(point.x, point.y, { steps: 8 });
          await page.mouse.move(point.x + 2, point.y);
          const during = fullscreen || closedSide ? await snapshot() : undefined;
          const overTarget = closedSide ? await destination.evaluate((element, { x, y }) => element.contains(document.elementFromPoint(x + 2, y)), point) : undefined;
          observations.push({ phase: `target-${to}`, target, point, label: await destination.innerText({ timeout: 2_000 }), during, overTarget });
          await page.screenshot({ path: join(this.electron.outputDirectory, `workspace-${kind}-target-${to}.png`), timeout: 5_000 });
          if (closedSide && (!overTarget || !during?.sideVisible || !during.connected || during.pane !== from || during.panelId !== panelId
            || during.pageId !== id || during.selected !== 'true' || during.hidden || during.inert || during.scrollTop !== initial.scrollTop || during.text !== initial.text)) {
            throw new Error('While holding the mouse, the side drop target must be reachable and the original preview must still be in the main pane');
          }
          if (fullscreen) {
            if (!during?.shell || during.fullscreen !== 'true' || !during.connected || during.pane !== from
              || during.panelId !== panelId || during.scrollTop !== initial.scrollTop
              || Math.abs(target.x - during.shell.x) > 1 || Math.abs(target.width * 2 - during.shell.width) > 2) {
              throw new Error('The drag must keep the original fullscreen preview and offer its left half as the main-pane drop target');
            }
            if (cancel) {
              const release = { x: (target.x + target.width + during.shell.right) / 2, y: point.y };
              await page.mouse.move(release.x - 2, release.y, { steps: 8 });
              await page.mouse.move(release.x, release.y);
              const overTarget = await destination.evaluate((element, { x, y }) => element.contains(document.elementFromPoint(x, y)), release);
              const outside = await snapshot();
              observations.push({ phase: 'outside-main', point: release, overTarget, ...outside });
              await page.screenshot({ path: join(this.electron.outputDirectory, `workspace-${kind}-outside-main.png`), timeout: 5_000 });
              if (overTarget || outside.fullscreen !== 'true' || outside.pane !== from || outside.scrollTop !== initial.scrollTop) {
                throw new Error('The mouse must leave the drop target without moving the fullscreen preview');
              }
            }
          }
        } catch (error) { errors.push(error); }
        finally {
          try {
            const releasedAt = Date.now();
            await page.mouse.up();
            if (closedSide) observations.push({ phase: 'release-side', releasedAt, endedAt: Date.now() });
          } catch (error) { errors.push(error); }
        }
        if (errors.length) throw errors.pop();
        if (!cancel) await page.locator(selectors.panes[to].header).locator(selectors.tab).waitFor({ state: 'visible', timeout: 8_000 });
        await destination.waitFor({ state: 'detached', timeout: 5_000 });
        const view = await snapshot();
        const phase = cancel ? 'cancelled' : `dropped-in-${to}`;
        observations.push({ phase, ...view });
        await page.screenshot({ path: join(this.electron.outputDirectory, `workspace-${kind}-${cancel ? phase : to}.png`), timeout: 5_000 });
        if (cancel && (view.fullscreen !== 'true' || !isDeepStrictEqual(view.shell, initial.shell) || view.sideHeaderWidth !== initial.sideHeaderWidth)) {
          throw new Error('Releasing outside the main drop target must keep the fullscreen workspace');
        }
        if (fullscreen && !cancel && (view.fullscreen !== 'false' || !view.sideHeaderWidth || !view.shell || view.sideHeaderWidth >= view.shell.width - 1)) {
          throw new Error('Dropping into the main pane must restore the split workspace');
        }
        if (!view.connected || view.pane !== (cancel ? from : to) || view.pageId !== id || view.panelId !== panelId || view.selected !== 'true'
          || view.hidden || view.inert || (!cancel && !view.focused) || view.text !== initial.text || view.scrollTop !== initial.scrollTop
          || view.messages !== 0 || await tab.count() !== 1) throw new Error(`Workspace drag did not preserve the original scrolled file after ${phase}`);
      }
      const native = await this.readOwnedWorkspaceFile('read-text', 'files.readText', fixture.relativePath, { maxBytes: 4096 });
      const disk = await readFile(join(fixture.root, fixture.relativePath));
      const diskSha256 = createHash('sha256').update(disk).digest('hex');
      observations.push({ phase: 'source', native, diskSha256 });
      if (diskSha256 !== fixture.sha256 || !isDeepStrictEqual(responseBody(native.reply, 200, 'Original native workspace text'), { name: fixture.file, content: initial.text, size: fixture.bytes })) {
        throw new Error('The dragged preview did not preserve its original native bytes');
      }
    } catch (error) { errors.push(error); }
    try {
      await writeFile(join(this.electron.outputDirectory, `workspace-${kind}.json`), JSON.stringify({ fixture, agentId: lifecycle.agentId, openedAt, selectedPath, observations }, null, 2), { flag: 'wx' });
    } catch (error) { errors.push(error); }
    try { await original.dispose(); } catch (error) { errors.push(error); }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, 'Workspace tab drag and evidence cleanup failures are retained');
  }

  async prepareWorkspaceMarkdown(): Promise<WorkspaceFileBytes> {
    const owned = await this.ownWorkspaceFile('markdown', '收班指南.md');
    const source = Buffer.from(workspaceMarkdownSource, 'utf8');
    await writeFile(join(owned.root, owned.relativePath), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, 'workspace-markdown-source.md'), source, { flag: 'wx' });
    this.workspaceMarkdown = { ...owned, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
    return this.workspaceMarkdown;
  }

  async observeWorkspaceMarkdown(selector: string, phase: 'initial' | 'expanded' | 'collapsed', openedAt: number, selectedPath: string | null): Promise<void> {
    const fixture = this.workspaceMarkdown;
    const agentId = this.matchaLifecycle?.agentId;
    if (!fixture || !agentId || !selectedPath || workspaceDisplayKey(selectedPath) !== workspaceDisplayKey(join(fixture.root, fixture.relativePath))) {
      throw new Error('Markdown disclosure observations require the original owned file and its exact selected path');
    }
    const page = this.electron.page;
    const reader = page.locator(selector);
    const view = await reader.evaluate(element => {
      const details = element.querySelector('details');
      const summary = details?.querySelector('summary');
      return { at: Date.now(), html: element.innerHTML, editable: (element as HTMLElement).isContentEditable,
        open: details?.open ?? null, summaryFocused: summary === document.activeElement };
    });
    const bodyVisible = await reader.locator('details strong').isVisible();
    const outsideVisible = await reader.getByText('交接内容仅供查阅。', { exact: true }).isVisible();
    const native = phase === 'collapsed' ? await this.readOwnedWorkspaceFile('read-text', 'files.readText', fixture.relativePath, { maxBytes: 4096 }) : null;
    const diskSha256 = native ? createHash('sha256').update(await readFile(join(fixture.root, fixture.relativePath))).digest('hex') : null;
    const draft = { composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() };
    await writeFile(join(this.electron.outputDirectory, `workspace-markdown-${phase}.json`), JSON.stringify({ fixture, agentId, openedAt, selectedPath, view, bodyVisible, outsideVisible, native, diskSha256, draft }, null, 2), { flag: 'wx' });
    await reader.screenshot({ path: join(this.electron.outputDirectory, `workspace-markdown-${phase}.png`), timeout: 5_000 });
    if (view.editable || view.open !== (phase === 'expanded') || bodyVisible !== (phase === 'expanded') || !outsideVisible
      || (phase === 'collapsed' && !view.summaryFocused) || draft.composer !== '' || draft.messages !== 0
      || (native && (diskSha256 !== fixture.sha256 || !isDeepStrictEqual(responseBody(native.reply, 200, 'Owned native Markdown source'), { name: fixture.file, content: workspaceMarkdownSource, size: fixture.bytes })))) {
      throw new Error(`The ${phase} Markdown disclosure or its original native source did not match`);
    }
  }

  async prepareWorkspaceFileIdentity(): Promise<{ first: WorkspaceFileBytes; second: WorkspaceFileBytes }> {
    const owned = await this.ownWorkspaceFile('identity', '交接记录.txt');
    const write = async (part: 'first' | 'second', content: string) => {
      const relativePath = `${owned.directory}/${part}/${owned.file}`;
      await mkdir(join(owned.root, owned.directory, part));
      const bytes = Buffer.from(content, 'utf8');
      await writeFile(join(owned.root, relativePath), bytes, { flag: 'wx' });
      await writeFile(join(this.electron.outputDirectory, `workspace-file-identity-${part}-source.txt`), bytes, { flag: 'wx' });
      return { ...owned, relativePath, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
    };
    const first = await write('first', '早班交接\n抹茶罐：3 个\n');
    const second = await write('second', '晚班交接\n焙茶罐：8 个\n');
    this.workspaceIdentity = { first, second };
    return this.workspaceIdentity;
  }

  async observeWorkspaceFileIdentity(phase: WorkspaceFileIdentityPhase, selectors: { active: string; first: string; second: string; text: string; directory: string }, actedAt: number, treePath: string | null): Promise<void> {
    const fixtures = this.workspaceIdentity;
    const agentId = this.matchaLifecycle?.agentId;
    if (!fixtures || !agentId) throw new Error('File identity observations require both original files under the exact owned Agent');
    const page = this.electron.page;
    const view = await page.locator(selectors.active).evaluate((active, { first, second, text, directory }) => {
      const read = (selector: string) => Array.from(document.querySelectorAll(selector), tab => {
        const panelId = tab.getAttribute('aria-controls');
        const panel = panelId && document.getElementById(panelId);
        return { id: tab.getAttribute('data-page-id'), label: tab.querySelector('span')?.textContent,
          selected: tab.getAttribute('aria-selected') === 'true', panelId,
          hidden: panel instanceof HTMLElement ? panel.hidden : null, text: panel ? panel.querySelector(text)?.textContent ?? null : null };
      });
      return { at: Date.now(), activeText: active.textContent, first: read(first), second: read(second), directory: read(directory) };
    }, selectors);
    const opened = phase === 'first-opened' ? 'first' : phase === 'second-opened' ? 'second' : null;
    const source = async (part: 'first' | 'second') => readFile(join(fixtures[part].root, fixtures[part].relativePath));
    const [first, second] = await Promise.all([source('first'), source('second')]);
    const native = phase === 'second-closed' ? await Promise.all([
      this.readOwnedWorkspaceFile('read-text', 'files.readText', fixtures.first.relativePath, { maxBytes: 1024 }),
      this.readOwnedWorkspaceFile('read-text', 'files.readText', fixtures.second.relativePath, { maxBytes: 1024 }),
    ]) : [];
    const disk = { first: createHash('sha256').update(first).digest('hex'), second: createHash('sha256').update(second).digest('hex') };
    const draft = { composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() };
    await writeFile(join(this.electron.outputDirectory, `workspace-file-identity-${phase}.json`), JSON.stringify({ phase, agentId, fixtures, actedAt, treePath, view, native, disk, draft }, null, 2), { flag: 'wx' });
    if (['second-opened', 'directory-closed', 'second-closed'].includes(phase)) await page.screenshot({ path: join(this.electron.outputDirectory, `workspace-file-identity-${phase}.png`), timeout: 5_000 });
    const firstActive = phase !== 'second-opened' && phase !== 'second-reselected' && phase !== 'directory-closed';
    const hasDirectory = phase !== 'directory-closed' && phase !== 'second-closed';
    const hasSecond = phase !== 'first-opened' && phase !== 'second-closed';
    const matchingTab = (tabs: typeof view.first, part: 'first' | 'second', selected: boolean, content: Buffer) => tabs.length === 1
      && tabs[0].label === fixtures[part].file && tabs[0].selected === selected && tabs[0].hidden === !selected && tabs[0].text === content.toString('utf8');
    const selectedFixture = opened ? fixtures[opened] : null;
    if ((selectedFixture && (!treePath || workspaceDisplayKey(treePath) !== workspaceDisplayKey(join(selectedFixture.root, selectedFixture.relativePath))))
      || disk.first !== fixtures.first.sha256 || disk.second !== fixtures.second.sha256
      || view.activeText !== (firstActive ? first : second).toString('utf8') || !matchingTab(view.first, 'first', firstActive, first)
      || view.directory.length !== Number(hasDirectory) || view.directory.some(tab => tab.selected || tab.hidden !== true)
      || (hasSecond ? !matchingTab(view.second, 'second', !firstActive, second) || view.first[0].panelId === view.second[0].panelId : view.second.length !== 0)
      || native.some((read, index) => {
        const file = index === 0 ? fixtures.first : fixtures.second;
        return !isDeepStrictEqual(responseBody(read.reply, 200, 'Owned native same-name file'), { name: file.file, content: (index === 0 ? first : second).toString('utf8'), size: file.bytes });
      }) || draft.composer !== '' || draft.messages !== 0) throw new Error(`The ${phase} workspace file tabs do not preserve both exact file identities`);
  }

  async prepareWorkspaceAgentSwitch() {
    const primary = await this.ownWorkspaceFile('agent-switch', '交接记录.txt');
    const peer = await this.ownWorkspaceFile('agent-switch', primary.file, 'peer', primary.directory);
    const write = async (slot: MatchaAgentSlot, fixture: WorkspaceFileFixture, source: string) => {
      const bytes = Buffer.from(source, 'utf8');
      await writeFile(join(fixture.root, fixture.relativePath), bytes, { flag: 'wx' });
      await writeFile(join(this.electron.outputDirectory, `workspace-agent-switch-${slot}-source.txt`), bytes, { flag: 'wx' });
      return { ...fixture, agentId: this.matchaLifecycles[slot]!.agentId!, source, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
    };
    const fixtures = {
      primary: await write('primary', primary, '早班交接\n抹茶罐：3 个\n'),
      peer: await write('peer', peer, '晚班交接\n焙茶罐：8 个\n请交还量匙。\n'),
    };
    this.workspaceAgentSwitch = { fixtures };
    await writeFile(join(this.electron.outputDirectory, 'workspace-agent-switch-fixtures.json'), JSON.stringify(fixtures, null, 2), { flag: 'wx' });
    return fixtures;
  }

  async observeWorkspaceAgentSwitch(phase: WorkspaceAgentSwitchPhase, selectors: { directory: string; preview: string; text: string }, actedAt: number, path: string | null): Promise<void> {
    const state = this.workspaceAgentSwitch;
    if (!state) throw new Error('Agent switching evidence requires both confirmed managed workspaces');
    const fixture = state.fixtures[phase.startsWith('peer-') ? 'peer' : 'primary'];
    const tree = phase.endsWith('-tree');
    const page = this.electron.page;
    if (!tree) await page.locator(selectors.text).waitFor({ state: 'visible', timeout: 5_000 });
    const view = await page.evaluate(({ directory, preview, text }) => {
      const tabs = (selector: string) => Array.from(document.querySelectorAll(selector), tab => {
        const panelId = tab.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;
        return { id: tab.getAttribute('data-page-id'), selected: tab.getAttribute('aria-selected'), panelId,
          panelLinked: panel?.getAttribute('aria-labelledby') === tab.id, hidden: panel?.hidden, inert: panel?.inert };
      });
      return { at: Date.now(), directory: tabs(directory), previews: tabs(preview), text: document.querySelector(text)?.textContent ?? null,
        composer: document.querySelector<HTMLTextAreaElement>('[data-testid="chat-composer-input"]')?.value,
        messages: document.querySelectorAll('[data-testid="chat-message-stack"] [data-chat-item-kind="user-message"]').length };
    }, selectors);
    const folder = view.directory[0];
    const preview = view.previews[0];
    const pageId = JSON.parse(preview?.id ?? 'null') as [string, string, string, string, string] | null;
    const scope = pageId ? JSON.parse(pageId[2]) : null;
    if (phase === 'primary-opened') { state.directoryPanel = folder?.panelId ?? undefined; state.primaryPreview = preview?.id ?? undefined; }
    const native = [];
    const disk: Pick<WorkspaceFileBytes, 'bytes' | 'sha256'>[] = [];
    if (phase === 'primary-reopened') {
      for (const slot of ['primary', 'peer'] as const) {
        const file = state.fixtures[slot];
        const listing = await this.readOwnedWorkspaceFile('list-dir', 'files.listDir', file.directory, { includeHidden: false }, slot);
        const text = await this.readOwnedWorkspaceFile('read-text', 'files.readText', file.relativePath, { maxBytes: 1024 }, slot);
        native.push({ listing, text });
        const bytes = await readFile(join(file.root, file.relativePath));
        disk.push({ bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
      }
    }
    await writeFile(join(this.electron.outputDirectory, `workspace-agent-switch-${phase}.json`), JSON.stringify({ phase, actedAt, path, agentId: fixture.agentId, view, native, disk }, null, 2), { flag: 'wx' });
    const correctDirectory = view.directory.length === 1 && !!state.directoryPanel && folder.panelId === state.directoryPanel && folder.panelLinked
      && folder.selected === String(tree) && folder.hidden === !tree && folder.inert === !tree;
    const expectedPath = join(fixture.root, tree ? fixture.directory : fixture.relativePath);
    const correctPreview = tree ? view.previews.length === 0 && view.text === null
      : view.previews.length === 1 && preview.selected === 'true' && preview.panelLinked && !preview.hidden && !preview.inert
        && pageId?.[0] === 'files' && scope?.kind === 'agent' && scope.agentId === fixture.agentId
        && scope.endpoint?.runtimeAdapterId === nativeEndpoint.runtimeAdapterId && scope.endpoint.runtimeInstanceId === nativeEndpoint.runtimeInstanceId
        && pageId[3] === workspaceDisplayKey(fixture.root) && pageId[4] === fixture.relativePath && view.text === fixture.source
        && (phase === 'peer-opened' ? preview.id !== state.primaryPreview : preview.id === state.primaryPreview);
    const correctNative = native.every(({ listing, text }, index) => {
      const file = index === 0 ? state.fixtures.primary : state.fixtures.peer;
      return disk[index].bytes === file.bytes && disk[index].sha256 === file.sha256
        && isDeepStrictEqual(responseBody(listing.reply, 200, 'Scoped native directory'), { entries: [{ display: file.file, relativePath: file.relativePath, isDirectory: false, size: file.bytes }] })
        && isDeepStrictEqual(responseBody(text.reply, 200, 'Scoped native text'), { name: file.file, content: file.source, size: file.bytes });
    });
    if (!path || workspaceDisplayKey(path) !== workspaceDisplayKey(expectedPath) || !correctDirectory || !correctPreview || !correctNative || view.composer !== '' || view.messages !== 0) {
      throw new Error(`Workspace ${phase} did not preserve the directory page while isolating the Agent tree and preview`);
    }
  }

  async prepareWorkspaceTabOverflow() {
    const names = Array.from({ length: 50 }, (_, index) => `交接-${String(index + 1).padStart(2, '0')}.txt`);
    const fixture = await this.ownWorkspaceFile('tab-overflow', names[0]);
    await Promise.all(names.map((name, index) => writeFile(join(fixture.root, fixture.directory, name), `茶室交接 ${index + 1}\n`, { flag: 'wx' })));
    return { fixture, names };
  }

  async readWorkspaceTabOverflow(names: readonly string[], fixture: WorkspaceFileFixture) {
    const listing = await this.readOwnedWorkspaceFile('list-dir', 'files.listDir', fixture.directory, { includeHidden: false });
    const texts = [];
    for (const name of [names[0], names.at(-1)!]) {
      texts.push(await this.readOwnedWorkspaceFile('read-text', 'files.readText', `${fixture.directory}/${name}`, { maxBytes: 1024 }));
    }
    const sources = await Promise.all(names.map(async name => ({ name, content: await readFile(join(fixture.root, fixture.directory, name), 'utf8') })));
    await writeFile(join(this.electron.outputDirectory, 'workspace-tab-overflow-source.json'), JSON.stringify({ fixture, sources, listing, texts }, null, 2), { flag: 'wx' });
    const directory = responseBody(listing.reply, 200, 'Native overflow workspace listing') as { entries: unknown[] };
    const expected = sources.map(({ name, content }, index) => {
      if (content !== `茶室交接 ${index + 1}\n`) throw new Error('An owned overflow fixture no longer contains its original bytes');
      return { display: name, relativePath: `${fixture.directory}/${name}`, isDirectory: false, size: Buffer.byteLength(content) };
    });
    if (!Array.isArray(directory.entries) || directory.entries.length !== names.length
      || expected.some(file => !directory.entries.some(entry => isDeepStrictEqual(entry, file)))
      || texts.some((value, index) => {
        const source = sources[index === 0 ? 0 : sources.length - 1];
        return !isDeepStrictEqual(responseBody(value.reply, 200, 'Native overflow preview text'), { ...source, size: Buffer.byteLength(source.content) });
      })) throw new Error('The native overflow workspace does not contain the exact original files');
    return [sources[0].content, sources.at(-1)!.content] as const;
  }

  async recordWorkspaceTabOverflowOpening(opened: { id: string | null; path: string | null; panel: string | null }[], fixture: WorkspaceFileFixture, names: readonly string[], actedAt: number, boundary: unknown): Promise<void> {
    const observedAt = Date.now();
    const root = workspaceDisplayKey(fixture.root);
    await writeFile(join(this.electron.outputDirectory, `workspace-tab-overflow-opened-${opened.length}.json`), JSON.stringify({ actedAt, observedAt, fixture, opened, boundary }, null, 2), { flag: 'wx' });
    if (new Set(opened.map(tab => tab.id)).size !== opened.length || new Set(opened.map(tab => tab.panel)).size !== opened.length || opened.some(({ id, path, panel }, index) => {
      const relativePath = `${fixture.directory}/${names[index]}`;
      const parts = JSON.parse(id ?? 'null') as [string, string, string, string, string] | null;
      const scope = parts && JSON.parse(parts[2]);
      return !path || !panel || workspaceDisplayKey(path) !== `${root}/${relativePath}` || parts?.[0] !== 'files'
        || parts[3] !== root || parts[4] !== relativePath || scope?.kind !== 'agent'
        || scope.agentId !== this.matchaLifecycle?.agentId || scope.endpoint?.kind !== nativeEndpoint.kind
        || scope.endpoint.runtimeAdapterId !== nativeEndpoint.runtimeAdapterId || scope.endpoint.runtimeInstanceId !== nativeEndpoint.runtimeInstanceId;
    })) throw new Error('Overflow opens require distinct previews of the exact owned workspace files');
  }

  async observeWorkspaceTabOverflow(tabSelector: string, previewSelector: string, triggerSelector: string) {
    const state = await this.electron.page.evaluate(({ tabSelector, previewSelector, triggerSelector }) => ({
      at: Date.now(),
      tabs: Array.from(document.querySelectorAll(tabSelector), tab => ({ id: tab.getAttribute('data-page-id'), selected: tab.getAttribute('aria-selected') === 'true',
        panel: tab.getAttribute('aria-controls') })),
      text: document.querySelector(previewSelector)?.textContent ?? null,
      expanded: document.querySelector(triggerSelector)?.getAttribute('aria-expanded') ?? null,
      triggerFocused: document.activeElement?.matches(triggerSelector) === true,
      errors: Array.from(document.querySelectorAll('li[data-sonner-toast][data-type="error"][data-visible="true"][data-removed="false"] [data-title]'), element => element.textContent ?? ''),
      draft: document.querySelector<HTMLTextAreaElement>('[data-testid="chat-composer-input"]')?.value,
      messages: document.querySelectorAll('[data-testid="chat-message-stack"] [data-chat-item-kind="user-message"]').length,
    }), { tabSelector, previewSelector, triggerSelector });
    const active = state.tabs.filter(tab => tab.selected);
    if (active.length !== 1 || !active[0].panel || state.draft !== '' || state.messages !== 0) {
      throw new Error('Overflow selection must leave one exact side preview and the original empty draft');
    }
    return { ...state, active: active[0] };
  }

  async recordWorkspaceTabOverflow(phase: string, facts: unknown): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, `workspace-tab-overflow-${phase}.json`), JSON.stringify(facts, null, 2), { flag: 'wx' });
  }

  async prepareWorkspaceDirectoryTree(): Promise<WorkspaceFileBytes> {
    const folder = await this.ownWorkspaceFile('directory-tree', '交接清单.txt');
    const fixture = { ...folder, relativePath: `${folder.directory}/班次/${folder.file}` };
    const source = Buffer.from('抹茶交接\n完成盘点。\n', 'utf8');
    for (const child of ['班次', '空目录']) await mkdir(join(fixture.root, fixture.directory, child));
    await writeFile(join(fixture.root, fixture.relativePath), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, 'workspace-directory-tree-source.txt'), source, { flag: 'wx' });
    this.workspaceDirectoryTree = { ...fixture, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
    return this.workspaceDirectoryTree;
  }

  async observeWorkspaceDirectoryTree(phase: WorkspaceDirectoryTreePhase, ui: WorkspaceDirectoryTreeUi): Promise<void> {
    const fixture = this.workspaceDirectoryTree;
    const lifecycle = this.matchaLifecycle;
    if (!fixture || lifecycle?.purpose !== 'workspace-directory-tree' || !lifecycle.agentId || lifecycle.deleteSubmitted) {
      throw new Error('Directory observations require the exact confirmed owned tree');
    }
    const folder = fixture.directory;
    const nested = `${folder}/班次`;
    const empty = `${folder}/空目录`;
    const parentExpanded = phase !== 'root-ready' && phase !== 'folder-collapsed';
    const fileVisible = phase === 'nested-expanded' || phase === 'folder-reopened' || phase === 'empty-expanded';
    const expected = { folder: [folder], nested: parentExpanded ? [nested] : [], empty: parentExpanded ? [empty] : [], file: fileVisible ? [fixture.relativePath] : [] };
    const observedAt = Date.now();
    await writeFile(join(this.electron.outputDirectory, `workspace-directory-tree-${phase}.json`), JSON.stringify({ fixture, agentId: lifecycle.agentId, phase, ...ui, observedAt }, null, 2), { flag: 'wx' });
    if (phase === 'folder-collapsed' || phase === 'empty-expanded') {
      await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `workspace-directory-tree-${phase}.png`), timeout: 5_000 });
    }
    for (const key of ['folder', 'nested', 'empty', 'file'] as const) {
      if (!isDeepStrictEqual(ui.paths[key].map(path => path && workspaceDisplayKey(path)), expected[key].map(path => workspaceDisplayKey(join(fixture.root, path))))) {
        throw new Error(`The ${phase} workspace tree showed unexpected ${key} paths`);
      }
    }
  }

  async readWorkspaceDirectoryTree(): Promise<void> {
    const fixture = this.workspaceDirectoryTree;
    if (!fixture) throw new Error('The owned directory fixture is required');
    const nested = `${fixture.directory}/班次`;
    const empty = `${fixture.directory}/空目录`;
    const paths = [fixture.directory, nested, empty];
    const expected = [
      [{ display: '班次', relativePath: nested, isDirectory: true, size: 0 }, { display: '空目录', relativePath: empty, isDirectory: true, size: 0 }],
      [{ display: fixture.file, relativePath: fixture.relativePath, isDirectory: false, size: fixture.bytes }],
      [],
    ];
    const listing = [];
    for (const path of paths) listing.push(await this.readOwnedWorkspaceFile('list-dir', 'files.listDir', path, { includeHidden: false }));
    const disk = await readFile(join(fixture.root, fixture.relativePath));
    const diskSha256 = createHash('sha256').update(disk).digest('hex');
    const diskNames = await Promise.all(paths.map(path => readdir(join(fixture.root, path))));
    await writeFile(join(this.electron.outputDirectory, 'workspace-directory-tree-source.json'), JSON.stringify({ fixture, listing, diskSha256, diskNames }, null, 2), { flag: 'wx' });
    if (disk.length !== fixture.bytes || diskSha256 !== fixture.sha256 || !isDeepStrictEqual(diskNames.map(names => names.sort()), expected.map(entries => entries.map(entry => entry.display).sort()))) {
      throw new Error('The original owned directory tree changed during browsing');
    }
    for (const [index, receipt] of listing.entries()) {
      if (!isDeepStrictEqual(responseBody(receipt.reply, 200, 'Owned native workspace directory'), { entries: expected[index] })) {
        throw new Error(`Native directory ${paths[index]} did not match the owned tree`);
      }
    }
  }

  async prepareWorkspaceDirectoryRetry(): Promise<WorkspaceFileBytes> {
    const owned = await this.ownWorkspaceFile('directory-retry', '交接清单.txt');
    const source = Buffer.from('目录恢复后可见，未打开正文。\n', 'utf8');
    await writeFile(join(owned.root, owned.relativePath), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, 'workspace-directory-retry-source.txt'), source, { flag: 'wx' });
    return this.workspaceDirectoryRetry = { ...owned, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
  }

  async changeOwnedDirectoryForRetry(action: 'replace' | 'restore'): Promise<void> {
    const fixture = this.workspaceDirectoryRetry;
    const lifecycle = this.matchaLifecycle;
    if (!fixture || lifecycle?.purpose !== 'workspace-directory-retry' || lifecycle.workspace !== fixture.root || lifecycle.deleteSubmitted
      || (action === 'replace' ? fixture.displacedAt !== undefined : fixture.displacedAt === undefined || fixture.restoredAt !== undefined)) {
      throw new Error('Only the directory of this confirmed Agent may be changed once and restored');
    }
    const folder = join(fixture.root, fixture.directory);
    const moved = `${folder}-original`;
    const blocker = 'Owned E2E marker; this path is temporarily a file.\n';
    const original = action === 'replace' ? folder : moved;
    if (await realpath(original) !== original || !(await lstat(original)).isDirectory()
      || !isDeepStrictEqual(await readdir(original), [fixture.file])
      || createHash('sha256').update(await readFile(join(original, fixture.file))).digest('hex') !== fixture.sha256) {
      throw new Error('The original owned directory or source changed');
    }
    if (action === 'replace') {
      if ((await readdir(fixture.root)).includes(`${fixture.directory}-original`)) throw new Error('The owned backup name is already in use');
      await rename(folder, moved);
      await writeFile(folder, blocker, { flag: 'wx' });
      fixture.displacedAt = Date.now();
    } else {
      const file = await lstat(folder);
      if (!file.isFile() || file.isSymbolicLink() || await readFile(folder, 'utf8') !== blocker) throw new Error('Only the exact owned placeholder may be removed');
      await unlink(folder);
      await rename(moved, folder);
      fixture.restoredAt = Date.now();
    }
    await writeFile(join(this.electron.outputDirectory, `workspace-directory-retry-${action}.json`), JSON.stringify({ fixture, agentId: lifecycle.agentId }, null, 2), { flag: 'wx' });
  }

  async observeWorkspaceDirectoryRetry(ui: { path: string; message: string } | { filePath: string | null }): Promise<void> {
    const fixture = this.workspaceDirectoryRetry;
    const agentId = this.matchaLifecycle?.agentId;
    if (!fixture || !agentId) throw new Error('The confirmed directory fixture is required');
    const failed = 'path' in ui;
    const phase = failed ? 'rejected' : 'recovered';
    const folder = join(fixture.root, fixture.directory);
    const observedAt = Date.now();
    const disk = await lstat(folder);
    const source = failed ? null : await readFile(join(fixture.root, fixture.relativePath));
    const native = await this.readOwnedWorkspaceFile('list-dir', 'files.listDir', fixture.directory, { includeHidden: false });
    await writeFile(join(this.electron.outputDirectory, `workspace-directory-retry-${phase}.json`), JSON.stringify({
      agentId, fixture, ui, observedAt, diskKind: disk.isDirectory() ? 'directory' : disk.isFile() ? 'file' : 'other',
      sourceSha256: source && createHash('sha256').update(source).digest('hex'), native,
    }, null, 2), { flag: 'wx' });
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `workspace-directory-retry-${phase}.png`), timeout: 5_000 });
    if (failed) {
      if (workspaceDisplayKey(ui.path) !== workspaceDisplayKey(folder) || !disk.isFile()
        || !isDeepStrictEqual(responseBody(native.reply, 422, 'Owned workspace path that is not a directory'), { success: false, error: 'Workspace directory target is not a directory' })) {
        throw new Error('The displayed directory failure did not match the exact rejected native target');
      }
    } else if (!ui.filePath || workspaceDisplayKey(ui.filePath) !== workspaceDisplayKey(join(folder, fixture.file)) || !disk.isDirectory()
      || source?.length !== fixture.bytes || createHash('sha256').update(source).digest('hex') !== fixture.sha256
      || !isDeepStrictEqual(responseBody(native.reply, 200, 'Restored owned directory'), { entries: [{ display: fixture.file, relativePath: fixture.relativePath, isDirectory: false, size: fixture.bytes }] })) {
      throw new Error('The retried tree did not show the original native directory and file');
    }
  }

  async prepareWorkspaceRename(kind: WorkspaceRenameKind): Promise<{ original: WorkspaceFileBytes; renamed: WorkspaceFileBytes }> {
    const owned = await this.ownWorkspaceFile(kind, '交接草稿.txt');
    const source = Buffer.from('茶室交接\n茶具已归位，晚班继续。\n', 'utf8');
    const original = { ...owned, bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
    const file = '交接定稿.txt';
    const renamed = { ...original, file, relativePath: `${original.directory}/${file}` };
    await writeFile(join(owned.root, owned.relativePath), source, { flag: 'wx' });
    await writeFile(join(this.electron.outputDirectory, `workspace-${kind}-source.txt`), source, { flag: 'wx' });
    this.workspaceRename = { kind, original, renamed };
    return this.workspaceRename;
  }

  async renameOwnedWorkspaceFile(): Promise<void> {
    const state = this.workspaceRename;
    const lifecycle = this.matchaLifecycle;
    if (!state || state.renamedAt !== undefined || lifecycle?.purpose !== workspaceFilePurpose[state.kind] || !lifecycle.agentId || lifecycle.deleteSubmitted) {
      throw new Error('Only the original confirmed workspace fixture can be renamed');
    }
    const { original, renamed } = state;
    const directory = join(original.root, original.directory);
    const source = join(original.root, original.relativePath);
    const metadata = await lstat(source);
    if (await realpath(directory) !== directory || !metadata.isFile() || metadata.isSymbolicLink()
      || !isDeepStrictEqual(await readdir(directory), [original.file])
      || createHash('sha256').update(await readFile(source)).digest('hex') !== original.sha256) {
      throw new Error('The exclusive workspace fixture changed before rename');
    }
    const startedAt = Date.now();
    await rename(source, join(renamed.root, renamed.relativePath));
    state.renamedAt = Date.now();
    await writeFile(join(this.electron.outputDirectory, `workspace-${state.kind}-rename.json`), JSON.stringify({ startedAt, renamedAt: state.renamedAt, original, renamed }, null, 2), { flag: 'wx' });
  }

  async observeWorkspaceDirectoryRefresh(phase: 'before' | 'after', paths: { original: (string | null)[]; renamed: (string | null)[] }, actedAt: number): Promise<void> {
    const state = this.workspaceRename;
    const agentId = this.matchaLifecycle?.agentId;
    if (state?.kind !== 'directory-refresh' || !agentId || (phase === 'before') !== (state.renamedAt === undefined)) throw new Error('Directory evidence requires its owned before or after fixture');
    const file = phase === 'before' ? state.original : state.renamed;
    const path = workspaceDisplayKey(join(file.root, file.relativePath));
    const expectedPaths = phase === 'before' ? { original: [path], renamed: [] } : { original: [], renamed: [path] };
    const normalizedPaths = { original: paths.original.map(value => value && workspaceDisplayKey(value)), renamed: paths.renamed.map(value => value && workspaceDisplayKey(value)) };
    const observedAt = Date.now();
    const listing = await this.readOwnedWorkspaceFile('list-dir', 'files.listDir', file.directory, { includeHidden: false });
    const diskNames = await readdir(join(file.root, file.directory));
    const disk = await readFile(join(file.root, file.relativePath));
    const diskSha256 = createHash('sha256').update(disk).digest('hex');
    const page = this.electron.page;
    const draft = { composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() };
    await writeFile(join(this.electron.outputDirectory, `workspace-directory-refresh-${phase}.json`), JSON.stringify({ agentId, file, paths, actedAt, observedAt, listing, diskNames, diskSha256, draft }, null, 2), { flag: 'wx' });
    if (phase === 'after') await page.screenshot({ path: join(this.electron.outputDirectory, 'workspace-directory-refresh-after.png'), timeout: 5_000 });
    if (!isDeepStrictEqual(normalizedPaths, expectedPaths)
      || !isDeepStrictEqual(diskNames, [file.file]) || disk.length !== file.bytes || diskSha256 !== file.sha256
      || !isDeepStrictEqual(responseBody(listing.reply, 200, 'Owned native directory after external change'), { entries: [{ display: file.file, relativePath: file.relativePath, isDirectory: false, size: file.bytes }] })
      || draft.composer !== '' || draft.messages !== 0) throw new Error(`The ${phase} file tree does not match the owned native directory`);
  }

  async observeRenamedWorkspaceFile(ui: WorkspaceRenamedFileObservation, clickedAt: number, treePath: string | null): Promise<void> {
    const state = this.workspaceRename;
    const lifecycle = this.matchaLifecycle;
    if (state?.kind !== 'stale-file' || state.renamedAt === undefined || state.renamedAt > clickedAt
      || lifecycle?.purpose !== 'workspace-stale-file' || !lifecycle.agentId || lifecycle.deleteSubmitted) {
      throw new Error('Stale workspace evidence requires the confirmed renamed fixture');
    }
    const { original, renamed } = state;
    const page = this.electron.page;
    const observedAt = Date.now();
    const file = ui.phase === 'rejected' ? original : renamed;
    const view = ui.phase === 'rejected' ? ui : { phase: ui.phase, text: await page.locator(ui.textSelector).textContent({ timeout: 5_000 }) };
    await page.screenshot({ path: join(this.electron.outputDirectory, `workspace-stale-file-${ui.phase}.png`), timeout: 5_000 });
    const native = ui.phase === 'rejected'
      ? await this.readOwnedWorkspaceFile('binary', 'files.stat', original.relativePath)
      : await this.readOwnedWorkspaceFile('read-text', 'files.readText', renamed.relativePath, { maxBytes: 1024 });
    const diskNames = await readdir(join(renamed.root, renamed.directory));
    const bytes = await readFile(join(renamed.root, renamed.relativePath));
    const diskSha256 = createHash('sha256').update(bytes).digest('hex');
    const draft = { composer: await page.getByTestId('chat-composer-input').inputValue(), messages: await page.getByTestId('chat-message-stack').locator('[data-chat-item-kind="user-message"]').count() };
    await writeFile(join(this.electron.outputDirectory, `workspace-stale-file-${ui.phase}.json`), JSON.stringify({ agentId: lifecycle.agentId, treePath, clickedAt, observedAt, view, native, diskNames, diskSha256, draft }, null, 2), { flag: 'wx' });
    if (!treePath || workspaceDisplayKey(treePath) !== workspaceDisplayKey(join(file.root, file.relativePath))
      || !isDeepStrictEqual(diskNames, [renamed.file]) || diskSha256 !== renamed.sha256 || draft.composer !== '' || draft.messages !== 0) {
      throw new Error('The stale file action is not tied to the exact owned path and unchanged renamed bytes');
    }
    if (view.phase === 'rejected') {
      if (view.tabs !== 1 || view.workspaceSelected !== 'true' || !view.title || !view.description
        || !native.reply.ok || native.reply.data.ok || native.reply.data.status < 400 || native.reply.data.status >= 600) {
        throw new Error('Opening a missing file must leave the workspace selected, show an error and not create a preview');
      }
      state.staleAttempt = { clickedAt, observedAt, requestedAt: native.requestedAt, receivedAt: native.receivedAt };
    } else if (view.text !== bytes.toString('utf8')
      || !isDeepStrictEqual(responseBody(native.reply, 200, 'Owned renamed native workspace file'), { name: renamed.file, content: view.text, size: renamed.bytes })) {
      throw new Error('The recovered preview does not show the exact renamed native file');
    }
  }

  async recordWorkspaceFileAudit(kind: WorkspaceFileKind, anchor: string | null, pages: WorkspaceFileAuditPage[]): Promise<void> {
    const calls: WorkspaceFileAuditPage['items'] = [];
    for (const page of pages) {
      const index = page.items.findIndex(call => call.callId === anchor);
      calls.push(...(index === -1 ? page.items : page.items.slice(0, index)));
      if (index !== -1) break;
    }
    await writeFile(join(this.electron.outputDirectory, `workspace-${kind}-audit.json`), JSON.stringify({ anchor, pages }, null, 2));
    if (kind === 'directory-retry') {
      const expected = ['succeeded:completed', 'rejected:notDirectory', 'rejected:notDirectory', 'succeeded:completed', 'succeeded:completed', 'succeeded:completed'];
      const outcomes = calls.map(call => `${call.status}:${(call.detail as { outcome: string }).outcome}`).reverse();
      if (calls.some(call => call.command !== 'files.listDir') || !isDeepStrictEqual(outcomes, expected)) {
        throw new Error('Directory retry requires the exact list failures and successful root/branch refreshes, with no body reads or file writes');
      }
      return;
    }
    if (kind === 'directory-tree') {
      if (calls.length !== 7 || calls.some(call => call.command !== 'files.listDir' || call.status !== 'succeeded')) {
        throw new Error('The directory tree must only list the root and three expanded directories, plus three independent native reads');
      }
      return;
    }
    if (kind === 'file-reveal' || kind === 'file-open') {
      const expected = ['files.listDir', 'files.listDir', 'files.stat', 'files.readText', 'files.readText'];
      if (!isDeepStrictEqual(calls.map(call => call.command).reverse(), expected) || calls.some(call => call.status !== 'succeeded')) {
        throw new Error('A system file action must not repeat preview reads or write to the workspace');
      }
      return;
    }
    if (kind === 'text-reselect') {
      const expected = ['files.listDir', 'files.listDir', 'files.stat', 'files.readText', 'files.stat', 'files.readText'];
      if (!isDeepStrictEqual(calls.map(call => call.command).reverse(), expected) || calls.some(call => call.status !== 'succeeded')) {
        throw new Error('Selecting the same file again must check its metadata and reuse the preview, with no extra body read or file write');
      }
      return;
    }
    if (kind === 'reader') {
      const expected = ['files.listDir', 'files.listDir', 'files.stat', 'files.readText', 'files.readText',
        'files.readText', 'files.stat', 'files.readText', 'files.readText', 'files.stat', 'files.readText'];
      if (!isDeepStrictEqual(calls.map(call => call.command).reverse(), expected) || calls.some(call => call.status !== 'succeeded')) {
        throw new Error('Reader selection requires one native read per preview open and live switch, plus the independent source read, without writes');
      }
      return;
    }
    if (kind === 'audio-recovery') {
      if (calls.length !== 8 || calls.filter(call => call.command === 'files.listDir').length !== 2
        || calls.filter(call => call.command === 'files.stat').length !== 2 || calls.filter(call => call.command === 'files.readBinary').length !== 4
        || calls.some(call => call.status !== 'succeeded')) {
        throw new Error('Each audio open requires one stat and one binary read plus an independent source read, without native file writes');
      }
      return;
    }
    if (kind === 'launcher' || kind === 'folder-open') {
      if (calls.length !== 2 || calls.some(call => call.command !== 'files.listDir' || call.status !== 'succeeded')) {
        throw new Error('Opening the workspace directory must only list its root and independently read it back');
      }
      return;
    }
    if (kind === 'preview-limit') {
      if (calls.length !== 4 || calls.filter(call => call.command === 'files.listDir').length !== 2
        || calls.filter(call => call.command === 'files.stat').length !== 2 || calls.some(call => call.status !== 'succeeded')) {
        throw new Error('An oversized preview must only list the directories and stat the selected file, never read or write its body');
      }
      return;
    }
    if (kind === 'stale-file') {
      const attempt = this.workspaceRename?.staleAttempt;
      const stats = calls.filter(call => call.command === 'files.stat');
      const failures = calls.filter(call => call.status !== 'succeeded');
      const failedIn = (start: number, end: number) => failures.filter(call => call.start >= start && call.end !== null && call.end <= end).length;
      const textReads = calls.filter(call => call.command === 'files.readText');
      if (!attempt || stats.length !== 3 || failures.length !== 2
        || failures.some(call => call.command !== 'files.stat' || !['failed', 'rejected'].includes(call.status))
        || failedIn(attempt.clickedAt, attempt.observedAt) !== 1 || failedIn(attempt.requestedAt, attempt.receivedAt) !== 1
        || textReads.length !== 2 || textReads.some(call => call.start < attempt.receivedAt)
        || calls.filter(call => call.command === 'files.listDir').length < 4
        || calls.some(call => !['files.stat', 'files.readText', 'files.listDir'].includes(call.command))) {
        throw new Error('The stale file and its independent stat must fail without reading a preview; the renamed file must read successfully');
      }
      return;
    }
    const successful = (command: string) => calls.filter(call => call.command === command && call.status === 'succeeded').length;
    const noPreviewReads = successful('files.stat') === 0 && successful('files.readText') === 0 && successful('files.readBinary') === 0;
    const readsConfirmed = kind === 'tab-overflow'
      ? successful('files.stat') === 50 && successful('files.readText') === 52 && successful('files.listDir') >= 3 && successful('files.readBinary') === 0
      : kind === 'agent-switch'
        ? successful('files.stat') === 3 && successful('files.readText') === 5 && successful('files.listDir') >= 8 && successful('files.readBinary') === 0
      : kind === 'directory-refresh'
        ? noPreviewReads && successful('files.listDir') >= 6
      : kind === 'identity'
        ? successful('files.stat') === 2 && successful('files.readText') === 4 && successful('files.listDir') >= 4 && successful('files.readBinary') === 0
        : kind === 'code' || kind === 'text' || kind === 'markdown' || kind === 'tab-drag' || kind === 'tab-fullscreen-drag' || kind === 'tab-fullscreen-drag-cancel' || kind === 'tab-closed-side-drag'
          ? successful('files.stat') === 1 && successful('files.readText') === 2 && successful('files.listDir') >= 2 && successful('files.readBinary') === 0
          : kind === 'image' || kind === 'sheet' || kind === 'audio' || kind === 'pdf' || kind === 'video'
            ? successful('files.stat') === (kind === 'image' ? 2 : 1) && successful('files.readBinary') === (kind === 'image' ? 4 : 2)
              && successful('files.listDir') >= 2 && successful('files.readText') === 0
            : successful('files.readText') >= (kind === 'csv' ? 4 : 2) && successful('files.listDir') >= (kind === 'csv' ? 6 : 3)
              && (kind === 'csv' || successful('files.stat') === 1 && successful('files.readBinary') === 2);
    if (!readsConfirmed || calls.some(call => call.command === 'files.writeText' || call.command === 'files.writeBinary'
      || (kind !== 'csv' && call.status !== 'succeeded'))) {
      throw new Error('The original native workspace reads are unconfirmed or include an unexpected file write');
    }
  }

  async observeEmptyMatchaSessionGroup(): Promise<void> {
    const state = this.matchaLifecycle;
    if (state?.purpose !== 'session-empty-group' || !state.agentId || state.deleteSubmitted) throw new Error('The exact newly owned Matcha Agent is required');
    const { rosters, routing, catalogs } = await this.draftFacts();
    const owned = rosters[1].agents.filter(agent => agent.id === state.agentId && agent.name === state.name);
    const matches = catalogs[1].sessions.filter(value => (value as { sessionIdentity?: { agentId?: string } }).sessionIdentity?.agentId === state.agentId);
    const unchanged = isDeepStrictEqual(catalogs, state.baseline.catalogs) && isDeepStrictEqual(routing, state.baseline.routing);
    state.observations.push({ phase: 'empty-session-group', owned, catalogs, routing, ownedNativeSessionCount: matches.length, unchanged });
    await this.saveMatchaLifecycle();
    if (owned.length !== 1 || matches.length !== 0 || !unchanged) throw new Error('The newly owned group is not natively empty or changed the original native catalogs or routing');
  }

  async confirmMatchaLifecycleRestored(): Promise<void> {
    const state = this.matchaLifecycle;
    if (!state) return;
    const final = await this.draftFacts();
    const avatars = await this.avatarPresentations();
    const display = await this.displayConfiguration('matcha-agent', final.rosters[1].defaultId);
    const peer = this.matchaLifecycles.peer;
    const ownedCalls = state.purpose === 'workspace-agent-switch' || state.purpose === 'session-empty-group'
      ? (await this.mutationCalls()).filter(call => !state.callsBefore.includes(call.callId)) : undefined;
    const ownedLifecycles = state.purpose === 'workspace-agent-switch' ? [state, peer] : [state];
    const exactOwnedCalls = !ownedCalls || ownedCalls.length === ownedLifecycles.length * 2 && ownedLifecycles.every(lifecycle => lifecycle?.agentId
      && isDeepStrictEqual(ownedCalls.filter(call => call.detail.endpoint === 'matcha-agent:local' && call.detail.agentId === lifecycle.agentId)
        .map(call => call.command).sort(), ['subagents.create', 'subagents.delete']));
    const unchanged = isDeepStrictEqual(final, state.baseline) && isDeepStrictEqual(avatars, state.avatarsBefore) && isDeepStrictEqual(display, state.displayBefore);
    await this.saveMatchaLifecycle({ final, finalDisplay: display, finalAvatars: avatars, finalUnchanged: unchanged, ownedCalls, exactOwnedCalls });
    if (!unchanged || !exactOwnedCalls) throw new Error('Matcha lifecycle did not restore both native directories, routing and avatar stores with only its owned mutations');
  }

  private async saveMatchaLifecycle(extra = {}, slot: MatchaAgentSlot = 'primary'): Promise<void> {
    const state = this.matchaLifecycles[slot]!;
    const suffix = slot === 'peer' ? '-peer' : '';
    await writeFile(join(this.electron.outputDirectory, state.purpose === 'basic' ? 'matcha-agent-lifecycle.json' : `matcha-agent-${state.purpose}${suffix}-journey.json`), JSON.stringify({ ...state, ...extra, modelMessagesSubmitted: 0 }, null, 2));
  }

  async prepareDirectory() {
    if (this.directory) throw new Error('Agent directory browsing requires one original native baseline');
    const baseline = await this.draftFacts();
    const displays = await Promise.all((['openclaw', 'matcha-agent'] as const).map((runtime, index) => this.displayConfiguration(runtime, baseline.rosters[index].defaultId)));
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    if (!['en', 'zh', 'ja', 'ru'].includes(language)) throw new Error('The real Agent directory language is unavailable');
    const labels = JSON.parse(await readFile(join(repositoryRoot, `src/plugins/agents/locales/${language}/subagents.json`), 'utf8')) as { results: { agents: string }; search: { empty: string } };
    const targets = {} as Record<DraftRuntime, { id: string; name: string }>;
    for (const [index, runtime] of (['openclaw', 'matcha-agent'] as const).entries()) {
      const target = baseline.rosters[index].agents.find(agent => agent.id === baseline.rosters[index].defaultId)!;
      targets[runtime] = { id: target.id, name: target.name?.trim() || target.id };
    }
    this.directory = { baseline, displays, language, countFormat: labels.results.agents, emptyText: labels.search.empty,
      callsBefore: (await this.mutationCalls()).map(call => call.callId), avatarsBefore: await this.avatarPresentations(),
      targets, noMatch: `e2e-agent-directory-no-match-${randomUUID()}`, observations: [] };
    await this.saveDirectory();
    return { targets, noMatch: this.directory.noMatch, ids: { openclaw: baseline.rosters[0].agents.map(agent => agent.id), 'matcha-agent': baseline.rosters[1].agents.map(agent => agent.id) } };
  }

  async observeDirectory(runtime: DraftRuntime, phase: string, ui: AgentDirectoryUi): Promise<void> {
    const state = this.directory;
    if (!state) throw new Error('The native Agent directory baseline is unavailable');
    const facts = await this.draftFacts();
    const displays = await Promise.all((['openclaw', 'matcha-agent'] as const).map((peer, index) => this.displayConfiguration(peer, facts.rosters[index].defaultId)));
    const avatars = await this.avatarPresentations();
    const calls = (await this.mutationCalls()).filter(call => !state.callsBefore.includes(call.callId));
    const index = runtime === 'openclaw' ? 0 : 1;
    const roster = state.baseline.rosters[index];
    const display = state.displays[index];
    const query = ui.search.trim().toLocaleLowerCase();
    const expected = roster.agents.filter(agent => {
      const configuration = display.agents.find(item => item.id === agent.id);
      const description = configuration?.description?.trim() || (agent as { description?: string }).description?.trim() || '';
      const configuredModel = configuration?.model as string | { primary?: string } | null | undefined;
      const defaultModel = (display as { defaults?: { model?: string | { primary?: string } | null } }).defaults?.model;
      const model = (typeof configuredModel === 'string' ? configuredModel : configuredModel?.primary)
        || agent.model || (typeof defaultModel === 'string' ? defaultModel : defaultModel?.primary) || '';
      return `${agent.id} ${agent.name?.trim() || agent.id} ${description} ${model}`.toLocaleLowerCase().includes(query);
    }).map(agent => ({ id: agent.id, name: agent.name?.trim() || agent.id }));
    const dom = await this.electron.page.getByTestId('subagent-card-grid').evaluate(element => {
      const compact = Array.from(element.children).map(card => card.classList.contains('lg:flex-row'));
      return { list: element.classList.contains('md:grid-cols-1') && element.classList.contains('xl:grid-cols-1'), compact };
    });
    const matches = ui.runtime === (runtime === 'openclaw' ? 'OpenClaw' : 'Matcha Agent')
      && isDeepStrictEqual(ui.cards, expected) && ui.count === state.countFormat.replace('{{total}}', String(expected.length))
      && isDeepStrictEqual(ui.empty, expected.length === 0 ? [state.emptyText] : [])
      && ui.grid === !ui.list && dom.list === ui.list && dom.compact.every(compact => compact === ui.list);
    const unchanged = isDeepStrictEqual(facts, state.baseline) && isDeepStrictEqual(displays, state.displays)
      && isDeepStrictEqual(avatars, state.avatarsBefore) && calls.length === 0;
    state.observations.push({ runtime, phase, ui, expected, dom, facts, displays, avatars, calls, matches, unchanged });
    await this.saveDirectory();
    if (!matches || !unchanged) throw new Error('Agent directory identities, exact search, count, presentation or unchanged native facts differ');
    if (phase === 'all-list' || phase === 'reloaded' || phase === 'sidebar-entry') await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `agent-directory-${runtime}-${phase}.png`) });
  }

  async confirmDirectoryUnchanged(): Promise<void> {
    const state = this.directory;
    if (!state) return;
    const final = await this.draftFacts();
    const displays = await Promise.all((['openclaw', 'matcha-agent'] as const).map((runtime, index) => this.displayConfiguration(runtime, final.rosters[index].defaultId)));
    const avatars = await this.avatarPresentations();
    const calls = (await this.mutationCalls()).filter(call => !state.callsBefore.includes(call.callId));
    const unchanged = isDeepStrictEqual(final, state.baseline) && isDeepStrictEqual(displays, state.displays)
      && isDeepStrictEqual(avatars, state.avatarsBefore) && calls.length === 0;
    await this.saveDirectory({ final, finalDisplays: displays, finalAvatars: avatars, finalCalls: calls, finalUnchanged: unchanged });
    if (!unchanged) throw new Error('Read-only Agent browsing changed native directory, display, sessions, routing or avatars');
  }

  private async saveDirectory(extra = {}): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'agent-directory.json'), JSON.stringify({ ...this.directory, ...extra, agentMutationsSubmitted: 0, modelMessagesSubmitted: 0 }, null, 2));
  }

  async prepareImportRejections() {
    if (this.importRejections) throw new Error('Agent import rejection baseline must be captured once');
    const baseline = await this.draftFacts();
    const name = `e2e-agent-import-${randomUUID()}`;
    if (baseline.rosters.some(roster => roster.agents.some(agent => agent.id === name || agent.name === name))) throw new Error('The owned rejected import name already exists');
    const filesBefore: { runtime: DraftRuntime; agentId: string; files: PersonaFile[] }[] = [];
    for (const [index, runtime] of (['openclaw', 'matcha-agent'] as const).entries()) {
      for (const agent of baseline.rosters[index].agents) filesBefore.push({ runtime, agentId: agent.id, files: await this.personaFiles(runtime, agent.id) });
    }
    const source = join(this.electron.outputDirectory, `agent-import-source-${name}`);
    await mkdir(source);
    const valid = { schema: 'matchaclaw.agent-config', version: 1, agent: { name, files: {} } };
    const candidates = [
      { id: 'schema', value: { ...valid, schema: 'e2e.unsupported-agent-config' }, expectedError: 'Unsupported agent config schema' },
      { id: 'version', value: { ...valid, version: 0 }, expectedError: 'Unsupported agent config version' },
      { id: 'name', value: { ...valid, agent: { name: '   ', files: {} } }, expectedError: 'Agent name is required' },
      { id: 'native-skills', value: { ...valid, agent: { ...valid.agent, skills: [] } }, expectedError: 'Native Agent skill selection/import is unsupported.' },
    ];
    const inputs = [];
    for (const candidate of candidates) {
      const path = join(source, `${candidate.id}.matchaclaw-agent.json`);
      const raw = Buffer.from(`${JSON.stringify(candidate.value, null, 2)}\n`, 'utf8');
      await writeFile(path, raw, { flag: 'wx' });
      inputs.push({ id: candidate.id, path, bytes: raw.length, sha256: createHash('sha256').update(raw).digest('hex'), expectedError: candidate.expectedError });
    }
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    if (!['en', 'zh', 'ja', 'ru'].includes(language)) throw new Error('The saved import UI language is unavailable');
    const labels = (JSON.parse(await readFile(join(repositoryRoot, `src/plugins/agents/locales/${language}/subagents.json`), 'utf8')) as { transfer: { importFailed: string; importDialogTitle: string } }).transfer;
    const errorFormat = labels.importFailed;
    this.importRejections = {
      baseline, callsBefore: (await this.mutationCalls()).map(call => call.callId), avatarsBefore: await this.avatarPresentations(), filesBefore,
      displays: await Promise.all((['openclaw', 'matcha-agent'] as const).map((runtime, index) => this.displayConfiguration(runtime, baseline.rosters[index].defaultId))),
      name, source, language, pickerTitle: labels.importDialogTitle, errorFormat, inputs, selected: [], observations: [],
    };
    await this.saveImportRejections();
    return { inputs: inputs.map(({ id, expectedError }) => ({ id, expectedError: errorFormat.replace('{{message}}', expectedError) })) };
  }

  async selectRejectedImport(id: string, runtime: DraftRuntime, openPicker: () => Promise<void>): Promise<void> {
    const state = this.importRejections;
    const input = state?.inputs.find(input => input.id === id);
    const identity = `${runtime}:${id}`;
    if (!state || !input || state.selected.includes(identity) || id === 'native-skills' && runtime !== 'matcha-agent') throw new Error('Rejected import must select its exact owned input once per native runtime');
    const raw = await readFile(input.path);
    const stat = await lstat(input.path);
    if (!stat.isFile() || stat.isSymbolicLink() || raw.length !== input.bytes || createHash('sha256').update(raw).digest('hex') !== input.sha256) throw new Error('The owned import rejection input changed');
    state.selected.push(identity);
    await this.saveImportRejections();
    await this.electron.completeNativeFilePicker(input.path, state.pickerTitle, openPicker);
  }

  async observeRejectedImport(runtime: DraftRuntime, id: string, message: string): Promise<void> {
    const state = this.importRejections;
    const input = state?.inputs.find(input => input.id === id);
    if (!state || !input || !state.selected.includes(`${runtime}:${id}`)) throw new Error('Import rejection requires its original native selection');
    const facts = await this.draftFacts();
    const calls = (await this.mutationCalls()).filter(call => !state.callsBefore.includes(call.callId));
    const files = await Promise.all(state.filesBefore.map(async target => ({ ...target, files: await this.personaFiles(target.runtime, target.agentId) })));
    const displays = await Promise.all((['openclaw', 'matcha-agent'] as const).map((runtime, index) => this.displayConfiguration(runtime, facts.rosters[index].defaultId)));
    const avatars = await this.avatarPresentations();
    const unchanged = isDeepStrictEqual(facts, state.baseline) && calls.length === 0 && isDeepStrictEqual(files, state.filesBefore)
      && isDeepStrictEqual(displays, state.displays) && isDeepStrictEqual(avatars, state.avatarsBefore);
    const expected = state.errorFormat.replace('{{message}}', input.expectedError);
    state.observations.push({ runtime, id, message, expected, facts, calls, files, displays, avatars, unchanged });
    await this.saveImportRejections();
    if (message !== expected || !unchanged) throw new Error('Rejected Agent import must show its exact error and leave all native facts and persona files unchanged');
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `agent-import-rejected-${runtime}-${id}.png`) });
  }

  async confirmImportRejectionsUnchanged(): Promise<void> {
    const state = this.importRejections;
    if (!state) return;
    const final = await this.draftFacts();
    const calls = (await this.mutationCalls()).filter(call => !state.callsBefore.includes(call.callId));
    const avatars = await this.avatarPresentations();
    const displays = await Promise.all((['openclaw', 'matcha-agent'] as const).map((runtime, index) => this.displayConfiguration(runtime, final.rosters[index].defaultId)));
    const files = await Promise.all(state.filesBefore.map(async target => ({ ...target, files: await this.personaFiles(target.runtime, target.agentId) })));
    const unchanged = isDeepStrictEqual(final, state.baseline) && calls.length === 0 && isDeepStrictEqual(avatars, state.avatarsBefore)
      && isDeepStrictEqual(displays, state.displays) && isDeepStrictEqual(files, state.filesBefore);
    await this.saveImportRejections({ final, finalCalls: calls, finalAvatars: avatars, finalDisplays: displays, finalFiles: files, finalUnchanged: unchanged });
    if (!unchanged) throw new Error('Rejected Agent imports changed native configuration, persona files, directories or routing');
  }

  private async saveImportRejections(extra = {}): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'agent-import-rejections.json'), JSON.stringify({ ...this.importRejections, ...extra, agentMutationsSubmitted: 0, modelMessagesSubmitted: 0 }, null, 2));
  }

  async prepareMatchaTemplate() {
    const catalog = await this.prepareTemplates('matcha-application');
    const values = await this.prepareMatchaLifecycle('template');
    const lifecycle = this.matchaLifecycle!;
    const target = this.templates!.target;
    const template = (responseBody(await this.electron.fetchHostApi({ path: `/api/openclaw/subagent-templates/${encodeURIComponent(target.id)}`, method: 'GET' }), 200, 'Exact template application source') as { template: Template & { fileContents: Record<string, string> } }).template;
    if (template.id !== target.id || template.name !== target.name || !isDeepStrictEqual(template.files, [...personaFileNames])
      || personaFileNames.some(name => typeof template.fileContents[name] !== 'string' || !template.fileContents[name].trim())
      || lifecycle.baseline.rosters[1].agents.some(agent => agent.name === lifecycle.name || agent.name === lifecycle.editedName)) {
      throw new Error('Template application requires four real nonempty files and no existing Agent name conflict');
    }
    this.matchaTemplate = { template, observations: [] };
    await this.saveMatchaTemplate();
    return { ...catalog, ...values, contents: Object.fromEntries(personaFileNames.map(name => [name, template.fileContents[name].trim()])) };
  }

  async observeMatchaTemplatePreview(ui: TemplatePreviewUi): Promise<void> {
    await this.observeTemplatePreview('matcha-agent', 'before-application', ui);
    const state = this.matchaTemplate!;
    const image = await this.electron.page.getByRole('dialog', { name: /^(加载模板：|Load Template: )/i }).locator('img').evaluate(element => {
      const image = element as HTMLImageElement;
      return { src: image.getAttribute('src'), complete: image.complete, width: image.naturalWidth, height: image.naturalHeight, rendering: image.style.imageRendering };
    });
    state.observations.push({ phase: 'preview', ui, image });
    await this.saveMatchaTemplate();
    if (!image.complete || image.width <= 0 || image.height <= 0 || image.rendering !== 'pixelated') throw new Error('The real template preview avatar must be fully decoded before application');
  }

  async observeMatchaTemplate(phase: 'opened' | 'reopened' | 'reloaded', name: string, ui: PersonaUi): Promise<void> {
    const state = this.matchaTemplate;
    const lifecycle = this.matchaLifecycle;
    if (!state || !lifecycle?.agentId || lifecycle.purpose !== 'template') throw new Error('Template content requires this journey’s confirmed native Agent');
    if (name === 'AGENTS.md') await this.observeMatchaLifecycle(phase === 'opened' ? 'created' : phase === 'reloaded' ? 'reloaded' : 'saved', ui.basic);
    const files = await this.personaFiles('matcha-agent', lifecycle.agentId);
    const workspace = join(this.electron.profileRoot, 'user-data', 'matcha-agent', 'agents', lifecycle.agentId, 'workspace');
    const disk = await Promise.all(personaFileNames.map(async name => {
      const path = join(workspace, name);
      const stat = await lstat(path);
      const raw = await readFile(path);
      return { name, regular: stat.isFile() && !stat.isSymbolicLink(), bytes: raw.length, sha256: createHash('sha256').update(raw).digest('hex') };
    }));
    const avatars = await this.avatarPresentations();
    if (!state.basic) state.basic = ui.basic;
    const keys = Object.keys(avatars).filter(key => avatars[key][lifecycle.agentId!]);
    const expectedAvatar = { avatarSeed: `template:${state.template.id}`, avatarStyle: 'pixelArt' };
    const scope = keys.length === 1 ? JSON.parse(keys[0].slice('matchaclaw-subagent-avatar-presentations:'.length)) : undefined;
    const scoped = isDeepStrictEqual(scope, { type: 'runtime-scope', kind: 'runtime-instance', endpoint: { type: 'runtime-endpoint', ...nativeEndpoint } });
    const otherAvatars = Object.fromEntries(Object.entries(avatars).flatMap(([key, entries]) => {
      const other = Object.fromEntries(Object.entries(entries).filter(([id]) => id !== lifecycle.agentId));
      return Object.keys(other).length ? [[key, other]] : [];
    }));
    const avatarsUnchanged = isDeepStrictEqual(otherAvatars, Object.fromEntries(Object.entries(lifecycle.avatarsBefore).filter(([, entries]) => Object.keys(entries).length)));
    const dom = await this.electron.page.getByRole('dialog', { name: /^(编辑子Agent|Edit Subagent)$/i })
      .locator('[role="tabpanel"][data-state="active"] article pre').evaluate(element => ({ content: element.textContent ?? '', editable: (element as HTMLElement).isContentEditable }));
    const expected = state.template.fileContents[name].trim();
    const matches = files.every((file, index) => !file.missing && file.content === state.template.fileContents[file.name]
      && file.size === Buffer.byteLength(state.template.fileContents[file.name], 'utf8') && disk[index].name === file.name && disk[index].regular
      && disk[index].bytes === file.size && disk[index].sha256 === createHash('sha256').update(state.template.fileContents[file.name]).digest('hex'))
      && ui.runtime === 'Matcha Agent' && ui.title === name && ui.content === expected && dom.content === expected && !dom.editable && ui.editors === 0
      && isDeepStrictEqual(ui.files, personaFileNames.map(file => ({ name: file, selected: file === name ? 'true' : 'false' })))
      && isDeepStrictEqual(ui.basic, state.basic) && avatarsUnchanged && scoped
      && keys.length === 1 && isDeepStrictEqual(avatars[keys[0]][lifecycle.agentId], expectedAvatar);
    state.observations.push({ phase, name, agentId: lifecycle.agentId, files, disk, ui, dom, avatars, expectedAvatar, scoped, avatarsUnchanged, matches });
    await this.saveMatchaTemplate();
    if (!matches) throw new Error('Applied template full file bytes, read-only UI, original basic information or runtime-scoped avatar differ');
    if (name === 'AGENTS.md') await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `matcha-agent-template-content-${phase}.png`) });
  }

  private async saveMatchaTemplate(): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'matcha-agent-template-content.json'), JSON.stringify({ ...this.matchaTemplate, modelMessagesSubmitted: 0 }, null, 2));
  }

  async observeMatchaTools(phase: 'created' | 'configured' | 'reloaded' | 'restored', ui: MatchaToolUi): Promise<void> {
    const lifecycle = this.matchaLifecycle;
    if (!lifecycle?.agentId || lifecycle.purpose !== 'tools') throw new Error('Native tools require this journey’s confirmed Matcha Agent');
    const tools = await this.configuration<ToolView>('tools', 'subagentTools.get', lifecycle.agentId, nativeEndpoint);
    const avatars = await this.avatarPresentations();
    if (phase === 'created') this.matchaTools = { created: tools, basic: ui.basic, avatars, observations: [] };
    const state = this.matchaTools;
    if (!state) throw new Error('The original native tool configuration was not recorded');
    const inherited = phase === 'created' || phase === 'restored';
    const expected = inherited ? state.created : { ...state.created, selectionMode: 'usesAgentToolPolicy', toolPolicy: { profile: 'native', allow: [], deny: [] } };
    const payload = (view: ToolView) => Object.fromEntries(Object.entries(view).filter(([key]) => key !== 'revision'));
    const files = await this.personaFiles('matcha-agent', lifecycle.agentId);
    const matches = tools.agentId === lifecycle.agentId && tools.support.supportType === 'supported'
      && state.created.selectionMode === 'inheritsDefaultTools' && state.created.toolPolicy === null
      && isDeepStrictEqual(payload(tools), payload(expected)) && isDeepStrictEqual(ui.basic, state.basic)
      && ui.inherit === String(inherited) && ui.profile === (inherited ? null : 'native')
      && isDeepStrictEqual(ui.profiles, inherited ? [] : tools.toolProfiles.map(profile => profile.profileKey))
      && ui.toolSelectors === 0 && isDeepStrictEqual(files, lifecycle.files) && isDeepStrictEqual(avatars, state.avatars);
    state.observations.push({ phase, agentId: lifecycle.agentId, tools, ui, files, avatars, matches });
    await this.saveMatchaTools();
    if (!matches) throw new Error('Native explicit tool profile, inherited defaults, persisted UI or unrelated Matcha facts differ');
    if (phase !== 'created') await this.observeMatchaLifecycle(phase, ui.basic);
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `matcha-agent-tools-fields-${phase}.png`) });
  }

  async reconcileMatchaMutations(): Promise<void> {
    const lifecycle = this.matchaLifecycle;
    if (!lifecycle?.agentId || !['tools', 'template'].includes(lifecycle.purpose)) return;
    const mutations = (await this.mutationCalls()).filter(call => !lifecycle.callsBefore.includes(call.callId));
    const fileCalls = lifecycle.purpose === 'template' ? mutations.filter(call => call.command === 'subagents.files.set') : [];
    if (fileCalls.some(call => call.detail.endpoint !== 'matcha-agent:local' || call.detail.agentId !== lifecycle.agentId || !['succeeded', 'failed', 'rejected'].includes(call.status))) {
      throw new Error('Template file mutation is unresolved or not owned; refusing deletion or resend');
    }
    const calls = mutations.filter(call => !fileCalls.includes(call));
    if (calls.filter(call => call.command === 'subagents.create').length !== 1 || new Set(mutations.map(call => call.callId)).size !== mutations.length) {
      throw new Error('Native cleanup requires exactly one original create and unique same-call identities');
    }
    const allowed = lifecycle.purpose === 'template' ? ['subagents.create', 'subagents.update'] : ['subagents.create', 'subagentTools.set'];
    const outcomes: Record<string, string> = { 'subagents.create': 'created', 'subagents.update': 'updated', 'subagentTools.set': 'toolConfigurationUpdated' };
    const results: AgentMutationResult[] = [];
    for (const call of calls) {
      if (call.detail.endpoint !== 'matcha-agent:local' || call.detail.agentId !== lifecycle.agentId
        || !allowed.includes(call.command) || !['succeeded', 'failed', 'rejected'].includes(call.status)) {
        throw new Error('Native mutation is not terminal and owned; refusing deletion or resend');
      }
      const result = responseBody(await this.electron.fetchHostApi({ path: '/api/subagents/results', method: 'POST', body: {
        callId: call.callId, operationId: call.command, endpoint: nativeEndpoint, ...(call.command === 'subagents.create' ? {} : { agentId: lifecycle.agentId }),
      } }), 200, 'Native cleanup exact result') as AgentMutationResult;
      if (result.callId !== call.callId || result.operationId !== call.command
        || (call.status === 'succeeded' ? result.status !== 200 || !result.body.success || call.detail.outcome !== outcomes[call.command]
          || (result.body.agent?.id ?? result.body.view?.agentId) !== lifecycle.agentId : result.body.success)) {
        throw new Error('Native same-call result is unconfirmed; refusing deletion');
      }
      results.push(result);
    }
    lifecycle.cleanupMutations = { calls, results, fileCalls };
    lifecycle.observations.push({ phase: `${lifecycle.purpose}-cleanup-reconciled`, agentId: lifecycle.agentId, calls, results, fileCalls });
    await this.saveMatchaLifecycle();
  }

  private async saveMatchaTools(): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'matcha-agent-tools-persistence.json'), JSON.stringify({ ...this.matchaTools, modelMessagesSubmitted: 0 }, null, 2));
  }

  private async configuration<T>(kind: 'skills' | 'tools', operationId: string, agentId: string, endpoint: typeof openClawEndpoint | typeof nativeEndpoint = openClawEndpoint): Promise<T> {
    return responseBody(await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: JSON.stringify({
      id: `subagent.${kind}`, operationId, scope: { kind: 'agent', endpoint, agentId },
      target: { kind: 'subagent', subagentId: agentId }, input: { agentId },
    }) }), 200, `Subagent ${kind} configuration`) as T;
  }

  async inspectConfiguration(agentId: string) {
    const skills = await this.configuration<SkillView>('skills', 'subagentSkills.get', agentId);
    const tools = await this.configuration<ToolView>('tools', 'subagentTools.get', agentId);
    if (skills.agentId !== agentId || tools.agentId !== agentId) throw new Error('Public configuration returned another Agent identity');
    if (skills.support.supportType !== 'supported' || tools.support.supportType !== 'supported') {
      throw new Error('Slice17 requires real OpenClaw per-Agent skill and tool configuration support');
    }
    if (this.configurationJourney) {
      this.configurationJourney.configurations.push({ agentId, skills, tools });
      await this.saveConfigurationJourney();
    }
    return {
      skillMode: skills.selectionMode, skillKeys: [...skills.explicitSkillKeys].sort(), toolMode: tools.selectionMode,
      toolPolicy: tools.toolPolicy, redacted: true,
    };
  }

  async chooseExistingSkill(agentId: string) {
    const skills = await this.configuration<SkillView>('skills', 'subagentSkills.get', agentId);
    const tools = await this.configuration<ToolView>('tools', 'subagentTools.get', agentId);
    const skill = skills.options.find(option => option.selectable && skills.options.filter(candidate => candidate.displayName === option.displayName).length === 1);
    if (!skill) throw new Error('Slice17 requires one already-installed selectable Skill in the public list; no Skill installation, plugin enablement or private Skill read was attempted');
    if (!tools.toolProfiles.some(profile => profile.profileKey === 'minimal')) throw new Error('Slice17 requires the public OpenClaw minimal tool profile');
    return { skillKey: skill.skillKey, skillName: skill.displayName };
  }

  async reloadProjection(): Promise<void> {
    await this.electron.page.reload({ waitUntil: 'domcontentloaded' });
  }
}

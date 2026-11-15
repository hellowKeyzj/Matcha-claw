import { Ability } from '@serenity-js/core';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { repositoryRoot } from '../config/electron.js';
import type { UseElectron, PublicHostApiReply } from './use-electron.ability.js';

const scope = { kind: 'runtime-instance', endpoint: { kind: 'native-runtime', runtimeAdapterId: 'openclaw', runtimeInstanceId: 'local' } } as const;
type Skill = { skillKey: string; name: string; description: string; disabled: boolean; uninstallable: boolean; bundled?: boolean; filePath?: string; baseDir?: string; eligible?: boolean; selectable?: boolean; unavailableReason?: string | null; missingCategories?: string[] };
type Scope = { kind: 'runtime-instance' | 'agent'; endpoint: { kind: 'native-runtime'; runtimeAdapterId: string; runtimeInstanceId: string }; agentId?: string };
type Call = { callId: string; module: string; command: string; status: string; detail: { access: string; skillKey?: string; outcome?: string; enabled?: boolean; resultReady?: boolean; result?: string; invalidCount?: number } };
type Operation = 'import' | 'enable-after-import' | 'disable' | 'enable' | 'uninstall';

function body(reply: PublicHostApiReply): Record<string, unknown> {
  if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !reply.data.json || typeof reply.data.json !== 'object') {
    throw new Error('Local Skills public read is unavailable');
  }
  return reply.data.json as Record<string, unknown>;
}

export class LocalSkills extends Ability {
  private source?: string;
  private name = '';
  private manifest = '';
  private description = '';
  private pending?: { operation: Operation; before: string[]; callId?: string };
  private installed = false;
  private expectedEnabled?: boolean;
  private journey?: {
    baseline: Awaited<ReturnType<LocalSkills['facts']>>;
    language: string;
    labels: { detail: { enabled: string; disabled: string }; availability: Record<string, string> };
    callsBefore: string[];
    receipts: { operation: Operation; call: Call; result?: Record<string, unknown> }[];
    observations: Record<string, unknown>[];
    final?: Awaited<ReturnType<LocalSkills['facts']>>;
    finalUnchanged?: boolean;
    finalCalls?: Call[];
    sourceReleased?: boolean;
    sourcePath?: string;
  };

  constructor(private readonly electron: UseElectron) { super(); }

  async prepare(fileCount: number): Promise<{ name: string; sourceName: string }> {
    if (this.source) throw new Error('The previous owned skill source has not been released');
    this.name = `e2e-skill-${randomUUID()}`;
    this.description = `Owned local Skills E2E fixture with ${fileCount} files`;
    this.manifest = `---\nname: ${this.name}\ndescription: ${this.description}\n---\n\nSynthetic local import only; do not execute.\n`;
    if ((await this.skills()).some(skill => skill.skillKey === this.name)) throw new Error('Owned skill identity already exists');
    this.source = await mkdtemp(join(this.electron.profileRoot, 'skill-source-'));
    await writeFile(join(this.source, 'SKILL.md'), this.manifest);
    await mkdir(join(this.source, 'references'));
    for (let index = 1; index < fileCount; index++) {
      await writeFile(join(this.source, 'references', `${String(index).padStart(4, '0')}.md`), `Synthetic reference ${index}\n`);
    }
    if (this.journey) this.journey.sourcePath = this.source;
    await this.save();
    return { name: this.name, sourceName: this.source.split(/[\\/]/).pop()! };
  }

  async chooseSource(): Promise<void> {
    if (!this.source) throw new Error('An owned local skill source is required');
    await this.electron.completeNativeDirectoryPicker(this.source, { title: '选择文件夹', button: '选择文件夹' });
  }

  confirmSelectedSource(path: string): void {
    if (!this.source || path !== this.source) throw new Error('The selected path is not the exact owned skill source');
  }

  async arm(operation: 'import' | 'disable' | 'enable' | 'uninstall'): Promise<void> {
    if (this.pending || !this.source || (operation !== 'import' && !this.installed)) throw new Error('Local skill mutation is not safe to submit');
    if (operation !== 'import') await this.ownedSkill();
    if (operation === 'disable' && this.expectedEnabled !== true || operation === 'enable' && this.expectedEnabled !== false) {
      throw new Error('The owned skill is not in the confirmed state for this toggle');
    }
    this.pending = { operation, before: (await this.calls()).map(call => call.callId) };
    await this.save();
  }

  private async calls(): Promise<Call[]> {
    const catalog = body(await this.electron.fetchHostApi({ path: '/api/calls/list', method: 'POST', body: { module: 'skills', limit: 200 } }));
    if (!Array.isArray(catalog.items)) throw new Error('Skills call catalog is invalid');
    return catalog.items as Call[];
  }

  private async settle(): Promise<void> {
    const deadline = Date.now() + 30_000;
    while (this.pending && Date.now() < deadline) {
      const pending = this.pending;
      const operation = pending.operation;
      const config = !['import', 'uninstall'].includes(operation);
      const command = config ? 'skills.config' : operation === 'import' ? 'skills.import.bundle' : 'skills.uninstall';
      const enabled = operation !== 'disable';
      const matches = (await this.calls()).filter(call => !pending.before.includes(call.callId)
        && call.command === command && call.detail.skillKey === this.name);
      if (matches.length > 1) throw new Error('Duplicate owned skill mutations observed; no retry or blind cleanup');
      if (pending.callId && matches.length && matches[0].callId !== pending.callId) throw new Error('The pending owned skill call changed');
      pending.callId ??= matches[0]?.callId;
      if (pending.callId) {
        const call = body(await this.electron.fetchHostApi({ path: '/api/calls/get', method: 'POST', body: { callId: pending.callId } })) as unknown as Call;
        if (call.callId !== pending.callId || call.module !== 'skills' || call.command !== command || call.detail.access !== 'write'
          || call.detail.skillKey !== this.name || config && call.detail.enabled !== enabled) throw new Error('Owned skill call identity changed');
        if (['succeeded', 'failed', 'rejected', 'unknown'].includes(call.status)) {
          const receipt: { operation: Operation; call: Call; result?: Record<string, unknown> } = this.journey?.receipts.find(value => value.call.callId === call.callId) ?? { operation, call };
          if (this.journey && !this.journey.receipts.includes(receipt)) this.journey.receipts.push(receipt);
          await this.save();
          if (call.status !== 'succeeded' || call.detail.outcome !== (operation === 'uninstall' ? 'removed' : 'accepted')) {
            throw new Error(`Owned skill ${operation} ended ${call.status}; retain the source and inspect the same call, do not retry`);
          }
          if (config) {
            const response = body(await this.electron.fetchHostApi({ path: '/api/skills/operations/result', method: 'POST', body: { callId: call.callId, scope } }));
            receipt.result = response;
            await this.save();
            const result = response.result as Record<string, unknown> | undefined;
            if (call.detail.resultReady !== true || call.detail.result !== 'accepted' || call.detail.invalidCount !== 0
              || response.callId !== call.callId || response.command !== command || result?.kind !== 'config'
              || result.skillKey !== this.name || result.outcome !== 'accepted' || !isDeepStrictEqual(result.invalidKeys, [])
              || result.application !== undefined) throw new Error('The same OpenClaw config call has no valid accepted typed result');
            this.expectedEnabled = enabled;
            this.pending = undefined;
          } else if (operation === 'import') {
            this.installed = true;
            this.pending = { operation: 'enable-after-import', before: pending.before };
          } else {
            this.installed = false;
            this.expectedEnabled = undefined;
            this.pending = undefined;
          }
          await this.save();
          continue;
        }
      }
      await this.save();
      await delay(200);
    }
    if (this.pending) throw new Error(`Owned skill ${this.pending.operation} is unresolved; no retry or blind cleanup`);
  }

  async confirmImported(): Promise<void> {
    await this.settle();
    if (!this.installed) throw new Error('The owned skill import was not confirmed');
  }

  async confirmRejected(): Promise<boolean> {
    if (this.pending?.operation !== 'import') throw new Error('A single UI import submission is required');
    const writes = (await this.calls()).filter(call => !this.pending!.before.includes(call.callId) && call.command === 'skills.import.bundle');
    if (writes.length || (await this.skills()).some(skill => skill.skillKey === this.name)) {
      throw new Error('An over-limit local source reached mutation or became installed');
    }
    this.pending = undefined;
    return true;
  }

  private async skills(): Promise<Skill[]> {
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      const status = body(await this.electron.fetchHostApi({ path: `/api/skills/status?scope=${encodeURIComponent(JSON.stringify(scope))}`, method: 'GET' }));
      if (status.error) throw new Error('The local Skills status reports an error');
      if (status.ready !== false && Array.isArray(status.skills)) return status.skills as Skill[];
      await delay(200);
    }
    throw new Error('The local Skills status did not become ready');
  }

  private async ownedSkill(): Promise<Skill> {
    const matches = (await this.skills()).filter(skill => skill.skillKey === this.name);
    if (matches.length !== 1 || matches[0].name !== this.name || matches[0].description !== this.description
      || matches[0].bundled === true || matches[0].uninstallable !== true
      || this.expectedEnabled !== undefined && matches[0].disabled !== !this.expectedEnabled) {
      throw new Error('The installed skill does not match this case’s owned source; no uninstall attempted');
    }
    return matches[0];
  }

  async readInstalled() {
    const skill = await this.ownedSkill();
    const readme = body(await this.electron.fetchHostApi({ path: '/api/skills/readme', method: 'POST', body: { skillKey: this.name, filePath: skill.filePath, baseDir: skill.baseDir, scope } }));
    return { enabled: skill.disabled === false, sameManifest: readme.success === true && readme.content === this.manifest, uninstallable: skill.uninstallable };
  }

  async needsCleanup(): Promise<boolean> {
    await this.settle();
    if (this.installed) await this.ownedSkill();
    return this.installed;
  }

  async confirmRemoved(): Promise<boolean> {
    await this.settle();
    const deadline = Date.now() + 15_000;
    while ((await this.skills()).some(skill => skill.skillKey === this.name)) {
      if (Date.now() >= deadline) throw new Error('The uninstalled skill remains in the public catalog');
      await delay(200);
    }
    return !this.installed;
  }

  async beginStateJourney(): Promise<void> {
    if (this.journey || this.source || this.pending) throw new Error('The owned skill state journey already exists');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    if (!['en', 'zh', 'ja', 'ru'].includes(language)) throw new Error('Owned skill labels require the actual persisted UI language');
    const labels = JSON.parse(await readFile(join(repositoryRoot, `src/plugins/skills/locales/${language}/skills.json`), 'utf8'));
    this.journey = { baseline: await this.facts(), language, labels, callsBefore: (await this.calls()).map(call => call.callId), receipts: [], observations: [] };
    await this.save();
  }

  private async facts() {
    const directory = body(await this.electron.fetchHostApi({ path: '/api/runtime-endpoints/list', method: 'GET' })) as { endpoints: { endpointRef: Scope['endpoint']; defaultAgentId: string }[] };
    const scopes: Scope[] = ['openclaw', 'matcha-agent'].map(runtime => {
      const entries = directory.endpoints.filter(value => value.endpointRef.kind === 'native-runtime'
        && value.endpointRef.runtimeAdapterId === runtime && value.endpointRef.runtimeInstanceId === 'local');
      if (entries.length !== 1 || !entries[0].defaultAgentId) throw new Error('Both native peers need their actual default Agent');
      return { kind: runtime === 'openclaw' ? 'runtime-instance' : 'agent', endpoint: entries[0].endpointRef,
        ...(runtime === 'matcha-agent' ? { agentId: entries[0].defaultAgentId } : {}) };
    });
    const catalogs: Skill[][] = [];
    const sessions: unknown[] = [];
    for (const selected of scopes) {
      if (selected.endpoint.runtimeAdapterId === 'openclaw') catalogs.push(await this.skills());
      else {
        const status = body(await this.electron.fetchHostApi({ path: `/api/skills/status?scope=${encodeURIComponent(JSON.stringify(selected))}`, method: 'GET' }));
        if (status.ready === false || status.error || !Array.isArray(status.skills)) throw new Error('The peer native Skills directory is not ready');
        catalogs.push(status.skills as Skill[]);
      }
      sessions.push(body(await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
        id: 'session.management', operationId: 'sessions.list', scope: { kind: 'runtime-instance', endpoint: selected.endpoint },
        target: { kind: 'runtime-endpoint' }, input: { endpoint: selected.endpoint },
      } })));
    }
    const routing = body(await this.electron.fetchHostApi({ path: '/api/provider-routing', method: 'GET' }));
    const routes = (routing.routing as { routes: { capability: string; primary: { modelId: string }; fallbacks: unknown[] }[] }).routes.filter(route => route.capability === 'chat');
    if (routes.length !== 1 || routes[0].primary.modelId !== 'personal/gpt-6-luna' || routes[0].fallbacks.length) throw new Error('The owned skill journey requires the unchanged luna route without fallback');
    return { scopes, catalogs, sessions, routing };
  }

  async confirmState(enabled: boolean): Promise<void> {
    if (!this.pending || !['enable', 'disable'].includes(this.pending.operation)
      || (this.pending.operation === 'enable') !== enabled) throw new Error('The matching owned UI toggle must be armed first');
    await this.settle();
    await this.ownedSkill();
  }

  async observeState(phase: string, ui: { card: string; availability: string; detail: string | null; title: string | null; detailAvailability: string | null; detailState: string | null }): Promise<void> {
    if (!this.journey || this.expectedEnabled === undefined) throw new Error('A confirmed owned skill state is required');
    const facts = await this.facts();
    const skill = await this.ownedSkill();
    const readme = body(await this.electron.fetchHostApi({ path: '/api/skills/readme', method: 'POST', body: { skillKey: this.name, filePath: skill.filePath, baseDir: skill.baseDir, scope } }));
    const readback = { enabled: skill.disabled === false, sameManifest: readme.success === true && readme.content === this.manifest, uninstallable: skill.uninstallable };
    const foreign = [facts.catalogs[0].filter(skill => skill.skillKey !== this.name), facts.catalogs[1]];
    const labels = this.journey.labels;
    const availability = skill.disabled || skill.unavailableReason === 'disabled' ? labels.detail.disabled
      : skill.eligible ? labels.availability.eligible : labels.availability[skill.selectable === false ? 'unselectable' : 'unknown'];
    const matches = ui.card === String(this.expectedEnabled) && ui.availability === availability
      && (ui.detail === null || ui.detail === ui.card && ui.title === this.name && ui.detailAvailability === availability
        && ui.detailState === (this.expectedEnabled ? labels.detail.enabled : labels.detail.disabled))
      && readback.enabled === this.expectedEnabled && readback.sameManifest && readback.uninstallable
      && isDeepStrictEqual(foreign, this.journey.baseline.catalogs)
      && ['scopes', 'sessions', 'routing'].every(key => isDeepStrictEqual(facts[key as 'scopes' | 'sessions' | 'routing'], this.journey!.baseline[key as 'scopes' | 'sessions' | 'routing']));
    this.journey.observations.push({ phase, ui, facts, readback, readme, matches });
    await this.save();
    if (phase.includes('reload') || phase.includes('detail')) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `local-skill-${phase}.png`) });
    if (!matches) throw new Error('The owned skill UI, availability, complete manifest, foreign directory or native facts differ');
  }

  async confirmStateJourneyRestored(): Promise<boolean> {
    if (!this.journey) return true;
    if (this.pending || this.installed) throw new Error('The owned skill state journey has not settled and removed its resource');
    const final = await this.facts();
    const writes = (await this.calls()).filter(call => !this.journey!.callsBefore.includes(call.callId) && call.detail.access !== 'read');
    const confirmed = this.journey.receipts.map(receipt => receipt.call.callId);
    this.journey.final = final;
    this.journey.finalCalls = writes;
    this.journey.finalUnchanged = isDeepStrictEqual(final, this.journey.baseline)
      && writes.length === confirmed.length && writes.every(call => confirmed.includes(call.callId))
      && new Set(confirmed).size === confirmed.length;
    await this.save();
    if (!this.journey.finalUnchanged) throw new Error('The complete native catalogs, Sessions, routing or owned write audit were not restored');
    return true;
  }

  private async save(): Promise<void> {
    if (!this.journey) return;
    await writeFile(join(this.electron.outputDirectory, 'local-skills-state.json'), JSON.stringify({ ...this.journey,
      name: this.name, description: this.description, manifest: this.manifest, source: this.source,
      expectedEnabled: this.expectedEnabled, installed: this.installed, pending: this.pending,
      scope, modelMessagesSubmitted: 0, skillExecutionsSubmitted: 0,
    }, null, 2));
  }

  async release(): Promise<void> {
    if (!this.source) return;
    if (this.pending || this.installed) throw new Error('Unresolved local skill state retains the owned fixture for reconciliation');
    const metadata = await lstat(this.source);
    const entries = await readdir(this.source);
    if (!metadata.isDirectory() || metadata.isSymbolicLink() || entries.some(name => !['SKILL.md', 'references'].includes(name))) {
      throw new Error('Refusing to remove an unexpected local skill source');
    }
    await rm(this.source, { recursive: true });
    this.source = undefined;
    if (this.journey) this.journey.sourceReleased = true;
    await this.save();
  }
}

import { Ability } from '@serenity-js/core';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { UseElectron } from './use-electron.ability.js';

const endpoint = { kind: 'native-runtime', runtimeAdapterId: 'openclaw', runtimeInstanceId: 'local' } as const;
type Identity = { endpoint: typeof endpoint | FilterIdentity['endpoint']; agentId: string; sessionKey: string };
type TaskItem = { id: string; subject: string; description: string; status: string };
type FilterIdentity = { endpoint: { kind: 'native-runtime'; runtimeAdapterId: 'matcha-agent'; runtimeInstanceId: 'local' }; agentId: string; sessionKey: string };
type FilterTask = TaskItem & { blockedBy: string[]; blocks: string[]; createdAt: number; updatedAt: number; owner?: string; activeForm?: string; metadata?: Record<string, unknown> };
type FilterSnapshot = { identity: FilterIdentity; tasks: FilterTask[]; todos: unknown[] };
type FilterUi = {
  runtime: string; scope: string; window: string; status: string; counts: string[];
  from: string; to: string; titles: string[]; statuses: string[]; empty: string[];
  errors: string[]; refreshEnabled: boolean; dialogs: number; at: number;
};

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function snapshot(value: unknown): TaskItem[] {
  const body = record(value);
  if (!Array.isArray(body.todos) || !Array.isArray(body.tasks) || !body.tasks.every(value => {
    const task = record(value);
    return typeof task.id === 'string' && task.id.length > 0 && typeof task.subject === 'string'
      && typeof task.description === 'string' && ['pending', 'in_progress', 'completed', 'deleted'].includes(String(task.status));
  })) throw new Error('The public task snapshot has an invalid task/todo collection');
  return body.tasks as TaskItem[];
}

export class TasksLifecycle extends Ability {
  readonly subject = `E2E task lifecycle ${randomUUID()}`;
  readonly description = `Create, complete, and delete only ${this.subject}`;
  readonly privateMarker = `private-task-request-${randomUUID()}`;
  private identity?: Identity;
  private taskId?: string;
  private pending?: 'create' | 'run' | 'complete' | 'delete';
  private filters?: { runtimeName: string; agentId: string; catalog: FilterIdentity[]; snapshots: FilterSnapshot[]; routing: unknown };
  private readonly filterEvidence: Record<string, unknown>[] = [];
  private lifecycleBaseline?: FilterSnapshot[];
  private lifecycleStatus: 'pending' | 'in_progress' = 'pending';
  private taskMutationsSubmitted = 0;
  private readonly lifecycleEvidence: Record<string, unknown>[] = [];

  constructor(private readonly electron: UseElectron) { super(); }

  private async readFilterPublic(path: string, body?: unknown): Promise<Record<string, unknown>> {
    const reply = await this.electron.fetchHostApi({ path, method: body === undefined ? 'GET' : 'POST', body, timeoutMs: 15_000 });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200) {
      const failure = record(record(reply.ok ? reply.data.json : undefined).failure);
      const code = typeof failure.code === 'string' && /^[a-z_]+$/.test(failure.code) ? failure.code : 'unrecorded';
      const stage = typeof failure.stage === 'string' && /^[a-z_]+$/.test(failure.stage) ? failure.stage : 'unrecorded';
      this.filterEvidence.push({ phase: 'public-read-failed', path, status: reply.ok ? reply.data.status : 'ipc', stage, code });
      await this.saveFilterEvidence();
      throw new Error(`Task filter public read failed: ${reply.ok ? `HTTP ${reply.data.status}` : 'IPC'} ${stage}/${code}; no identity fallback or empty snapshot`);
    }
    return record(reply.data.json);
  }

  private async filterCatalog(): Promise<FilterIdentity[]> {
    const filterEndpoint = { kind: 'native-runtime', runtimeAdapterId: 'matcha-agent', runtimeInstanceId: 'local' } as const;
    const body = await this.readFilterPublic('/api/capabilities/execute', {
      id: 'session.management', operationId: 'sessions.list', scope: { kind: 'runtime-instance', endpoint: filterEndpoint },
      target: { kind: 'runtime-endpoint' }, input: { endpoint: filterEndpoint },
    });
    if (Object.keys(body).length !== 1 || !Array.isArray(body.sessions)) throw new Error('Task filters require the exact successful public session catalog response');
    const identities = body.sessions.map(value => {
      const identity = record(record(value).sessionIdentity);
      if (!isDeepStrictEqual(identity.endpoint, filterEndpoint) || typeof identity.agentId !== 'string'
        || !/^[A-Za-z0-9_-]+$/.test(identity.agentId) || typeof identity.sessionKey !== 'string' || !identity.sessionKey) {
        throw new Error('Task filters require the exact public native session identities');
      }
      return { endpoint: filterEndpoint, agentId: identity.agentId, sessionKey: identity.sessionKey };
    });
    identities.sort((left, right) => left.sessionKey.localeCompare(right.sessionKey));
    if (new Set(identities.map(identity => identity.sessionKey)).size !== identities.length) throw new Error('Task filter catalog contains duplicate identities');
    return identities;
  }

  private async readFilterSnapshots(identities: FilterIdentity[]): Promise<FilterSnapshot[]> {
    const snapshots: FilterSnapshot[] = [];
    for (const identity of identities) {
      const described = await this.readFilterPublic('/api/capabilities/describe', { id: 'task.management', scope: { kind: 'session', identity } });
      const capability = record(described.capability);
      if (capability.availability !== 'available' || !Array.isArray(capability.operations)
        || !capability.operations.some(operation => record(operation).id === 'tasks.list')) throw new Error('The selected real Matcha session must support task reads');
      const body = await this.readFilterPublic('/api/capabilities/execute', {
        id: 'task.management', operationId: 'tasks.list', scope: { kind: 'session', identity },
        target: { kind: 'task-manager', identity }, input: { sessionIdentity: identity },
      });
      if (Object.keys(body).length !== 2 || !Array.isArray(body.tasks) || !Array.isArray(body.todos)) throw new Error('Task filters require the full public task/todo snapshot');
      snapshot(body);
      for (const value of body.tasks) {
        const task = record(value);
        if (!Array.isArray(task.blockedBy) || !Array.isArray(task.blocks)
          || !Number.isSafeInteger(task.createdAt) || !Number.isSafeInteger(task.updatedAt)
          || Number(task.createdAt) < 0 || Number(task.updatedAt) < 0) throw new Error('Task filters require native timestamps and dependency lists');
      }
      snapshots.push({ identity, tasks: body.tasks as FilterTask[], todos: body.todos });
    }
    return snapshots;
  }

  async prepareFilters() {
    if (this.filters) throw new Error('Task filtering baseline must be captured once');
    const directory = await this.readFilterPublic('/api/runtime-endpoints/list');
    const runtimes = Array.isArray(directory.endpoints) ? directory.endpoints.map(record) : [];
    const matches = runtimes.filter(runtime => record(runtime.endpointRef).runtimeAdapterId === 'matcha-agent');
    const runtime = matches[0];
    if (matches.length !== 1 || !runtime || !isDeepStrictEqual(runtime.endpointRef, { kind: 'native-runtime', runtimeAdapterId: 'matcha-agent', runtimeInstanceId: 'local' }) || record(runtime.lifecycle).ready !== true
      || record(record(runtime.controlState).readiness).ready !== true || typeof runtime.displayName !== 'string'
      || !Array.isArray(runtime.agents) || !runtime.agents.some(agent => record(agent).agentId === runtime.defaultAgentId)
      || !Array.isArray(runtime.capabilityFamilies) || !runtime.capabilityFamilies.some(family => record(family).family === 'task' && record(family).availability === 'supported')) {
      throw new Error('Task filtering requires the real ready local Matcha Agent task runtime');
    }
    const catalog = await this.filterCatalog();
    const agentId = String(runtime.defaultAgentId);
    const identities = catalog.filter(identity => identity.agentId === agentId);
    if (!identities.length) throw new Error('The fixed default Matcha Agent needs existing real sessions; no seeding or fallback is allowed');
    const snapshots = await this.readFilterSnapshots(identities);
    const routing = await this.readFilterPublic('/api/provider-routing');
    const routes = record(routing.routing).routes;
    const chat = Array.isArray(routes) ? routes.map(record).filter(route => route.capability === 'chat') : [];
    if (chat.length !== 1 || record(chat[0].primary).modelId !== 'personal/gpt-6-luna'
      || !Array.isArray(chat[0].fallbacks) || chat[0].fallbacks.length) throw new Error('Task filtering must preserve the dedicated luna default with no fallback');
    this.filters = { runtimeName: runtime.displayName, agentId, catalog, snapshots, routing };
    const tasks = snapshots.flatMap(value => value.tasks);
    const stamps = tasks.map(task => this.filterTimestamp(task)).filter((value): value is number => value !== null);
    const dates = await this.electron.page.evaluate(stamps => {
      const day = (stamp: number) => { const date = new Date(stamp); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };
      const latest = stamps.length ? Math.max(...stamps) : Date.now();
      const next = new Date(Math.max(Date.now(), latest)); next.setDate(next.getDate() + 2);
      return { populatedDay: day(latest), emptyDay: day(next.getTime()), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    }, stamps);
    this.filterEvidence.push({ phase: 'baseline', ...this.filters, ...dates });
    await this.saveFilterEvidence();
    return { runtimeName: runtime.displayName, scope: `agent:${agentId}`, snapshots, ...dates };
  }

  private filterTimestamp(task: FilterTask): number | null {
    for (const value of [task.updatedAt, task.createdAt]) if (Number.isFinite(value) && value > 0) return value < 1_000_000_000_000 ? value * 1000 : value;
    return null;
  }

  async observeFilters(phase: string, ui: FilterUi, expectedSnapshots?: FilterSnapshot[]): Promise<void> {
    if (!this.filters) throw new Error('Task filters require their original public baseline');
    const baseline = this.filters;
    const expected = expectedSnapshots ?? baseline.snapshots;
    const nativeReRead = ['initial', 'reloaded', 'restored'].includes(phase);
    const catalog = nativeReRead ? await this.filterCatalog() : baseline.catalog;
    const snapshots = nativeReRead ? await this.readFilterSnapshots(catalog.filter(identity => identity.agentId === baseline.agentId)) : expected;
    const routing = nativeReRead ? await this.readFilterPublic('/api/provider-routing') : baseline.routing;
    const nativeUnchanged = isDeepStrictEqual(catalog, baseline.catalog) && isDeepStrictEqual(snapshots, expected) && isDeepStrictEqual(routing, baseline.routing);
    const bounds = await this.electron.page.evaluate(({ from, to }) => {
      const ordered = [from, to].filter(Boolean).sort();
      return { start: from ? Date.parse(`${ordered[0]}T00:00:00`) : null,
        end: to ? Date.parse(`${ordered[ordered.length - 1]}T23:59:59.999`) : null };
    }, ui);
    const tasks = snapshots.flatMap(value => value.tasks);
    const dated = tasks.filter(task => {
      const stamp = this.filterTimestamp(task);
      if (ui.window === '7d' || ui.window === '30d') {
        const cutoff = ui.at - (ui.window === '7d' ? 7 : 30) * 86_400_000;
        if (stamp !== null && Math.abs(stamp - cutoff) < 120_000) throw new Error('Native task falls within the page clock boundary; do not relax the date comparison');
        return stamp !== null && stamp >= cutoff;
      }
      return (bounds.start === null && bounds.end === null) || (stamp !== null && (bounds.start === null || stamp >= bounds.start) && (bounds.end === null || stamp <= bounds.end));
    });
    const counts = [dated.length, dated.filter(task => task.status === 'in_progress').length, dated.filter(task => task.status === 'pending').length,
      dated.filter(task => task.status === 'completed').length, dated.filter(task => task.status !== 'completed').length];
    const selected = dated.filter(task => ui.status === 'all' || (ui.status === 'running' ? task.status === 'in_progress' : ui.status === 'waiting' ? task.status === 'pending'
      : ui.status === 'completed' ? task.status === 'completed' : task.status !== 'completed'));
    const visibleTasks = [...selected];
    const visibleRowsMatch = ui.titles.length === ui.statuses.length && ui.titles.every((title, index) => {
      const position = visibleTasks.findIndex(task => (task.subject.trim() || 'Untitled task') === title && task.status === ui.statuses[index]);
      return position >= 0 && Boolean(visibleTasks.splice(position, 1));
    });
    const countsMatch = isDeepStrictEqual(ui.counts.map(value => Number(value.replace(/\D/g, ''))), counts) && ui.counts.every(value => value.trim() !== '');
    const presentationMatches = ui.runtime === baseline.runtimeName && ui.scope === `agent:${baseline.agentId}` && !ui.errors.length && ui.refreshEnabled
      && ui.dialogs === 0 && countsMatch && visibleRowsMatch && (selected.length ? ui.titles.length > 0 && !ui.empty.length
        : !ui.titles.length && ui.empty.length === 1 && ['暂无任务', 'No tasks available'].includes(ui.empty[0]));
    this.filterEvidence.push({ phase, ui, catalog, snapshots, routing, nativeReRead, dateBounds: bounds, expectedCounts: counts, selectedTasks: selected, nativeUnchanged, presentationMatches,
      allRowsVisible: selected.length <= 40 && ui.titles.length === selected.length });
    await this.saveFilterEvidence();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `${this.lifecycleBaseline ? 'matcha-task-filters' : 'task-filters'}-${phase}.png`), timeout: 5_000 });
    if (!nativeUnchanged || !presentationMatches || (selected.length <= 40 && ui.titles.length !== selected.length)) throw new Error('Task filter UI or complete public task/todo baseline did not match exactly; no empty/error substitution');
  }

  private async saveFilterEvidence(): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, this.lifecycleBaseline ? 'matcha-task-filters.json' : 'task-filters.json'), JSON.stringify({ observations: this.filterEvidence,
      taskMutationsSubmitted: this.lifecycleBaseline ? this.taskMutationsSubmitted : 0, modelMessagesSubmitted: 0 }, null, 2));
  }

  async rejectUnsafeRequests() {
    const identity: Identity = { endpoint, agentId: 'main', sessionKey: 'agent:main:invalid' };
    const results = [];
    for (const operationId of ['tasks.unsupported', 'tasks.create']) {
      results.push(await this.rejectInvalidInput(operationId, identity, { subject: this.subject, description: this.description }));
    }
    return { rejected: results.map(result => result.rejected), privateDataWasExposed: results.some(result => result.privateDataWasExposed) };
  }

  async rejectUnsafeUpdate() {
    this.requireOwn(await this.listTasks(), 'completed');
    const result = await this.rejectInvalidInput('tasks.update', this.identity!, { taskId: this.taskId, status: 'completed' });
    this.requireOwn(await this.listTasks(), 'completed');
    return result;
  }

  private async rejectInvalidInput(operationId: string, identity: Identity, input: Record<string, unknown>) {
    const reply = await this.electron.fetchHostApi({
      path: '/api/capabilities/execute', method: 'POST',
      body: {
        id: 'task.management', operationId,
        scope: { kind: 'session', identity }, target: { kind: 'task-manager', identity },
        input: { sessionIdentity: identity, ...input, workspaceDir: this.privateMarker },
      },
    });
    const body = record(reply.ok ? reply.data.json : undefined);
    const failure = record(body.failure);
    const projected = JSON.stringify(reply);
    return {
      rejected: reply.ok && reply.data.status === 400 && reply.data.ok === false
        && body.success === false && body.error === 'The task request parameters are invalid'
        && Object.keys(body).length === 3 && Object.keys(failure).length === 3
        && failure.stage === 'task_request' && failure.code === 'invalid_params' && failure.delivery === 'notSent',
      privateDataWasExposed: projected.includes(this.privateMarker) || projected.includes('workspaceDir'),
    };
  }

  async selectExistingSession(): Promise<void> {
    const reply = await this.electron.fetchHostApi({
      path: '/api/capabilities/execute', method: 'POST', timeoutMs: 60_000,
      body: {
        id: 'session.management', operationId: 'sessions.list',
        scope: { kind: 'runtime-instance', endpoint }, target: { kind: 'runtime-endpoint' }, input: { endpoint },
      },
    });
    const catalog = record(reply.ok ? reply.data.json : undefined);
    if (!reply.ok || reply.data.status !== 200 || !reply.data.ok || !Array.isArray(catalog.sessions)) {
      throw new Error('Tasks lifecycle requires a ready OpenClaw public session catalog');
    }
    // Bind once to a real catalog identity. A failed tasks.list never tries another identity.
    const candidate = catalog.sessions.map(value => record(record(value).sessionIdentity)).find(identity => {
      const actual = record(identity.endpoint);
      return identity.agentId === 'main' && typeof identity.sessionKey === 'string' && identity.sessionKey.length > 0
        && actual.kind === endpoint.kind && actual.runtimeAdapterId === endpoint.runtimeAdapterId
        && actual.runtimeInstanceId === endpoint.runtimeInstanceId;
    });
    if (!candidate) throw new Error('An existing local OpenClaw main session is required; no model prompt or replacement session is created');
    this.identity = { endpoint, agentId: 'main', sessionKey: candidate.sessionKey as string };
    if ((await this.listTasks()).some(task => this.isOwn(task))) throw new Error('The unique lifecycle task already exists');
  }

  async selectExistingMatchaSession(): Promise<void> {
    if (!this.filters) throw new Error('Matcha lifecycle requires the Task Center public filtering baseline');
    this.lifecycleBaseline = structuredClone(this.filters.snapshots);
    this.identity = this.lifecycleBaseline[0].identity;
    if (this.lifecycleBaseline.some(value => value.tasks.some(task => this.isOwn(task)))) throw new Error('The unique Matcha lifecycle task already exists');
    await this.saveLifecycleEvidence('baseline', { snapshots: this.lifecycleBaseline, routing: this.filters.routing });
  }

  async runOwnTask() {
    if (this.pending) throw new Error('A lifecycle mutation is unresolved');
    this.requireOwn(await this.listTasks(), 'pending');
    this.pending = 'run';
    this.taskMutationsSubmitted++;
    await this.saveLifecycleEvidence('running-submitted', {});
    const updated = await this.request('tasks.update', { taskId: this.taskId, status: 'in_progress' });
    await this.saveLifecycleEvidence('running-receipt', { receipt: updated });
    if (updated.outcome !== 'applied') throw new Error('TaskUpdate running is unresolved; preserve the exact task');
    this.pending = undefined;
    this.lifecycleStatus = 'in_progress';
    this.requireOwn(snapshot(updated.snapshot), 'in_progress');
    this.requireOwn(await this.listTasks(), 'in_progress');
    return true;
  }

  async observeLifecycle(phase: string, ui: FilterUi, detail: { id: string; status: string; text: string } | null): Promise<void> {
    if (!this.filters || !this.lifecycleBaseline || this.identity?.endpoint.runtimeAdapterId !== 'matcha-agent') throw new Error('No original Matcha lifecycle baseline');
    const catalog = await this.filterCatalog();
    const current = await this.readFilterSnapshots(catalog.filter(identity => identity.agentId === this.filters!.agentId));
    const restored = phase === 'restored';
    const withoutOwned = current.map(value => ({ ...value, tasks: value.tasks.filter(task => !isDeepStrictEqual(value.identity, this.identity) || task.id !== this.taskId) }));
    const owned = current.flatMap(value => value.tasks.filter(task => this.isOwn(task)).map(task => ({ identity: value.identity, task })));
    const foreignUnchanged = isDeepStrictEqual(withoutOwned, this.lifecycleBaseline) && isDeepStrictEqual(catalog, this.filters.catalog);
    const ownershipMatches = restored ? owned.length === 0 && !this.taskId && !this.pending
      : owned.length === 1 && owned[0].task.id === this.taskId && isDeepStrictEqual(owned[0].identity, this.identity);
    const detailMatches = detail === null || (!restored && detail.id === this.taskId
      && detail.status === owned[0]?.task.status && detail.text.includes(this.description));
    await this.saveLifecycleEvidence(phase, { ui, detail, snapshots: current, catalog, foreignUnchanged, ownershipMatches, detailMatches });
    if (!foreignUnchanged || !ownershipMatches || !detailMatches) throw new Error('Matcha lifecycle ownership, complete foreign tasks/todos or UI detail differs');
    await this.observeFilters(phase, ui, current);
  }

  private async saveLifecycleEvidence(phase: string, facts: Record<string, unknown>): Promise<void> {
    if (!this.lifecycleBaseline) return;
    this.lifecycleEvidence.push({ phase, at: Date.now(), identity: this.identity, taskId: this.taskId ?? null, pending: this.pending ?? null, ...facts });
    await writeFile(join(this.electron.outputDirectory, 'matcha-task-lifecycle.json'), JSON.stringify({
      subject: this.subject, description: this.description, observations: this.lifecycleEvidence,
      taskMutationsSubmitted: this.taskMutationsSubmitted, modelMessagesSubmitted: 0,
    }, null, 2));
  }

  async createOwnTask() {
    if (this.pending || this.taskId) throw new Error('Refusing a second TaskCreate submission');
    this.pending = 'create';
    this.taskMutationsSubmitted++;
    await this.saveLifecycleEvidence('create-submitted', {});
    const created = await this.request('tasks.create', { subject: this.subject, description: this.description });
    await this.saveLifecycleEvidence('create-receipt', { receipt: created });
    const task = record(created.task);
    if (created.outcome !== 'applied' || typeof task.id !== 'string' || !task.id || !this.isOwn(task)) {
      throw new Error('TaskCreate did not confirm an applied owned task; unknown/rejected is not retried or deleted');
    }
    this.taskId = task.id;
    this.pending = undefined;
    this.requireOwn(snapshot(created.snapshot), 'pending');
    const readback = await this.request('tasks.list', {});
    this.requireOwn(snapshot(readback), 'pending');
    await this.saveLifecycleEvidence('created-readback', { snapshot: readback });
    return { id: this.taskId, subject: this.subject, description: this.description, status: 'pending' };
  }

  async completeOwnTask() {
    if (this.pending) throw new Error('A lifecycle mutation is unresolved');
    this.requireOwn(await this.listTasks(), this.lifecycleStatus);
    this.pending = 'complete';
    this.taskMutationsSubmitted++;
    await this.saveLifecycleEvidence('complete-submitted', {});
    const updated = await this.request('tasks.update', { taskId: this.taskId, status: 'completed' });
    await this.saveLifecycleEvidence('complete-receipt', { receipt: updated });
    if (updated.outcome !== 'applied') throw new Error('TaskUpdate completion is unresolved; preserve the exact task');
    this.pending = undefined;
    this.requireOwn(snapshot(updated.snapshot), 'completed');
    this.requireOwn(await this.listTasks(), 'completed');
    return true;
  }

  async markDeleteSubmitted(): Promise<void> {
    if (!this.taskId || this.pending) throw new Error('No settled owned lifecycle task may be deleted');
    this.pending = 'delete';
    this.taskMutationsSubmitted++;
    await this.saveLifecycleEvidence('ui-delete-submitted', {});
  }

  async confirmOwnTaskIsAbsent() {
    const deletedId = this.taskId;
    const tasks = await this.listTasks();
    if (tasks.some(task => task.id === this.taskId || this.isOwn(task))) {
      throw new Error('Task Center deletion is not confirmed; do not resubmit');
    }
    this.pending = undefined;
    this.taskId = undefined;
    await this.saveLifecycleEvidence('ui-deleted-readback', { deletedId, tasks });
    return true;
  }

  async cleanupTarget() {
    if (this.pending === 'delete') {
      await this.confirmOwnTaskIsAbsent();
      return false;
    }
    if (this.pending) throw new Error(`Lifecycle ${this.pending} outcome is unresolved; no mutation is replayed and no task is blindly deleted`);
    if (!this.taskId) return false;
    const task = (await this.listTasks()).find(task => task.id === this.taskId);
    if (!task) { this.taskId = undefined; return false; }
    if (!this.isOwn(task)) throw new Error('Refusing cleanup: exact task ID no longer has this case UUID and description');
    return { id: this.taskId, subject: this.subject, description: this.description, status: task.status };
  }

  async scrollDirectory(selector: string, reset: boolean): Promise<void> {
    await this.electron.page.locator(selector).evaluate((element, reset) => {
      element.scrollTop = reset ? 0 : element.scrollTop + Math.max(element.clientHeight * 0.75, 96);
    }, reset);
  }

  private isOwn(task: Record<string, unknown> | TaskItem): boolean {
    return task.subject === this.subject && task.description === this.description;
  }

  private requireOwn(tasks: TaskItem[], status: string): void {
    if (tasks.filter(task => task.id === this.taskId && this.isOwn(task) && task.status === status).length !== 1) {
      throw new Error(`The authoritative lifecycle task is not uniquely ${status}`);
    }
  }

  private async listTasks(): Promise<TaskItem[]> { return snapshot(await this.request('tasks.list', {})); }

  private async request(operationId: 'tasks.list' | 'tasks.create' | 'tasks.update', input: Record<string, unknown>) {
    if (!this.identity) throw new Error('No authoritative lifecycle session identity has been selected');
    const reply = await this.electron.fetchHostApi({
      path: '/api/capabilities/execute', method: 'POST', timeoutMs: 60_000,
      body: {
        id: 'task.management', operationId,
        scope: { kind: 'session', identity: this.identity }, target: { kind: 'task-manager', identity: this.identity },
        input: { sessionIdentity: this.identity, ...input },
      },
    });
    if (!reply.ok || reply.data.status !== 200 || !reply.data.ok) {
      const body = record(reply.ok ? reply.data.json : undefined);
      const failure = record(body.failure);
      const stage = /^(admission|runtime|session_lookup|task_request|native_start|native_control|native_read|response|transport)$/;
      const code = /^(admission_closed|unsupported|runtime_not_ready|owner_unavailable|invalid_identity|ownership_mismatch|not_found|connect_failed|connection_closed|upgrade_failed|deadline|cancelled|authentication_failed|unsupported_protocol|method_not_found|invalid_params|native_start_failed|native_instance_absent|native_instance_changed|native_cleanup_unconfirmed|session_closed|native_control_error|native_response_lost|task_io|todo_io|task_native_schema|task_lock_conflict|todo_conflict|todo_session_busy|task_dependency_missing|todo_owner_inactive|todo_persistence_disabled|receipt_invalid|protocol|transport|request_rejected|remote_error)$/;
      const safe = typeof failure.stage === 'string' && stage.test(failure.stage)
        && typeof failure.code === 'string' && code.test(failure.code)
        && Object.keys(failure).every(key => ['stage', 'code', 'delivery', 'rpcCode'].includes(key))
        && (!Object.hasOwn(failure, 'delivery') || ['notSent', 'sent', 'unknown', 'responseReceived'].includes(String(failure.delivery)))
        && (!Object.hasOwn(failure, 'rpcCode') || Number.isSafeInteger(failure.rpcCode));
      const diagnostic = safe ? JSON.stringify({ stage: failure.stage, code: failure.code,
        ...(failure.delivery === undefined ? {} : { delivery: failure.delivery }),
        ...(failure.rpcCode === undefined ? {} : { rpcCode: failure.rpcCode }) })
        : Object.hasOwn(body, 'failure') ? 'invalid' : 'absent';
      await this.saveLifecycleEvidence('public-request-failed', { operationId, status: reply.ok ? reply.data.status : 'ipc', diagnostic });
      throw new Error(`${operationId} requires the bound real ${this.identity.endpoint.runtimeAdapterId} task-manager: ${reply.ok ? `HTTP ${reply.data.status}` : `IPC ${reply.error.code}`}; failure=${diagnostic}; no identity fallback`);
    }
    return record(reply.data.json);
  }
}

import { readdir } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import type { StorageRelocation } from './layout';
import { readConfigCopy } from './openclaw/config';
import { checkedFile, copyPath, fileInfo, transcriptFileEdit, writeCopiedFile, writeTranscriptFile, type TranscriptFileEdit } from './openclaw/files';
import { fail, pathRebaser, record, validateRelocation, within, writableRoot, type NativeRecord, type RebasePath } from './openclaw/paths';
import { transcriptHeader, planAgentDatabase } from './openclaw/sessions';
import { planStateDatabase } from './openclaw/state';
import { openCopiedDatabase, text, type DatabasePlan } from './openclaw/sqlite';

/** Called before the coordinator creates a target. Never loads plugin code or opens source databases. */
export async function assertOpenClawStorageRelocationSupported(relocation: StorageRelocation): Promise<void> {
  try {
    validateRelocation(relocation);
    const { config } = await readConfigCopy(relocation.source.openClaw, (value) => value);
    assertMemoryPluginSupported(config);
  } catch (error) { throw sanitized(error); }
}

function assertMemoryPluginSupported(config: NativeRecord): void {
  const id = 'memory-lancedb-pro';
  const plugins = record(config.plugins);
  if (plugins?.enabled === false) return;
  // Native default is memory-core; none/another slot does not activate this memory-only plugin.
  const slot = record(plugins?.slots)?.memory;
  if (typeof slot !== 'string' || slot.trim() !== id) return;
  let enabled: boolean | undefined;
  // config-normalization-shared merges normalized entry ids; later omitted enabled preserves it.
  for (const [key, value] of Object.entries(record(plugins?.entries) ?? {})) {
    if (key.trim().toLowerCase() !== id) continue;
    const entry = record(value);
    if (!entry) enabled = undefined;
    else if (typeof entry.enabled === 'boolean') enabled = entry.enabled;
  }
  if (enabled === false || Array.isArray(plugins?.deny)
    && plugins.deny.some((value) => typeof value === 'string' && value.trim().toLowerCase() === id)) return;
  // Selecting the memory slot is explicit activation even outside plugins.allow. Existing optional
  // plugin artifacts are copied, not upgraded; config/env cannot repair all their hardcoded paths.
  fail('memory_plugin_requires_relocation_compatible_artifact');
}

/** Offline, checksum-verified TARGET COPY only. Caller owns quiescence, rollback and activation.
 * Native 2026.9.3 evidence: io.factory reads authored openclaw.json; paths.ts selects session.store;
 * agent_databases resolves absolute/state-relative DB paths; session_nodes owns entry_json;
 * transcript_events owns messages; workspace-state-identity owns path-derived workspace keys.
 */
export async function relocateOpenClawStorage(relocation: StorageRelocation): Promise<void> {
  const plans: DatabasePlan[] = [];
  try {
    await assertOpenClawStorageRelocationSupported(relocation);
    const root = resolve(relocation.target.openClaw);
    const rootInfo = await fileInfo(root);
    if (!rootInfo?.isDirectory() || rootInfo.isSymbolicLink()) fail('target_copy_missing');
    const rebase = pathRebaser(relocation);
    const config = await readConfigCopy(root, rebase);
    const files = new Map(config.changes);
    const transcripts: TranscriptFileEdit[] = [];
    const agents = await nativeAgentIds(root, config.config);
    // Current OpenClaw refuses these retained import inputs at startup, even beside a SQLite DB.
    // Do not silently import, delete, rename or pretend a path edit makes them runtime-compatible.
    for (const path of [join(root, 'sessions', 'sessions.json'), ...agents.map((id) => join(root, 'agents', id, 'sessions', 'sessions.json'))]) {
      if (await checkedFile(root, path)) fail('legacy_sessions_require_native_doctor');
    }
    const store = record(config.config.session)?.store;
    if (store !== undefined && typeof store !== 'string') fail('invalid_session_store');
    if (typeof store === 'string' && store.trim()) {
      const paths = pathRebaser(relocation);
      if (store.includes('${') || store.trim().startsWith('~') || !isAbsolute(store)) fail('session_store_requires_explicit_absolute_path');
      for (const id of agents) {
        const path = resolve(store.replaceAll('{agentId}', id));
        const owned = Object.values(relocation.target).some((directory) => within(directory, path));
        if (owned && !path.endsWith('.sqlite') && await checkedFile(writableRoot(relocation, path), path)) fail('legacy_sessions_require_native_doctor');
        if (!owned && paths(path) !== path) fail('session_store_outside_copy');
      }
    }
    const statePath = join(root, 'state', 'openclaw.sqlite');
    const agentPaths = new Map<string, string>();
    if (await checkedFile(root, statePath)) {
      const database = await openCopiedDatabase(root, statePath);
      const plan = { database, changes: [] };
      plans.push(plan);
      database.exec('BEGIN IMMEDIATE; PRAGMA defer_foreign_keys = ON;');
      for (const entry of planStateDatabase(plan, relocation, rebase)) agentPaths.set(resolve(entry.path), entry.agentId);
    }
    for (const id of agents) {
      const path = join(root, 'agents', id, 'agent', 'openclaw-agent.sqlite');
      if (await checkedFile(root, path)) agentPaths.set(path, id);
    }
    const roster = record(config.config.agents);
    const entries = record(roster?.entries);
    const configuredAgents: [string, NativeRecord][] = entries
      ? Object.entries(entries).flatMap(([id, value]) => { const agent = record(value); return agent ? [[id, agent]] : []; })
      : Array.isArray(roster?.list) ? roster.list.flatMap((value) => {
        const agent = record(value);
        return agent && typeof agent.id === 'string' ? [[agent.id, agent]] : [];
      }) : [];
    for (const [id, agent] of configuredAgents) {
      if (agent.agentDir === undefined) continue;
      const directory = text(agent.agentDir);
      if (!directory.trim()) continue;
      if (!isAbsolute(directory) || directory.includes('${')) continue; // External/relative paths remain native-authored.
      const path = join(directory, 'openclaw-agent.sqlite');
      if (Object.values(relocation.target).some((target) => within(target, path))
        && await checkedFile(writableRoot(relocation, path), path)) agentPaths.set(path, id);
    }
    // An explicit custom session DB is native-owned even when it is not in the registry yet.
    if (typeof store === 'string' && store.endsWith('.sqlite')) for (const id of agents) {
      const path = resolve(store.replaceAll('{agentId}', id));
      if (Object.values(relocation.target).some((directory) => within(directory, path))
        && await checkedFile(writableRoot(relocation, path), path) && !agentPaths.has(path)) agentPaths.set(path, '');
    }
    for (const [path, expectedOwner] of agentPaths) {
      const database = await openCopiedDatabase(writableRoot(relocation, path), path);
      const plan = { database, changes: [] };
      plans.push(plan);
      database.exec('BEGIN IMMEDIATE; PRAGMA defer_foreign_keys = ON;');
      const owner = planAgentDatabase(plan, rebase);
      if (expectedOwner && owner !== expectedOwner) fail('agent_database_owner_mismatch');
    }
    // Legacy/export transcript files stay byte-identical except their typed session header tokens.
    for (const id of agents) await planTranscriptFiles(root, join(root, 'agents', id, 'sessions'), rebase, transcripts);
    // All planning/unsupported-condition checks finish before any durable edit. Transactions preserve
    // native triggers/FKs; a later I/O failure leaves only the disposable target copy for caller rollback.
    for (const plan of plans) {
      for (const change of plan.changes) plan.database.query(change.sql).run(...change.bindings);
      if (plan.database.query('PRAGMA foreign_key_check').get()) fail('native_foreign_key_violation');
    }
    for (const [path, content] of files) await writeCopiedFile(root, path, content);
    for (const edit of transcripts) await writeTranscriptFile(root, edit);
    for (const plan of plans) plan.database.exec('COMMIT;');
  } catch (error) {
    for (const plan of plans) { try { plan.database.exec('ROLLBACK;'); } catch { /* Already committed or no transaction. */ } }
    throw sanitized(error);
  } finally {
    for (const plan of plans) plan.database.close();
  }
}

async function nativeAgentIds(root: string, config: NativeRecord): Promise<string[]> {
  const ids = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,127}$/u.test(value)) fail('invalid_agent_id');
    ids.add(value);
  };
  const agents = record(config.agents);
  const entries = record(agents?.entries);
  if (entries) Object.keys(entries).forEach(add);
  else if (Array.isArray(agents?.list)) agents.list.forEach((value) => add(record(value)?.id));
  else add('main');
  const path = join(root, 'agents');
  const stat = await fileInfo(path);
  if (stat) {
    if (!stat.isDirectory() || stat.isSymbolicLink()) fail('linked_agents_directory');
    for (const entry of await readdir(path, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) fail('linked_agents_directory');
      if (entry.isDirectory()) add(entry.name);
    }
  }
  return [...ids];
}

async function planTranscriptFiles(root: string, directory: string, rebase: RebasePath, edits: TranscriptFileEdit[]): Promise<void> {
  const stat = await fileInfo(directory);
  if (!stat) return;
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail('linked_transcript_directory');
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.name.endsWith('.jsonl')) continue;
    const path = copyPath(root, join(directory, entry.name));
    const edit = await transcriptFileEdit(root, path, (header) => transcriptHeader(header, rebase));
    if (edit) edits.push(edit);
  }
}

function sanitized(error: unknown): Error {
  return error instanceof Error && /^storage\.openclaw\.[a-z_]+$/u.test(error.message)
    ? error : new Error('storage.openclaw.relocation_failed');
}

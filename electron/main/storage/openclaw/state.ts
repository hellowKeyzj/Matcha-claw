import { createHash } from 'node:crypto';
import { isAbsolute, resolve } from 'node:path';
import type { StorageRelocation } from '../layout';
import { editFields, jsonEdit, parseDocument, renderEdit } from './json';
import { fail, record, within, workspaceIdentityPath, type NativeRecord, type RebasePath } from './paths';
import { columns, hasTable, text, update, validateStateSchema, type DatabasePlan } from './sqlite';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');

function pathRows(plan: DatabasePlan, table: string, keys: readonly string[], fields: readonly string[], rebase: RebasePath): void {
  if (!hasTable(plan.database, table)) return;
  columns(plan.database, table, [...keys, ...fields]);
  for (const row of plan.database.query(`SELECT ${[...new Set([...keys, ...fields])].map((key) => `"${key}"`).join(', ')} FROM "${table}"`).all()) {
    const changes: NativeRecord = {};
    for (const key of fields) {
      if (row[key] === null) continue;
      const before = text(row[key]);
      const after = rebase(before);
      if (after !== before) changes[key] = after;
    }
    update(plan, table, Object.fromEntries(keys.map((key) => [key, row[key]])), changes);
  }
}

function workspaceState(plan: DatabasePlan, rebase: RebasePath): void {
  if (!hasTable(plan.database, 'workspace_setup_state')) return;
  columns(plan.database, 'workspace_setup_state', ['workspace_key', 'workspace_path']);
  columns(plan.database, 'workspace_path_aliases', ['alias_key', 'alias_path', 'workspace_key', 'workspace_path']);
  columns(plan.database, 'workspace_generated_bootstrap_hashes', ['workspace_key', 'filename', 'sha256']);
  const identities = new Map<string, { key: string; path: string }>();
  const aliases = plan.database.query('SELECT alias_key, alias_path, workspace_key, workspace_path FROM workspace_path_aliases').all();
  const move = (key: string, path: string) => {
    const next = rebase(path);
    if (next === path) return;
    if (hash(path) !== key) fail('workspace_identity_requires_doctor');
    const normalized = workspaceIdentityPath(next);
    const identity = { key: hash(normalized), path: normalized };
    const previous = identities.get(key);
    if (previous && previous.key !== identity.key) fail('conflicting_workspace_identity');
    identities.set(key, identity);
  };
  for (const row of plan.database.query('SELECT workspace_key, workspace_path FROM workspace_setup_state').all()) {
    if (row.workspace_path !== null) move(text(row.workspace_key), text(row.workspace_path));
  }
  for (const row of aliases) move(text(row.workspace_key), text(row.workspace_path));
  // Orphan hashed attestations have no reversible path. Preserve them, never guess/drop their hashes.
  for (const [oldKey, identity] of identities) {
    if (plan.database.query('SELECT 1 FROM workspace_setup_state WHERE workspace_key = ?').get(identity.key)) fail('workspace_identity_collision');
    update(plan, 'workspace_setup_state', { workspace_key: oldKey }, { workspace_key: identity.key, workspace_path: identity.path });
    update(plan, 'workspace_generated_bootstrap_hashes', { workspace_key: oldKey }, { workspace_key: identity.key });
  }
  for (const row of aliases) {
    const aliasPath = text(row.alias_path);
    const nextAlias = rebase(aliasPath);
    const target = identities.get(text(row.workspace_key));
    const values: NativeRecord = {};
    if (nextAlias !== aliasPath) {
      if (hash(aliasPath) !== row.alias_key) fail('workspace_alias_requires_doctor');
      const normalized = workspaceIdentityPath(nextAlias);
      const key = hash(normalized);
      if (plan.database.query('SELECT 1 FROM workspace_path_aliases WHERE alias_key = ?').get(key)) fail('workspace_alias_collision');
      values.alias_key = key;
      values.alias_path = normalized;
    }
    if (target) { values.workspace_key = target.key; values.workspace_path = target.path; }
    update(plan, 'workspace_path_aliases', { alias_key: row.alias_key }, values);
  }
}

function installedPlugins(plan: DatabasePlan, rebase: RebasePath): void {
  const row = plan.database.query('SELECT value_json FROM config_machine_state WHERE state_key = ?').get('plugins.installedIndex');
  if (!row) return;
  const raw = text(row.value_json);
  const edit = jsonEdit(parseDocument(raw));
  const index = record(record(edit.value)?.index);
  // Native update/reconcile keeps the durable install ledger without the rebuildable discovery index.
  const records = record(index?.installRecords);
  const recordsOnly = index && Object.keys(index).length === 1 && records;
  if (!index || !recordsOnly && (index.version !== 1 || index.migrationVersion !== 1 || !Array.isArray(index.plugins))) fail('unsupported_installed_plugin_index');
  if (index.installRecords !== undefined && (!records || Object.values(records).some((value) => {
    const source = record(value)?.source;
    return typeof source !== 'string' || !['npm', 'archive', 'path', 'clawhub', 'git', 'marketplace'].includes(source);
  }))) fail('invalid_installed_plugin_records');
  editFields(edit, [
    'index.workspaceDir', 'index.installRecords.*.sourcePath', 'index.installRecords.*.installPath',
    'index.plugins.*.rootDir', 'index.plugins.*.source', 'index.plugins.*.setupSource', 'index.plugins.*.manifestPath',
    'index.plugins.*.installRecord.sourcePath', 'index.plugins.*.installRecord.installPath', 'index.diagnostics.*.source',
  ], rebase);
  // installRecordHash, manifestHash, signatures, integrity and policyHash are retained evidence.
  const next = renderEdit(raw, edit);
  if (next !== raw) update(plan, 'config_machine_state', { state_key: 'plugins.installedIndex' }, { value_json: next });
}

export function planStateDatabase(plan: DatabasePlan, relocation: StorageRelocation, rebase: RebasePath): readonly { path: string; agentId: string }[] {
  validateStateSchema(plan.database);
  const registered: { path: string; agentId: string }[] = [];
  for (const row of plan.database.query('SELECT agent_id, path, schema_version FROM agent_databases').all()) {
    const stored = text(row.path);
    const oldAbsolute = isAbsolute(stored) ? resolve(stored) : resolve(relocation.source.openClaw, stored);
    if (!isAbsolute(stored) && !within(relocation.source.openClaw, oldAbsolute)) fail('invalid_registered_path');
    // Native registry explicitly supports stable external absolute references. They are not ours to mutate.
    const path = rebase(oldAbsolute);
    if (path === oldAbsolute) continue;
    const nextStored = isAbsolute(stored) ? path : stored;
    if (Number(row.schema_version) !== 19) fail('registered_agent_schema_requires_doctor');
    if (nextStored !== stored) update(plan, 'agent_databases', { agent_id: row.agent_id, path: stored }, { path: nextStored });
    registered.push({ path, agentId: text(row.agent_id) });
  }
  workspaceState(plan, rebase);
  installedPlugins(plan, rebase);
  pathRows(plan, 'config_health_entries', ['config_path'], ['config_path'], rebase);
  pathRows(plan, 'projects', ['id'], ['repo_root'], rebase);
  pathRows(plan, 'session_groups', ['name'], ['cwd'], rebase);
  pathRows(plan, 'claw_workspace_files', ['agent_id', 'target_path'], ['workspace', 'source_path', 'target_path'], rebase);
  pathRows(plan, 'acp_sessions', ['session_key'], ['cwd'], rebase);
  if (hasTable(plan.database, 'acp_sessions')) {
    columns(plan.database, 'acp_sessions', ['runtime_options_json']);
    for (const row of plan.database.query('SELECT session_key, runtime_options_json FROM acp_sessions WHERE runtime_options_json IS NOT NULL').all()) {
      const raw = text(row.runtime_options_json);
      const edit = jsonEdit(parseDocument(raw));
      editFields(edit, ['cwd'], rebase);
      const next = renderEdit(raw, edit);
      if (next !== raw) update(plan, 'acp_sessions', { session_key: row.session_key }, { runtime_options_json: next });
    }
  }
  if (hasTable(plan.database, 'acp_replay_sessions')) {
    columns(plan.database, 'acp_replay_sessions', ['session_id', 'cwd', 'estimated_bytes']);
    for (const row of plan.database.query('SELECT session_id, cwd, estimated_bytes FROM acp_replay_sessions').all()) {
      const cwd = text(row.cwd);
      const next = rebase(cwd);
      if (next !== cwd) {
        // Native event-ledger-bytes.ts counts retained UTF-8 metadata, not JSON character count.
        const delta = Buffer.byteLength(next, 'utf8') - Buffer.byteLength(cwd, 'utf8');
        plan.changes.push({ sql: 'UPDATE acp_replay_sessions SET cwd = ?, estimated_bytes = estimated_bytes + ? WHERE session_id = ?', bindings: [next, delta, text(row.session_id)] });
      }
    }
  }
  // A moved managed Git checkout has absolute .git gitdir/commondir links and path-derived
  // repo_fingerprint. Native worktree ownership, not SQL path replacement, must repair it.
  if (hasTable(plan.database, 'worktrees')) {
    for (const row of plan.database.query('SELECT path, repo_root FROM worktrees').all()) {
      if ([row.path, row.repo_root].some((path) => rebase(text(path)) !== path)) fail('managed_worktree_requires_native_owner');
    }
  }
  if (hasTable(plan.database, 'agent_deletion_journal') && plan.database.query('SELECT 1 FROM agent_deletion_journal WHERE cleanup_completed = 0 LIMIT 1').get()) fail('agent_cleanup_incomplete');
  return registered;
}

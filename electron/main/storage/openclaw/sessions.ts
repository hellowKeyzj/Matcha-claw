import { editFields, jsonEdit, parseDocument, renderEdit } from './json';
import { fail, record, type RebasePath } from './paths';
import { columns, hasTable, text, update, validateAgentSchema, type DatabasePlan } from './sqlite';

// config/sessions/legacy-sqlite-marker.ts: the last component may contain a Windows drive colon.
export function transcriptRebaser(rebase: RebasePath): RebasePath {
  return (value) => {
    if (!value.trim().startsWith('sqlite:')) return rebase(value);
    const marker = /^(sqlite:[^:]+:[^:]+:)(.+)$/u.exec(value.trim());
    if (!marker) return fail('invalid_sqlite_session_marker');
    const path = rebase(marker[2]);
    return path === marker[2] ? value : marker[1] + path;
  };
}

export function sessionEntry(raw: string, rebase: RebasePath): string {
  const edit = jsonEdit(parseDocument(raw));
  const entry = record(edit.value);
  if (!entry) return fail('invalid_session_entry');
  const transcript = transcriptRebaser(rebase);
  editFields(edit, ['sessionFile', 'compactionCheckpoints.*.preCompaction.sessionFile', 'compactionCheckpoints.*.postCompaction.sessionFile'], transcript);
  // Node/container cwd belongs to that runtime, not the Gateway filesystem.
  if (!entry.execNode && !entry.repositoryWorkspaceId) {
    editFields(edit, [
      'sessionRoot', 'spawnedWorkspaceDir', 'spawnedCwd', 'worktree.repoRoot', 'worktree.canonicalWorkspaceDir',
      'sessionDiffBaseline.root', 'acp.cwd', 'acp.runtimeOptions.cwd',
    ], rebase);
  }
  // Prompt reports, skillsSnapshot text, CLI cwdHash and arbitrary plugin fields are historical facts.
  return renderEdit(raw, edit);
}

export function transcriptHeader(raw: string, rebase: RebasePath, local = true): string {
  const edit = jsonEdit(parseDocument(raw));
  const header = record(edit.value);
  if (!header || header.type !== 'session') return raw;
  if (local) editFields(edit, ['cwd'], rebase);
  editFields(edit, ['parentSession'], transcriptRebaser(rebase));
  return renderEdit(raw, edit);
}

export function planAgentDatabase(plan: DatabasePlan, rebase: RebasePath): string {
  const owner = validateAgentSchema(plan.database);
  for (const row of plan.database.query('SELECT session_key, current_session_id, entry_json, entry_valid FROM session_nodes').all()) {
    const raw = text(row.entry_json);
    const next = sessionEntry(raw, rebase);
    if (next !== raw) {
      if (row.entry_valid !== 1) fail('session_entry_requires_doctor');
      update(plan, 'session_nodes', { session_key: row.session_key }, { entry_json: next });
      // Keep the native AFTER UPDATE trigger: it marks this path-only edit pending validation.
    }
  }
  // Message event JSON is never passed to a replacer or serialized. Only native session headers are selected.
  for (const row of plan.database.query(`SELECT t.session_id, t.seq, t.event_json, n.entry_json
    FROM transcript_events t
    JOIN session_windows w ON w.session_id = t.session_id
    JOIN session_nodes n ON n.session_key = w.session_key
    WHERE json_valid(t.event_json) AND json_extract(t.event_json, '$.type') = 'session'`).all()) {
    const entry = record(parseDocument(text(row.entry_json)));
    const raw = text(row.event_json);
    const next = transcriptHeader(raw, rebase, !entry?.execNode && !entry?.repositoryWorkspaceId);
    if (next !== raw) update(plan, 'transcript_events', { session_id: row.session_id, seq: row.seq }, { event_json: next });
  }
  // These paths are relative in native memory indexes. Refuse an unexpected absolute owned variant:
  // rewriting it would invalidate chunk IDs/FTS provenance and must be owned by native doctor.
  for (const table of ['memory_index_sources', 'memory_index_chunks']) {
    if (!hasTable(plan.database, table)) continue;
    columns(plan.database, table, ['path']);
    for (const row of plan.database.query(`SELECT DISTINCT path FROM "${table}"`).all()) {
      const path = text(row.path);
      if (rebase(path) !== path) fail('absolute_memory_index_requires_owner');
    }
  }
  return owner;
}

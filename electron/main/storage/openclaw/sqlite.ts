import { createRequire } from 'node:module';
import { checkedFile, fileInfo } from './files';
import { fail, type NativeRecord } from './paths';

export type Binding = string | number | bigint | null | Uint8Array;
interface Statement {
  all(...bindings: Binding[]): NativeRecord[];
  get(...bindings: Binding[]): NativeRecord | null;
  run(...bindings: Binding[]): { changes: number };
}
export interface NativeDatabase {
  query(sql: string): Statement;
  exec(sql: string): void;
  close(): void;
}
interface BunSqlite {
  Database: {
    new(path: string, options: { create: false; readwrite: true; strict: true }): NativeDatabase;
  };
}
const requireBun = createRequire(__filename);
const sqlite = () => requireBun('bun:sqlite') as BunSqlite;

export async function openCopiedDatabase(root: string, path: string): Promise<NativeDatabase> {
  if (!await checkedFile(root, path)) fail('registered_database_missing');
  for (const suffix of ['-wal', '-shm', '-journal']) {
    if (await fileInfo(`${path}${suffix}`)) await checkedFile(root, `${path}${suffix}`);
  }
  const database = new (sqlite().Database)(path, { create: false, readwrite: true, strict: true });
  database.exec('PRAGMA trusted_schema = OFF; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 0;');
  return database;
}

export function hasTable(database: NativeDatabase, table: string): boolean {
  const row = database.query('SELECT type FROM sqlite_schema WHERE name = ?').get(table);
  if (row && row.type !== 'table') fail('invalid_native_schema');
  return Boolean(row);
}

export function columns(database: NativeDatabase, table: string, required: readonly string[]): void {
  if (!hasTable(database, table)) fail('native_schema_requires_doctor');
  const found = new Set(database.query(`PRAGMA table_info("${table}")`).all().map((row) => row.name));
  if (required.some((column) => !found.has(column))) fail('native_schema_requires_doctor');
}

export function validateStateSchema(database: NativeDatabase): void {
  const published = database.query('PRAGMA user_version').get()?.user_version;
  columns(database, 'config_machine_state', ['state_key', 'value_json', 'updated_at_ms']);
  const marker = database.query('SELECT value_json FROM config_machine_state WHERE state_key = ?').get('state.schema.contentVersion');
  let content: unknown = published;
  if (marker) {
    try { content = JSON.parse(text(marker.value_json)); } catch { fail('invalid_native_schema'); }
  }
  if (typeof published !== 'number' || typeof content !== 'number' || !Number.isInteger(content)) fail('invalid_native_schema');
  if (Math.max(published, content) > 16) fail('newer_state_schema');
  if (Math.max(published, content) !== 16) fail('state_schema_requires_doctor');
  columns(database, 'agent_databases', ['agent_id', 'path', 'schema_version']);
  const primaryKey = database.query('PRAGMA table_info(agent_databases)').all().filter((row) => Number(row.pk) > 0).sort((a, b) => Number(a.pk) - Number(b.pk)).map((row) => row.name);
  if (primaryKey.join(',') !== 'agent_id,path') fail('invalid_native_schema');
}

export function validateAgentSchema(database: NativeDatabase): string {
  columns(database, 'schema_meta', ['meta_key', 'role', 'schema_version', 'agent_id']);
  const metadata = database.query('SELECT role, schema_version, agent_id FROM schema_meta WHERE meta_key = ?').get('primary');
  const version = database.query('PRAGMA user_version').get()?.user_version;
  if (!metadata || metadata.role !== 'agent') fail('invalid_native_schema');
  if (Number(version) > 19 || Number(metadata.schema_version) > 19) fail('newer_agent_schema');
  if (version !== 19 || metadata.schema_version !== 19) fail('agent_schema_requires_doctor');
  columns(database, 'session_nodes', ['session_key', 'current_session_id', 'entry_json', 'entry_valid']);
  columns(database, 'session_windows', ['session_id', 'session_key']);
  columns(database, 'transcript_events', ['session_id', 'seq', 'event_json']);
  return text(metadata.agent_id);
}

export function text(value: unknown): string {
  if (typeof value !== 'string') fail('invalid_native_record');
  return value;
}

export interface SqlChange { readonly sql: string; readonly bindings: readonly Binding[] }
export interface DatabasePlan { readonly database: NativeDatabase; readonly changes: SqlChange[] }

export function update(plan: DatabasePlan, table: string, keys: NativeRecord, values: NativeRecord): void {
  const entries = Object.entries(values);
  if (!entries.length) return;
  const bind = (value: unknown): Binding => {
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint' || value instanceof Uint8Array) return value;
    return fail('invalid_native_record');
  };
  const where = Object.entries(keys);
  plan.changes.push({
    sql: `UPDATE "${table}" SET ${entries.map(([key]) => `"${key}" = ?`).join(', ')} WHERE ${where.map(([key]) => `"${key}" IS ?`).join(' AND ')}`,
    bindings: [...entries.map(([, value]) => bind(value)), ...where.map(([, value]) => bind(value))],
  });
}

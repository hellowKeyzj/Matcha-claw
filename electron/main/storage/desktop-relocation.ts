import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { lstat, open, readdir, readFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { replaceFileAtomically } from '../../utils/private-file';
import { ordinaryFsPath } from '../../utils/fs-path';
import { assertStorageDirectory } from './configuration';
import type { StorageRelocation } from './layout';

function key(path: string): string { return resolve(path).toLowerCase(); }
function inside(root: string, path: string): boolean {
  const suffix = relative(key(root), key(path));
  return suffix === '' || suffix !== '..' && !suffix.startsWith(`..${sep}`) && !isAbsolute(suffix);
}
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
async function copiedFile(path: string): Promise<boolean> {
  assertStorageDirectory(dirname(path));
  let info;
  try { info = await lstat(path); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw error; }
  if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1) throw new Error('storage.redirected_owner_file');
  return true;
}
async function optionalJson(path: string): Promise<unknown> {
  return await copiedFile(path) ? JSON.parse(await readFile(path, 'utf8')) as unknown : undefined;
}

// Only owner path fields call this; never apply it to message bodies or arbitrary JSON strings.
export function relocatedOwnerPath(path: string, relocation: StorageRelocation): string {
  if (!isAbsolute(path)) return path;
  const absolute = ordinaryFsPath(path);
  const roots = Object.entries(relocation.source)
    .filter(([name]) => name !== 'productState')
    .sort((a, b) => b[1].length - a[1].length);
  for (const [name, source] of roots) {
    if (inside(source, absolute)) return join(relocation.target[name as keyof typeof relocation.target], relative(source, absolute));
  }
  return path;
}

export function isDisposableDesktopPath(desktop: string, path: string): boolean {
  const parts = relative(desktop, path).toLowerCase().split(sep);
  // preparePluginPython owns this exact venv root and recreates it from the immutable package.
  return parts.length === 4 && parts[0] === 'app-plugins' && parts[1] === 'data' && !!parts[2] && parts[3] === '.python';
}

export async function relocateDesktopStorage(relocation: StorageRelocation, copiedFiles: ReadonlySet<string>): Promise<void> {
  const path = join(relocation.target.desktop, 'iab', 'aw-browser-downloads.json');
  const history = await optionalJson(path);
  if (history === undefined) return;
  if (!Array.isArray(history)) throw new Error('storage.desktop.invalid_download_history');
  let changed = false;
  for (const value of history) {
    if (!object(value) || typeof value.savePath !== 'string' || !isAbsolute(value.savePath)) {
      throw new Error('storage.desktop.invalid_download_history');
    }
    const target = relocatedOwnerPath(value.savePath, relocation);
    if (key(target) === key(value.savePath)) continue;
    // A download into an excluded/uncopied directory still belongs to its original path.
    if (!copiedFiles.has(key(target))) continue;
    if (value.recovery !== undefined || value.recoveryIdentity !== undefined) {
      throw new Error('storage.desktop.download_recovery_requires_completion');
    }
    value.savePath = target;
    changed = true;
  }
  if (changed) await replaceFileAtomically(path, `${JSON.stringify(history, null, 2)}\n`);
}

export async function writeMatchaProjectRelocation(relocation: StorageRelocation, manifest: string): Promise<void> {
  const cwds = new Set<string>();
  const add = (value: unknown): void => {
    if (typeof value !== 'string') return;
    const cwd = ordinaryFsPath(value);
    if (isAbsolute(cwd)) cwds.add(cwd);
  };
  const databasePath = join(relocation.target.matchaAgent, 'state', 'app-server.sqlite3');
  if (await copiedFile(databasePath)) {
    for (const suffix of ['-wal', '-shm', '-journal']) await copiedFile(`${databasePath}${suffix}`);
    // This is the verified target copy. SQLite may recover its copied WAL, never the source's.
    const { Database } = createRequire(__filename)('bun:sqlite') as { Database: new (path: string, options: { readonly: boolean }) => {
      query(sql: string): { all(): { cwd: unknown }[] }; close(): void;
    } };
    const database = new Database(databasePath, { readonly: true });
    try {
      for (const row of database.query("SELECT json_extract(record, '$.workspace') AS cwd FROM managed_sessions").all()) add(row.cwd);
    } finally { database.close(); }
  }
  const config = await optionalJson(join(relocation.target.matchaAgent, 'matcha-agent.json'));
  const ids = new Set<string>();
  if (object(config) && object(config.agents)) for (const id of Object.keys(config.agents)) ids.add(id);
  const agentsRoot = join(relocation.target.matchaAgent, 'agents');
  assertStorageDirectory(agentsRoot);
  let agents: string[] = [];
  try { agents = await readdir(agentsRoot); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  for (const id of agents) ids.add(id);
  const readSessions = async (directory: string): Promise<void> => {
    assertStorageDirectory(directory);
    let entries: string[];
    try { entries = await readdir(directory); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error; }
    for (const name of entries) {
      const path = join(directory, name);
      const info = await lstat(path);
      if (info.isSymbolicLink()) throw new Error('storage.matcha.redirected_project');
      if (info.isDirectory()) await readSessions(path);
      else if (info.isFile() && name.endsWith('.jsonl')) {
        await copiedFile(path);
        const stream = createReadStream(path);
        const lines = createInterface({ input: stream, crlfDelay: Infinity });
        try {
          for await (const line of lines) {
            if (!line.trim()) continue;
            let entry: unknown;
            // Native history skips malformed lines and unfinished tails, including BOM-prefixed input.
            try { entry = JSON.parse(line.charCodeAt(0) === 0xfeff ? line.slice(1) : line); }
            catch { continue; }
            if (object(entry)) add(entry.cwd);
          }
        } finally { lines.close(); stream.destroy(); }
      }
    }
  };
  for (const id of ids) {
    if (!id || id === '.' || id === '..' || /[/\\\0]/.test(id)) throw new Error('storage.matcha.invalid_agent');
    add(join(relocation.source.matchaAgent, 'agents', id, 'workspace'));
    const runtime = join(relocation.target.matchaAgent, 'agents', id, 'runtime');
    await readSessions(join(runtime, 'projects'));
    let names: string[];
    try { names = await readdir(runtime); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue; throw error; }
    for (const name of names) {
      if (name !== '.config.json' && !(name.startsWith('.claude') && name.endsWith('.json'))) continue;
      const value = await optionalJson(join(runtime, name));
      if (object(value) && object(value.projects)) for (const cwd of Object.keys(value.projects)) add(cwd);
    }
  }
  const bun = (globalThis as typeof globalThis & { Bun?: { hash(value: string): bigint } }).Bun;
  if (!bun) throw new Error('storage.bun_required');
  const projectKey = (cwd: string): string => {
    const sanitized = cwd.replace(/[^a-zA-Z0-9]/g, '-');
    return sanitized.length <= 200 ? sanitized : `${sanitized.slice(0, 200)}-${bun.hash(cwd).toString(36)}`;
  };
  const buckets = [...cwds].sort().map((sourceCwd) => {
    const targetCwd = relocatedOwnerPath(sourceCwd, relocation);
    return { sourceCwd, targetCwd, sourceKey: projectKey(sourceCwd), targetKey: projectKey(targetCwd) };
  });
  const file = await open(`${manifest}.matcha-projects.json`, 'wx', 0o600);
  try { await file.writeFile(JSON.stringify({ version: 1, buckets })); await file.sync(); }
  finally { await file.close(); }
}

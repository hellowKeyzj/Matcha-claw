import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';

export type StorageConfiguration =
  | Readonly<{ version: 1; kind: 'unified'; root: string }>
  | Readonly<{ version: 1; kind: 'existing'; desktop: string; openClaw: string; matchaAgent: string }>;

export interface StorageLayout {
  readonly desktop: string;
  readonly host: string;
  readonly openClaw: string;
  readonly matchaAgent: string;
  readonly productState: string;
  readonly runtimeLocal: string;
  readonly tools: string;
  readonly cache: string;
  readonly logs: string;
  readonly temp: string;
}

export interface StorageRelocation {
  readonly version: 1;
  readonly source: StorageLayout;
  readonly target: StorageLayout;
}

export function storageLayout(configuration: StorageConfiguration): StorageLayout {
  if (configuration.kind === 'existing') {
    const { desktop, openClaw, matchaAgent } = configuration;
    return Object.freeze({
      desktop, openClaw, matchaAgent,
      host: join(desktop, 'runtime-host'),
      productState: openClaw,
      runtimeLocal: join(desktop, 'runtime-local'),
      tools: join(desktop, 'tools'),
      cache: join(desktop, 'managed-cache'),
      logs: join(desktop, 'logs'),
      temp: join(desktop, 'temp'),
    });
  }
  const { root } = configuration;
  return Object.freeze({
    desktop: join(root, 'data', 'desktop'),
    host: join(root, 'data', 'host'),
    openClaw: join(root, 'data', 'openclaw'),
    matchaAgent: join(root, 'data', 'matcha-agent'),
    productState: join(root, 'data', 'host'),
    runtimeLocal: join(root, 'data', 'runtime-local'),
    tools: join(root, 'tools'),
    cache: join(root, 'cache'),
    logs: join(root, 'logs', 'desktop'),
    temp: join(root, 'temp'),
  });
}

export function parseStorageConfiguration(value: unknown): StorageConfiguration {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('storage.invalid_configuration');
  const record = value as Record<string, unknown>;
  const path = (key: string): string => {
    const entry = record[key];
    if (typeof entry !== 'string' || !entry.trim() || entry.includes('\0') || !isAbsolute(entry)) {
      throw new Error('storage.invalid_configuration');
    }
    return resolve(entry);
  };
  if (record.version !== 1) throw new Error('storage.invalid_configuration');
  if (record.kind === 'unified' && Object.keys(record).length === 3) {
    return { version: 1, kind: 'unified', root: path('root') };
  }
  if (record.kind === 'existing' && Object.keys(record).length === 5) {
    return { version: 1, kind: 'existing', desktop: path('desktop'), openClaw: path('openClaw'), matchaAgent: path('matchaAgent') };
  }
  throw new Error('storage.invalid_configuration');
}

export function storageEnvironment(configuration: StorageConfiguration, paths = storageLayout(configuration)): NodeJS.ProcessEnv {
  return {
    OPENCLAW_CONFIG_DIR: paths.openClaw,
    OPENCLAW_STATE_DIR: paths.openClaw,
    OPENCLAW_CONFIG_PATH: join(paths.openClaw, 'openclaw.json'),
    MATCHA_AGENT_HOME: paths.matchaAgent,
    MATCHA_AGENT_CACHE_DIR: join(paths.cache, 'matcha-agent'),
    UV_CACHE_DIR: join(paths.cache, 'uv'),
    UV_PYTHON_INSTALL_DIR: join(paths.tools, 'python'),
    CLAUDE_CODE_TMPDIR: join(paths.temp, 'matcha-agent'),
    TMPDIR: paths.temp, TEMP: paths.temp, TMP: paths.temp,
    ...(configuration.kind === 'unified' ? {
      MATCHA_LARK_UAT_DIR: join(paths.openClaw, 'credentials', 'feishu-uat'),
      MATCHA_MEMORY_OAUTH_PATH: join(paths.openClaw, '.memory-lancedb-pro', 'oauth.json'),
    } : {}),
  };
}

export function defaultStorageBootstrapDirectory(): string {
  if (process.platform === 'win32') return join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'matchaclaw');
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'matchaclaw');
  return join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'matchaclaw');
}

export function defaultStorageDataRoot(): string {
  if (process.platform === 'win32') return join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'MatchaClaw');
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'MatchaClaw Data');
  return join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'matchaclaw');
}

export function hasExistingStorage(configuration: StorageConfiguration): boolean {
  const paths = storageLayout(configuration);
  const bootstrapFiles = new Set(['storage.json', 'storage-operation.lock', 'storage-cli', 'matchaclaw.instance.lock', 'SingletonLock', 'SingletonCookie', 'SingletonSocket']);
  if (process.platform === 'win32') bootstrapFiles.add('lockfile');
  return (existsSync(paths.desktop) && readdirSync(paths.desktop).some((entry) => !bootstrapFiles.has(entry)))
    || ['openclaw.json', 'state', 'agents', 'workspace'].some((entry) => existsSync(join(paths.openClaw, entry)))
    || ['matcha-agent.json', 'state', 'agents'].some((entry) => existsSync(join(paths.matchaAgent, entry)));
}

export function existingStorageConfiguration(desktop: string): StorageConfiguration {
  return {
    version: 1, kind: 'existing', desktop: resolve(desktop),
    openClaw: resolve((process.env.OPENCLAW_CONFIG_DIR?.trim() || join(homedir(), '.openclaw')).replace(/^~(?=$|[/\\])/, homedir())),
    matchaAgent: resolve(process.env.MATCHA_AGENT_HOME || join(homedir(), '.matcha-agent')),
  };
}

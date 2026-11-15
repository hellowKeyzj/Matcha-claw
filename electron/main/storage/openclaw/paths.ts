import { homedir } from 'node:os';
import { isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';
import { ordinaryFsPath } from '../../../utils/fs-path';
import type { StorageLayout, StorageRelocation } from '../layout';

export type NativeRecord = Record<string, unknown>;
export type RebasePath = (value: string) => string;

export function record(value: unknown): NativeRecord | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as NativeRecord : undefined;
}

export function fail(code: string): never {
  // Never include config, SQL bindings, session identities, or credential paths in errors.
  throw new Error(`storage.openclaw.${code}`);
}

export function within(root: string, path: string): boolean {
  const suffix = relative(root, path);
  return suffix === '' || suffix !== '..' && !suffix.startsWith(`..${sep}`) && !isAbsolute(suffix);
}

export function validateRelocation(relocation: StorageRelocation): void {
  const keys: readonly (keyof StorageLayout)[] = [
    'desktop', 'host', 'openClaw', 'matchaAgent', 'productState', 'runtimeLocal', 'tools', 'cache', 'logs', 'temp',
  ];
  if (relocation.version !== 1) fail('invalid_relocation');
  for (const layout of [relocation.source, relocation.target]) {
    for (const key of keys) {
      const path = layout[key];
      if (typeof path !== 'string' || !path.trim() || path.includes('\0') || !isAbsolute(path)) fail('invalid_relocation');
    }
  }
  for (const target of Object.values(relocation.target)) {
    for (const source of Object.values(relocation.source)) {
      if (within(source, target) || within(target, source)) fail('overlapping_roots');
    }
  }
}

/** Only fields whose native owner defines filesystem semantics call this mapper. */
export function pathRebaser(relocation: StorageRelocation): RebasePath {
  // productState aliases openClaw in existing layouts. OpenClaw-owned paths stay in OpenClaw.
  const keys: readonly (keyof StorageLayout)[] = [
    'openClaw', 'host', 'matchaAgent', 'runtimeLocal', 'tools', 'cache', 'logs', 'temp', 'desktop',
  ];
  const roots = keys.map((key) => ({ source: resolve(relocation.source[key]), target: resolve(relocation.target[key]) }))
    .sort((a, b) => b.source.length - a.source.length);
  return (value) => {
    if (value.includes('\0')) fail('invalid_path');
    const trimmed = value.trim();
    if (!trimmed) return value;
    // An unresolved selector could silently keep a process writing into the old root.
    if (trimmed.includes('${')) fail('path_template_requires_owner');
    const home = resolve(process.env.OPENCLAW_HOME?.trim() || process.env.HOME?.trim() || process.env.USERPROFILE?.trim() || homedir());
    const expanded = trimmed.replace(/^~(?=$|[/\\])/, () => home);
    if (!isAbsolute(expanded)) return value;
    const absolute = resolve(ordinaryFsPath(expanded));
    const root = roots.find((entry) => within(entry.source, absolute));
    return root ? join(root.target, relative(root.source, absolute)) : value;
  };
}

export function writableRoot(relocation: StorageRelocation, path: string): string {
  const roots = Object.values(relocation.target).filter((root) => within(root, path)).sort((a, b) => b.length - a.length);
  return roots[0] ?? fail('file_outside_copy');
}

/** Native workspace-state-identity normalizes NFC and Windows case before hashing. */
export function workspaceIdentityPath(path: string): string {
  const normalized = normalize(path).normalize('NFC');
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
}

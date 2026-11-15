import { dirname, isAbsolute, join, resolve } from 'node:path';
import { readOptional } from './files';
import { editFields, jsonEdit, parseDocument, renderEdit } from './json';
import { fail, record, within, type NativeRecord, type RebasePath } from './paths';

// 2026.9.3 zod-schema / agent-scope-config / paths / plugin-install-record-map.
// SSH/node/container paths, URLs, shell arguments and plugin-owned opaque settings are NOT host paths.
const CONFIG_PATHS = [
  'agents.defaults.workspace', 'agents.defaults.cwd', 'agents.defaults.sandbox.workspaceRoot',
  'agents.entries.*.workspace', 'agents.entries.*.cwd', 'agents.entries.*.agentDir',
  'agents.entries.*.runtime.acp.cwd', 'agents.entries.*.sandbox.workspaceRoot',
  'agents.list.*.workspace', 'agents.list.*.cwd', 'agents.list.*.agentDir',
  'agents.list.*.runtime.acp.cwd', 'agents.list.*.sandbox.workspaceRoot',
  'agents.defaults.memorySearch.extraPaths.*', 'agents.defaults.memorySearch.extraPaths.*.path',
  'agents.entries.*.memorySearch.extraPaths.*', 'agents.entries.*.memorySearch.extraPaths.*.path',
  'agents.list.*.memorySearch.extraPaths.*', 'agents.list.*.memorySearch.extraPaths.*.path',
  'agents.defaults.memorySearch.local.modelPath', 'agents.entries.*.memorySearch.local.modelPath',
  'agents.list.*.memorySearch.local.modelPath', 'session.store', 'worktreeRoot', 'logging.file',
  'plugins.load.paths.*', 'plugins.installs.*.installPath', 'plugins.installs.*.sourcePath',
  'skills.load.extraDirs.*', 'skills.load.allowSymlinkTargets.*', 'hooks.transformsDir', 'hooks.internal.load.extraDirs.*',
  'gateway.tls.certPath', 'gateway.tls.keyPath', 'gateway.tls.caPath', 'proxy.tls.caFile',
  'secrets.providers.*.path', 'secrets.providers.*.command', 'secrets.providers.*.trustedDirs.*',
  'browser.executablePath', 'browser.profiles.*.executablePath', 'browser.profiles.*.userDataDir',
  // Proven local plugin field; arbitrary third-party config is never traversed for path replacement.
  'plugins.entries.memory-lancedb-pro.config.llm.oauthPath', 'plugins.entries.memory-lancedb-pro.config.dbPath',
];
const SELECTORS = [
  'OPENCLAW_STATE_DIR', 'OPENCLAW_CONFIG_DIR', 'OPENCLAW_CONFIG_PATH', 'OPENCLAW_AGENT_DIR',
  'OPENCLAW_WORKSPACE_DIR', 'OPENCLAW_OAUTH_DIR', 'PI_CODING_AGENT_DIR',
];

export interface ConfigCopy {
  readonly config: NativeRecord;
  readonly changes: ReadonlyMap<string, string>;
}

/** Resolve include ownership, not runtime defaults/env/secrets or plugin code. */
export async function readConfigCopy(root: string, rebase: RebasePath): Promise<ConfigCopy> {
  const changes = new Map<string, string>();
  const processed = new Map<string, string>();
  const load = async (path: string, prefix: string[], ancestors: Set<string>): Promise<unknown> => {
    if (ancestors.has(path) || ancestors.size > 10) fail('config_include_cycle_or_depth');
    const raw = await readOptional(root, path);
    if (raw === undefined) fail('config_include_missing');
    const edit = jsonEdit(parseDocument(raw, true));
    editFields(edit, CONFIG_PATHS, rebase, prefix);
    for (const selector of SELECTORS) editFields(edit, [`env.${selector}`, `env.vars.${selector}`], rebase, prefix);
    const visit = async (value: unknown, local: string[], logical: string[]): Promise<unknown> => {
      if (Array.isArray(value)) return Promise.all(value.map((entry, index) => visit(entry, [...local, String(index)], [...logical, String(index)])));
      const object = record(value);
      if (!object) return value;
      let included: unknown = {};
      if (Object.hasOwn(object, '$include')) {
        const paths = Array.isArray(object.$include) ? object.$include : [object.$include];
        for (let index = 0; index < paths.length; index++) {
          const authored = paths[index];
          if (typeof authored !== 'string' || !authored || authored.includes('\0')) fail('invalid_config_include');
          const next = isAbsolute(authored) ? rebase(authored) : authored;
          edit.field([...local, '$include', ...(Array.isArray(object.$include) ? [String(index)] : [])], () => next);
          const includePath = resolve(dirname(path), next);
          if (!within(root, includePath)) fail('external_config_include_requires_owner');
          const part = await load(includePath, logical, new Set([...ancestors, path]));
          included = merge(included, part);
        }
      }
      const own = Object.create(null) as NativeRecord;
      for (const [key, child] of Object.entries(object)) if (key !== '$include') own[key] = await visit(child, [...local, key], [...logical, key]);
      if (!Object.hasOwn(object, '$include')) return own;
      return Object.keys(own).length ? merge(included, own) : included;
    };
    const result = await visit(edit.value, [], prefix);
    const next = renderEdit(raw, edit);
    const previous = processed.get(path);
    if (previous !== undefined && previous !== next) fail('ambiguous_config_include_owner');
    processed.set(path, next);
    if (next !== raw) changes.set(path, next);
    return result;
  };
  let primary = join(root, 'openclaw.json');
  if (await readOptional(root, primary) === undefined) {
    primary = join(root, 'clawdbot.json');
    if (await readOptional(root, primary) === undefined) return { config: {}, changes };
  }
  const config = record(await load(primary, [], new Set()));
  if (!config) fail('invalid_config');
  // Both are active recovery inputs in io.factory, not arbitrary backup globbing.
  for (const suffix of ['.bak', '.last-good']) {
    if (await readOptional(root, `${primary}${suffix}`) !== undefined) await load(`${primary}${suffix}`, [], new Set());
  }
  return { config, changes };
}

// The native include processor concatenates arrays and deep-merges objects.
function merge(left: unknown, right: unknown): unknown {
  if (Array.isArray(left) && Array.isArray(right)) return [...left, ...right];
  if (!record(left) || !record(right)) return right;
  const result = Object.assign(Object.create(null), left) as NativeRecord;
  for (const [key, value] of Object.entries(right as NativeRecord)) result[key] = Object.hasOwn(result, key) ? merge(result[key], value) : value;
  return result;
}

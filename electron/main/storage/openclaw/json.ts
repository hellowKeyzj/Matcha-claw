import { createRequire } from 'node:module';
import { fail, record, type NativeRecord, type RebasePath } from './paths';

type JsonPath = readonly string[];
const requireBun = createRequire(__filename);
const json5 = () => (requireBun('bun') as { JSON5: { parse(text: string): unknown } }).JSON5;

export function parseDocument(raw: string, allowJson5 = false): unknown {
  try { return allowJson5 ? json5().parse(raw) : JSON.parse(raw) as unknown; } catch { fail('invalid_json'); }
}

export interface JsonEdit {
  readonly value: unknown;
  readonly changes: Map<string, string>;
  field(path: JsonPath, rebase: RebasePath): void;
}

export function jsonEdit(initial: unknown): JsonEdit {
  let value = initial;
  const changes = new Map<string, string>();
  return {
    get value() { return value; }, changes,
    field(path, rebase) {
      if (!path.length) {
        if (typeof value !== 'string') fail('invalid_path_field');
        const next = rebase(value);
        if (next !== value) { value = next; changes.set('[]', next); }
        return;
      }
      let parent: unknown = value;
      for (const key of path.slice(0, -1)) parent = record(parent)?.[key] ?? (Array.isArray(parent) ? parent[Number(key)] : undefined);
      if (!parent || typeof parent !== 'object') return;
      const key = path[path.length - 1];
      const object = parent as NativeRecord;
      if (object[key] === undefined || object[key] === null) return;
      if (typeof object[key] !== 'string') fail('invalid_path_field');
      const next = rebase(object[key]);
      if (next !== object[key]) { object[key] = next; changes.set(JSON.stringify(path), next); }
    },
  };
}

/** Wildcards are a single native schema map/array segment, never a recursive search. */
export function editFields(edit: JsonEdit, patterns: readonly string[], rebase: RebasePath, prefix: JsonPath = []): void {
  for (const pattern of patterns) {
    const segments = pattern.split('.');
    if (!prefix.every((key, index) => segments[index] === key || segments[index] === '*')) continue;
    const walk = (value: unknown, index: number, path: string[]) => {
      if (index === segments.length) {
        if (pattern.endsWith('.extraPaths.*') && record(value)) return; // Native string | {path, pattern} union.
        edit.field(path, rebase);
        return;
      }
      if (!value || typeof value !== 'object') return;
      const segment = segments[index];
      if (segment === '*') {
        for (const key of Object.keys(value)) walk((value as NativeRecord)[key], index + 1, [...path, key]);
      } else walk((value as NativeRecord)[segment], index + 1, [...path, segment]);
    };
    walk(edit.value, prefix.length, []);
  }
}

/** Replace only selected string tokens. Unknown numbers, duplicate-sensitive JSON,
 * whitespace, comments and every unselected payload byte are left untouched. */
export function renderEdit(raw: string, edit: JsonEdit): string {
  if (!edit.changes.size) return raw;
  let position = 0;
  const replacements: { start: number; end: number; value: string }[] = [];
  const skip = () => {
    while (position < raw.length) {
      if (/\s/u.test(raw[position])) { position++; continue; }
      if (raw.slice(position, position + 2) === '//') {
        while (position < raw.length && !/[\r\n]/u.test(raw[position])) position++;
      } else if (raw.slice(position, position + 2) === '/*') {
        const end = raw.indexOf('*/', position + 2);
        if (end < 0) fail('invalid_json');
        position = end + 2;
      } else break;
    }
  };
  const stringEnd = () => {
    const quote = raw[position++];
    while (position < raw.length) {
      const char = raw[position++];
      if (char === '\\') position++;
      else if (char === quote) return;
    }
    fail('invalid_json');
  };
  const visit = (path: string[]) => {
    skip();
    const start = position;
    const char = raw[position];
    if (char === '"' || char === "'") {
      stringEnd();
      const next = edit.changes.get(JSON.stringify(path));
      if (next !== undefined) replacements.push({ start, end: position, value: JSON.stringify(next) });
      return;
    }
    if (char === '{' || char === '[') {
      const object = char === '{';
      const close = object ? '}' : ']';
      const keys = new Set<string>();
      let index = 0;
      position++;
      skip();
      while (raw[position] !== close) {
        let key: string;
        if (object) {
          const keyStart = position;
          if (raw[position] === '"' || raw[position] === "'") stringEnd();
          else while (position < raw.length && !/[\s:]/u.test(raw[position]) && raw.slice(position, position + 2) !== '/*') position++;
          const keyValue = parseDocument(`{${raw.slice(keyStart, position)}:0}`, true);
          key = Object.keys(record(keyValue) ?? {})[0];
          if (key === undefined || keys.has(key)) fail('ambiguous_json_keys');
          keys.add(key);
          skip();
          if (raw[position++] !== ':') fail('invalid_json');
        } else key = String(index++);
        visit([...path, key]);
        skip();
        if (raw[position] === close) break;
        if (raw[position++] !== ',') fail('invalid_json');
        skip();
      }
      position++;
    } else {
      while (position < raw.length && !/[\s,}\]]/u.test(raw[position]) && !['//', '/*'].includes(raw.slice(position, position + 2))) position++;
      if (position === start) fail('invalid_json');
    }
  };
  visit([]);
  skip();
  if (position !== raw.length || replacements.length !== edit.changes.size) fail('unsupported_json_edit');
  let result = raw;
  for (const replacement of replacements.reverse()) result = result.slice(0, replacement.start) + replacement.value + result.slice(replacement.end);
  return result;
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { teamPromptsApi } from '@/lib/team-prompts-api';
import type { TeamPromptCatalog } from '@/types/team-prompts';

type InvalidField = { key: string; slots: string[] };
type Failure = { cause: unknown; recovery: 'conflict' | 'unknown' | null };
type Editor = {
  catalog: TeamPromptCatalog;
  rules: ReadonlyMap<string, { order: number; slots: ReadonlyMap<string, number> }>;
  draft: Record<string, string>;
  edited: ReadonlySet<string>;
  invalidByOrder: ReadonlyMap<number, InvalidField>;
};

const EMPTY_DRAFT: Record<string, string> = {};

function countSlots(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const slot of text.match(/\{\{[^{}]+\}\}/g) ?? []) {
    counts.set(slot, (counts.get(slot) ?? 0) + 1);
  }
  return counts;
}

function validateField(key: string, value: string, expected: ReadonlyMap<string, number>): InvalidField | null {
  if (!value.trim()) return { key, slots: [] };
  const actual = countSlots(value);
  const slots = [...new Set([...expected.keys(), ...actual.keys()])]
    .filter((slot) => actual.get(slot) !== expected.get(slot));
  return slots.length ? { key, slots } : null;
}

function firstInvalid(fields: Editor['invalidByOrder']): InvalidField | null {
  let first: InvalidField | null = null;
  let firstOrder = Infinity;
  for (const [order, field] of fields) {
    if (order >= firstOrder) continue;
    firstOrder = order;
    first = field;
  }
  return first;
}

function applyDraft(current: Editor, draft: Record<string, string>, keys: Iterable<string> = current.rules.keys()): Editor {
  const edited = new Set(current.edited);
  const invalidByOrder = new Map(current.invalidByOrder);
  for (const key of keys) {
    const rule = current.rules.get(key);
    const value = draft[key];
    if (!rule || value === current.draft[key]) continue;
    if (value === current.catalog.values[key]) edited.delete(key);
    else edited.add(key);

    const invalid = validateField(key, value ?? '', rule.slots);
    if (invalid) invalidByOrder.set(rule.order, invalid);
    else invalidByOrder.delete(rule.order);
  }
  return { ...current, draft, edited, invalidByOrder };
}

function createEditor(catalog: TeamPromptCatalog, draft: Record<string, string>): Editor {
  const rules = new Map(Object.entries(catalog.defaults).map(([key, text], order) => [key, { order, slots: countSlots(text) }]));
  return applyDraft({ catalog, rules, draft: EMPTY_DRAFT, edited: new Set(), invalidByOrder: new Map() }, draft);
}

export function useTeamPrompts(active: boolean) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [operation, setOperation] = useState<'load' | 'save' | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const initialized = useRef(false);
  const pending = useRef(false);
  const catalog = editor?.catalog ?? null;
  const draft = editor?.draft ?? EMPTY_DRAFT;
  const dirty = (editor?.edited.size ?? 0) > 0;
  const invalid = editor ? firstInvalid(editor.invalidByOrder) : null;
  const recovery = failure?.recovery ?? null;

  const load = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    setOperation('load');
    try {
      const next = await teamPromptsApi.read();
      setEditor((current) => {
        if (!current) return createEditor(next, next.values);
        // An explicit conflict reload keeps local edits, not stale untouched fields.
        const draft = { ...next.values };
        for (const key of current.edited) draft[key] = current.draft[key];
        return createEditor(next, draft);
      });
      setFailure(null);
    } catch (cause) {
      setFailure((current) => ({ cause, recovery: current?.recovery ?? null }));
    } finally {
      pending.current = false;
      setOperation(null);
    }
  }, []);

  useEffect(() => {
    if (!active || initialized.current) return;
    initialized.current = true;
    void load();
  }, [active, load]);

  const update = (values: Record<string, string>) => {
    if (pending.current) return;
    setEditor((current) => current && applyDraft(current, { ...current.draft, ...values }, Object.keys(values)));
    if (!recovery) setFailure(null);
  };

  const discard = () => {
    if (!catalog || pending.current) return;
    setEditor((current) => current && applyDraft(current, current.catalog.values, current.edited));
    if (!recovery) setFailure(null);
  };

  const save = async () => {
    if (!catalog || pending.current || !dirty || invalid || recovery) return;
    pending.current = true;
    setOperation('save');
    setFailure(null);
    try {
      const saved = await teamPromptsApi.save(catalog.revision, draft);
      setEditor((current) => current && applyDraft({
        ...current,
        catalog: { ...current.catalog, ...saved },
        edited: new Set(),
      }, saved.values));
    } catch (cause) {
      const code = cause !== null && typeof cause === 'object' && 'code' in cause ? cause.code : null;
      setFailure({ cause, recovery: code === 'TEAM_PROMPTS_CONFLICT' ? 'conflict' : code === 'TEAM_PROMPTS_OUTCOME_UNKNOWN' ? 'unknown' : null });
    } finally {
      pending.current = false;
      setOperation(null);
    }
  };

  return { catalog, draft, dirty, invalid, operation, failure, recovery, load, update, discard, save };
}

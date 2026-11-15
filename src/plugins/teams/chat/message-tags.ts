import i18n from '@/i18n';
import type { MessageTagContext, MessageTagPresentation, MessageTagRenderer } from '@/plugins/message-rendering/extensions';
import { TeamMessageTag } from './TeamMessageTags';

type Declaration = { summary: string; decision: string; files: string[] };
type UpstreamEntry =
  | { kind: 'node_result'; summary: string; files: string[]; sourceNodeId?: string; decision?: string }
  | { kind: 'human_decision'; sourceNodeId: string; approvalId: string; decision: 'approve' | 'deny' | 'abort'; note: string | null };
export type TeamTagData =
  | { kind: 'declaration'; value: Declaration }
  | { kind: 'pending' }
  | { kind: 'invalid' }
  | { kind: 'repair' }
  | { kind: 'upstream'; entries: UpstreamEntry[] | null };

const encoder = new TextEncoder();

function matchesTeam(context: MessageTagContext, role: MessageTagContext['role']): boolean {
  return context.role === role && (context.ownership?.kind === 'team' || context.source?.kind === 'team-run');
}

function readFiles(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((path) => typeof path === 'string' && path.trim()
    && encoder.encode(path).byteLength <= 4096 && !/^[\\/]|[\p{Cc}\uD800-\uDFFF:*?]/u.test(path)
    && path.split(/[\\/]/u).every((part) => part && part !== '.' && part !== '..'))) return null;
  return [...new Set(value.map((path: string) => path.replace(/\\/g, '/')))];
}

function readDeclaration(body: string): Declaration | null {
  let parsed: unknown;
  try { parsed = JSON.parse(body); } catch { return null; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const value = parsed as Record<string, unknown>;
  const keys = Object.keys(value);
  if (keys.some((key) => !['summary', 'decision', 'files'].includes(key))) return null;
  // JSON.parse overwrites duplicate fields; the native declaration schema rejects them.
  const tokens = body.match(/"(?:\\[\s\S]|[^"\\])*"|:/g) ?? [];
  if (tokens.filter((_, index) => tokens[index + 1] === ':').length !== keys.length) return null;
  if (typeof value.summary !== 'string' || !value.summary.trim()
    || /[\p{Cc}\uD800-\uDFFF]/u.test(value.summary.replace(/[\r\n\t]/g, ''))
    || typeof value.decision !== 'string' || !/^[!-~]+$/u.test(value.decision) || /[\\/]/u.test(value.decision)) return null;
  const files = value.files === undefined ? [] : readFiles(value.files);
  return files ? { summary: value.summary, decision: value.decision, files } : null;
}

function readUpstream(body: string): UpstreamEntry[] | null {
  if (body.trimStart().startsWith('[')) {
    let parsed: unknown;
    try { parsed = JSON.parse(body); } catch { return null; }
    if (!Array.isArray(parsed)) return null;
    const entries: UpstreamEntry[] = [];
    for (const input of parsed) {
      if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
      const value = input as Record<string, unknown>;
      if (typeof value.sourceNodeId !== 'string' || !value.sourceNodeId
        || typeof value.sourceNodeExecutionId !== 'string' || !value.sourceNodeExecutionId) return null;
      if (value.kind === 'node_result') {
        const files = readFiles(value.files);
        if (typeof value.summary !== 'string' || typeof value.decision !== 'string' || !files) return null;
        entries.push({ kind: 'node_result', sourceNodeId: value.sourceNodeId, summary: value.summary, decision: value.decision, files });
      } else if (value.kind === 'human_decision') {
        if (typeof value.approvalId !== 'string' || !value.approvalId
          || value.decision !== 'approve' && value.decision !== 'deny' && value.decision !== 'abort'
          || value.note !== null && typeof value.note !== 'string') return null;
        entries.push({ kind: 'human_decision', sourceNodeId: value.sourceNodeId, approvalId: value.approvalId,
          decision: value.decision, note: value.note });
      } else return null;
    }
    return entries;
  }
  const entries: UpstreamEntry[] = [];
  for (const section of body.trim().split(/\r?\n(?=- summary: )/u)) {
    const match = /^- summary: ([\s\S]*)\r?\n {2}files: ([^\r\n]*)$/u.exec(section);
    if (!match || !match[1].trim()) return null;
    let value: unknown;
    try { value = JSON.parse(match[2]); } catch { return null; }
    const files = readFiles(value);
    if (!files) return null;
    entries.push({ kind: 'node_result', summary: match[1], files });
  }
  return entries;
}

function presentation(data: TeamTagData): MessageTagPresentation {
  switch (data.kind) {
    case 'declaration': {
      const decision = data.value.decision;
      return { text: [data.value.summary, i18n.t(`teams:messageTags.${decision === 'completed' ? 'completed' : decision === 'rework' ? 'rework' : decision === 'needs_human' ? 'needsHuman' : 'unknown'}`, { decision }), ...data.value.files].join('\n'), data };
    }
    case 'upstream': return { text: data.entries?.map((entry) => entry.kind === 'human_decision'
      ? [entry.sourceNodeId, i18n.t(`teams:messageTags.humanDecisions.${entry.decision}`), entry.note].filter(Boolean).join('\n')
      : [entry.sourceNodeId, entry.summary, entry.decision, ...entry.files].filter(Boolean).join('\n')).join('\n\n') ?? '', data };
    default: return { text: i18n.t(`teams:messageTags.${data.kind}`), data };
  }
}

export const teamMessageTagRenderers: readonly MessageTagRenderer[] = [
  ...['team_run_context', 'teamrun_execution_rules', 'teamrun_completion_protocol', 'team_design_context', 'team_design_protocol'].map((tag): MessageTagRenderer => ({
    tag,
    matches: (context) => matchesTeam(context, 'user'),
    present: () => ({ text: '' }),
  })),
  {
    tag: 'node_task',
    matches: (context) => matchesTeam(context, 'user'),
    present: (body) => ({ text: body }),
  },
  {
    tag: 'teamrun_upstream_context',
    matches: (context) => matchesTeam(context, 'user'),
    present: (body) => {
      const result = presentation({ kind: 'upstream', entries: readUpstream(body) });
      return { ...result, text: result.text || body };
    },
    component: TeamMessageTag,
  },
  {
    tag: 'teamrun_message_repair',
    matches: (context) => matchesTeam(context, 'user'),
    present: () => presentation({ kind: 'repair' }),
    component: TeamMessageTag,
  },
  {
    tag: 'team_message',
    matches: (context) => matchesTeam(context, 'assistant'),
    present: (body, complete, state) => {
      const value = complete && !state.repeated && !state.trailingText ? readDeclaration(body) : null;
      return presentation(value ? { kind: 'declaration', value } : { kind: state.streaming ? 'pending' : 'invalid' });
    },
    component: TeamMessageTag,
  },
];

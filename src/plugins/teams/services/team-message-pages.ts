import type { TeamNodeOutput, TeamRunMessagePage } from '@/types/team-workspace';

type Cursor = NonNullable<TeamRunMessagePage['nextCursor']>;
type MessagePage = Pick<TeamNodeOutput, 'messages' | 'messagePage'>;

export function mergeTeamMessagePage<T extends MessagePage>(previous: T | null, page: T, cursor?: Cursor): T {
  const first = page.messages[0];
  const next = page.messagePage.nextCursor;
  // The preceding page already checked the byte offset of its partial tail.
  const expected = previous?.messagePage.nextCursor;
  if (cursor && (expected?.revision !== cursor.revision || page.messagePage.revision !== cursor.revision
    || expected.messageId !== cursor.messageId || expected.bodyOffset !== cursor.bodyOffset
    || !first || first.messageId !== cursor.messageId || first.bodyOffset !== cursor.bodyOffset
    || next && next.messageId === cursor.messageId && next.bodyOffset === cursor.bodyOffset)) {
    throw new Error('Team message page did not advance');
  }
  const messages = cursor ? [...previous!.messages] : [];
  const byMessageId = new Map(messages.map((message, index) => [message.messageId, index]));
  for (const fragment of page.messages) {
    const index = byMessageId.get(fragment.messageId);
    if (index === undefined) {
      if (fragment.bodyOffset !== 0) throw new Error('Team run message page is missing a prefix');
      byMessageId.set(fragment.messageId, messages.length);
      messages.push(fragment);
      continue;
    }
    const current = messages[index];
    if (fragment !== first || !cursor || fragment.bodyOffset === 0 || current.runId !== fragment.runId
      || current.nodeId !== fragment.nodeId || current.nodeExecutionId !== fragment.nodeExecutionId || current.attemptId !== fragment.attemptId
      || current.bodyBytes !== fragment.bodyBytes || current.bodyOffset !== 0 || current.bodyComplete) {
      throw new Error('Team run message fragments do not match');
    }
    messages[index] = { ...current, body: current.body + fragment.body, bodyComplete: fragment.bodyComplete };
  }
  return { ...page, messages };
}

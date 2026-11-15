import type { AttachedFileMeta } from '@/plugins/message-rendering/attachments';
import type { ChatAssistantTurnItem } from '@/plugins/message-rendering/chat-render-item-model';
import { createAttachedMediaMatcher } from '@/plugins/message-rendering/md-link';
import type { ToolSlot } from '@/plugins/message-rendering/tool-groups';
import type { SessionAssistantTurnSegment } from '@/types/session/tool-card';
import { isCoveredToolOnlyItem } from './tool-group-plan';
import { presentMessageTagChunks, type MessageTagView } from '@/plugins/message-rendering/message-tags';
import type { MessageTagEnvironment } from '@/plugins/message-rendering/message-tag-environment';

type MarkdownFenceState = { marker: '`' | '~'; length: number } | null;

function readFenceMarker(line: string): { marker: '`' | '~'; length: number; closingOnly: boolean } | null {
  const match = /^(?: {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
  if (!match) return null;
  const fence = match[1] ?? '';
  const rest = match[2] ?? '';
  return { marker: fence[0] === '~' ? '~' : '`', length: fence.length, closingOnly: rest.trim().length === 0 };
}

function advanceMarkdownFenceState(text: string, initialState: MarkdownFenceState): MarkdownFenceState {
  let state = initialState;
  for (const rawLine of text.split(/\n/)) {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    const fence = readFenceMarker(line);
    if (!fence) continue;
    if (state) {
      if (fence.marker === state.marker && fence.length >= state.length && fence.closingOnly) state = null;
    } else {
      state = { marker: fence.marker, length: fence.length };
    }
  }
  return state;
}

function removeLeadingFenceClose(text: string, state: MarkdownFenceState): string {
  if (!state) return text;
  const match = /^(?: {0,3})(`{3,}|~{3,})[ \t]*(?:\r?\n|$)/.exec(text);
  if (!match) return text;
  const fence = match[1] ?? '';
  const marker = fence[0] === '~' ? '~' : '`';
  return marker === state.marker && fence.length >= state.length ? text.slice(match[0].length) : text;
}

export function buildAssistantTurnView(
  item: ChatAssistantTurnItem,
  showThinking: boolean,
  formatText: (text: string) => string,
  toolSlots?: ReadonlyMap<string, ToolSlot>,
  tagEnvironment?: MessageTagEnvironment,
) {
  const seen = new Set<string>();
  const attachedFiles: AttachedFileMeta[] = [];
  const mediaSegments = item.segments.map((segment) => {
    if (segment.kind !== 'media') return segment;
    const files = segment.attachedFiles.filter((file) => {
      const refs = [file.resourceId, file.filePath, file.gatewayUrl, file.mediaReference].filter((ref): ref is string => !!ref);
      const duplicate = refs.some((ref) => seen.has(ref));
      for (const ref of refs) seen.add(ref);
      if (!duplicate) attachedFiles.push(file);
      return !duplicate;
    });
    return { ...segment, attachedFiles: files };
  });
  const attached = createAttachedMediaMatcher(attachedFiles);
  const segments: SessionAssistantTurnSegment[] = [];
  const messageRenderTextByKey = new Map<string, string>();
  const fenceBefore = new Map<string, MarkdownFenceState>();
  let fenceState: MarkdownFenceState = null;
  const chunks = mediaSegments.flatMap((segment) => {
    if (segment.kind !== 'message') return [];
    fenceBefore.set(segment.key, fenceState);
    fenceState = advanceMarkdownFenceState(segment.text, fenceState);
    return [{ key: segment.key, text: segment.text, complete: !segment.largeText || segment.largeText.loadedBytes === segment.largeText.totalBytes }];
  });
  const context = { ...tagEnvironment?.context, role: 'assistant' as const };
  const renderers = tagEnvironment?.renderers ?? [];
  const formatView = (view: MessageTagView, key: string): MessageTagView => {
    const parts = view.parts.map((part) => part.kind === 'text'
      ? { ...part, text: formatText(removeLeadingFenceClose(part.text, fenceBefore.get(key) ?? null)) } : part);
    const text = parts.map((part) => part.kind === 'text' ? part.text : part.block.presentation.text).join('');
    return { ...view, parts, text, visible: !!text.trim() || parts.some((part) => part.kind === 'tag' && !!part.block.renderer.component) };
  };
  const tagViews = new Map([...presentMessageTagChunks(chunks, renderers, context, item.status === 'streaming' || item.status === 'waiting_tool')]
    .map(([key, view]) => [key, formatView(view, key)]));
  const projectMessageText = (key: string, raw: string, complete: boolean): MessageTagView => {
    const next = chunks.map((chunk) => chunk.key === key ? { key, text: raw, complete } : chunk);
    return formatView(presentMessageTagChunks(next, renderers, context, item.status === 'streaming' || item.status === 'waiting_tool').get(key)!, key);
  };
  for (const segment of mediaSegments) {
    switch (segment.kind) {
      case 'message': {
        const view = tagViews.get(segment.key)!;
        messageRenderTextByKey.set(segment.key, view.text);
        if (segment.largeText || view.visible) segments.push(segment);
        break;
      }
      case 'thinking':
        if (showThinking && segment.text.trim()) segments.push(segment);
        break;
      case 'tool':
        if (segment.tool.result.kind === 'canvas' && segment.tool.result.surface === 'assistant-bubble'
          || toolSlots?.get(segment.key)?.kind === 'head') segments.push(segment);
        break;
      case 'media': {
        const images = segment.images.filter((image) => {
          const source = image.url || (image.data ? `data:${image.mimeType};base64,${image.data}` : '');
          if (!source || attached(source) || seen.has(source)) return false;
          seen.add(source);
          return true;
        });
        if (images.length || segment.attachedFiles.length || segment.contentNotices?.length) segments.push({ ...segment, images });
        break;
      }
    }
  }
  const active = item.status === 'streaming' || item.status === 'waiting_tool';
  const pendingMode = !segments.length && !isCoveredToolOnlyItem(item, toolSlots) && active
    ? (item.pendingState ?? (item.status === 'waiting_tool' ? 'activity' : 'typing')) : null;
  return { segments, attachedFiles, messageRenderTextByKey, tagViews, projectMessageText, pendingMode,
    plainText: chunks.length ? chunks.map((chunk) => tagViews.get(chunk.key)!.text).join('') : formatText(item.text.trim()),
    visible: segments.length > 0 || !!pendingMode };
}

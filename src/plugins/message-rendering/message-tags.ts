import type { MessageTagContext, MessageTagRenderer, PresentedMessageTag } from './extensions';

export type MessageTagViewPart =
  | { kind: 'text'; text: string; start: number; end: number }
  | { kind: 'tag'; block: PresentedMessageTag; start: number; end: number };

export interface MessageTagView {
  parts: MessageTagViewPart[];
  text: string;
  changed: boolean;
  visible: boolean;
}

type RawTag = {
  tag: string;
  start: number;
  end: number;
  bodyStart: number;
  bodyEnd: number;
  complete: boolean;
};

type TextChunk = { key: string; text: string; complete: boolean };
type BacktickRun = { start: number; end: number; escaped: boolean; close?: number };

function literalEnds(text: string): ReadonlyMap<number, number> {
  const literals = new Map<number, number>();
  const backticks: BacktickRun[] = [];
  let fence: { start: number; marker: string; length: number } | undefined;
  const finishParagraph = () => {
    const next = new Map<number, BacktickRun>();
    for (let index = backticks.length - 1; index >= 0; index--) {
      const run = backticks[index];
      const length = run.end - run.start;
      const openingLength = length - Number(run.escaped);
      run.close = openingLength ? next.get(openingLength)?.end : undefined;
      next.set(length, run);
    }
    let end = 0;
    for (const run of backticks) {
      const start = run.start + Number(run.escaped);
      if (start >= end && run.close !== undefined) {
        literals.set(start, run.close);
        end = run.close;
      }
    }
    backticks.length = 0;
  };

  for (let start = 0; start < text.length;) {
    let end = start;
    while (end < text.length && text[end] !== '\r' && text[end] !== '\n') end++;
    const next = end + (text[end] === '\r' && text[end + 1] === '\n' ? 2 : end < text.length ? 1 : 0);
    const line = text.slice(start, end);
    const delimiter = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (delimiter && delimiter[1][0] === fence.marker && delimiter[1].length >= fence.length && !delimiter[2].trim()) {
        literals.set(fence.start, next);
        fence = undefined;
      }
    } else if (delimiter && (delimiter[1][0] !== '`' || !delimiter[2].includes('`'))) {
      finishParagraph();
      fence = { start, marker: delimiter[1][0], length: delimiter[1].length };
    } else if (!line.trim()) {
      finishParagraph();
    } else {
      let backslashes = 0;
      for (let cursor = start; cursor < end;) {
        if (text[cursor] === '`') {
          const opening = cursor++;
          while (cursor < end && text[cursor] === '`') cursor++;
          backticks.push({ start: opening, end: cursor, escaped: backslashes % 2 === 1 });
          backslashes = 0;
        } else {
          backslashes = text[cursor] === '\\' ? backslashes + 1 : 0;
          cursor++;
        }
      }
    }
    start = next;
  }
  if (fence) literals.set(fence.start, text.length);
  finishParagraph();
  return literals;
}

function scanTags(text: string, renderers: ReadonlyMap<string, MessageTagRenderer>, complete: boolean) {
  const literals = literalEnds(text);
  const marker = /<(\/?)([A-Za-z_][\w:.-]*)>/y;
  const openings = [...renderers.keys()].map((tag) => `<${tag}>`);
  const spans: RawTag[] = [];
  let active: { tag: string; start: number; bodyStart: number } | undefined;
  let pending = text.length;
  let bodyEnd = text.length;
  let canOpen = true;
  let indentation = 0;

  for (let cursor = 0; cursor < text.length;) {
    const literalEnd = literals.get(cursor);
    if (literalEnd !== undefined) {
      cursor = literalEnd;
      canOpen = text[cursor - 1] === '\r' || text[cursor - 1] === '\n';
      indentation = 0;
      continue;
    }
    const char = text[cursor];
    if (char === '\r' || char === '\n') {
      canOpen = true;
      indentation = 0;
      cursor++;
      continue;
    }
    if (canOpen && (char === ' ' || char === '\t')) {
      indentation += char === '\t' ? 4 : 1;
      cursor++;
      continue;
    }
    if (char === '<') {
      marker.lastIndex = cursor;
      const match = marker.exec(text);
      if (active && match?.[1] === '/' && match[2] === active.tag) {
        spans.push({ ...active, bodyEnd: cursor, end: marker.lastIndex, complete: true });
        active = undefined;
        cursor = marker.lastIndex;
        canOpen = true;
        indentation = 0;
        continue;
      }
      if (!active && canOpen && indentation < 4 && match?.[1] === '' && renderers.has(match[2])) {
        active = { tag: match[2], start: cursor, bodyStart: marker.lastIndex };
        cursor = marker.lastIndex;
        canOpen = false;
        continue;
      }
      if (!complete && !match) {
        const tail = text.slice(cursor);
        if (active && `</${active.tag}>`.startsWith(tail)) {
          bodyEnd = cursor;
          break;
        }
        if (!active && canOpen && indentation < 4 && openings.some((opening) => opening.startsWith(tail))) {
          pending = cursor;
          break;
        }
      }
      if (match) {
        cursor = marker.lastIndex;
        canOpen = false;
        continue;
      }
      // Unknown HTML stays literal, including tag-like text inside attributes.
      if (/[A-Za-z/!?]/.test(text[cursor + 1] ?? '')) {
        let quote: string | undefined;
        cursor++;
        while (cursor < text.length) {
          const value = text[cursor++];
          if (quote) {
            if (value === quote) quote = undefined;
          } else if (value === '"' || value === "'") {
            quote = value;
          } else if (value === '>') {
            break;
          }
        }
        canOpen = false;
        indentation = 0;
        continue;
      }
    }
    canOpen = false;
    cursor += char === '\\' && cursor + 1 < text.length && text[cursor + 1] !== '\r' && text[cursor + 1] !== '\n' ? 2 : 1;
  }
  if (active) spans.push({ ...active, bodyEnd, end: text.length, complete: false });
  return { spans, pending };
}

function selectRenderers(renderers: readonly MessageTagRenderer[], context: MessageTagContext): ReadonlyMap<string, MessageTagRenderer> {
  const selected = new Map<string, MessageTagRenderer>();
  for (const renderer of renderers) {
    if (!selected.has(renderer.tag) && /^[A-Za-z_][\w:.-]*$/.test(renderer.tag) && renderer.matches(context)) {
      selected.set(renderer.tag, renderer);
    }
  }
  return selected;
}

function makeView(source: string, parts: MessageTagViewPart[]): MessageTagView {
  const text = parts.map((part) => part.kind === 'text' ? part.text : part.block.presentation.text).join('');
  return {
    parts,
    text,
    changed: text !== source || parts.some((part) => part.kind === 'tag'),
    visible: !!text.trim() || parts.some((part) => part.kind === 'tag' && !!part.block.renderer.component),
  };
}

function projectTags(
  text: string,
  renderers: ReadonlyMap<string, MessageTagRenderer>,
  complete: boolean,
  streaming: boolean,
): MessageTagView {
  if (!renderers.size || !text.includes('<')) {
    return makeView(text, text ? [{ kind: 'text', text, start: 0, end: text.length }] : []);
  }
  const { spans, pending } = scanTags(text, renderers, complete);
  const counts = new Map<string, number>();
  for (const span of spans) counts.set(span.tag, (counts.get(span.tag) ?? 0) + 1);
  const contentEnd = text.trimEnd().length;
  const parts: MessageTagViewPart[] = [];
  let cursor = 0;
  for (const span of spans) {
    const renderer = renderers.get(span.tag)!;
    const body = text.slice(span.bodyStart, span.bodyEnd);
    const presentation = renderer.present(body, span.complete, {
      streaming,
      repeated: counts.get(span.tag)! > 1,
      trailingText: span.end < contentEnd,
    });
    if (presentation === null) continue;
    if (span.start > cursor) parts.push({ kind: 'text', text: text.slice(cursor, span.start), start: cursor, end: span.start });
    parts.push({
      kind: 'tag',
      block: { tag: span.tag, body, complete: span.complete, presentation, renderer },
      start: span.start,
      end: span.end,
    });
    cursor = span.end;
  }
  if (cursor < pending) parts.push({ kind: 'text', text: text.slice(cursor, pending), start: cursor, end: pending });
  return makeView(text, parts);
}

export function presentMessageTags(
  text: string,
  renderers: readonly MessageTagRenderer[],
  context: MessageTagContext,
  complete = true,
): MessageTagView {
  return projectTags(text, selectRenderers(renderers, context), complete, !complete);
}

export function presentMessageTagChunks(
  chunks: readonly TextChunk[],
  renderers: readonly MessageTagRenderer[],
  context: MessageTagContext,
  streaming = false,
): ReadonlyMap<string, MessageTagView> {
  const selected = selectRenderers(renderers, context);
  const views = new Map<string, MessageTagView>();
  for (let start = 0; start < chunks.length;) {
    let end = start;
    while (end + 1 < chunks.length && chunks[end].complete) end++;
    const run = chunks.slice(start, end + 1);
    // A largeText gap ends continuity; streaming only describes the actual turn.
    const complete = chunks[end].complete && !(streaming && end === chunks.length - 1);
    const view = projectTags(run.map((chunk) => chunk.text).join(''), selected, complete, streaming);
    let partIndex = 0;
    let offset = 0;
    for (const chunk of run) {
      const chunkEnd = offset + chunk.text.length;
      const parts: MessageTagViewPart[] = [];
      while (partIndex < view.parts.length) {
        const part = view.parts[partIndex];
        if (part.start >= chunkEnd) break;
        if (part.end <= offset) {
          partIndex++;
          continue;
        }
        const from = Math.max(part.start, offset);
        const to = Math.min(part.end, chunkEnd);
        // Offsets stay local to each key; a cross-chunk tag belongs to its opener.
        if (part.kind === 'text') {
          parts.push({ kind: 'text', text: part.text.slice(from - part.start, to - part.start), start: from - offset, end: to - offset });
        } else if (part.start >= offset) {
          parts.push({ ...part, start: part.start - offset, end: to - offset });
        }
        if (part.end > chunkEnd) break;
        partIndex++;
      }
      views.set(chunk.key, makeView(chunk.text, parts));
      offset = chunkEnd;
    }
    start = end + 1;
  }
  return views;
}

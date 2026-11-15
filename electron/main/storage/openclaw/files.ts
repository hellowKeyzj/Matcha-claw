import { createReadStream } from 'node:fs';
import { lstat, open, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fail, within } from './paths';

export async function fileInfo(path: string) {
  try { return await lstat(path); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    fail('file_unavailable');
  }
}

/** Refuse aliases instead of following a target-copy reference back into the source. */
export async function checkedFile(root: string, path: string): Promise<boolean> {
  if (!within(root, path)) fail('file_outside_copy');
  let current = resolve(path);
  while (true) {
    const stat = await fileInfo(current);
    if (stat?.isSymbolicLink()) fail('linked_file');
    if (current === resolve(path) && stat && (!stat.isFile() || stat.nlink !== 1)) fail('non_private_file');
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return Boolean(await fileInfo(path));
}

export async function readOptional(root: string, path: string): Promise<string | undefined> {
  if (!await checkedFile(root, path)) return undefined;
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await readFile(path)); }
  catch { return fail('invalid_utf8_or_unreadable_file'); }
}

export async function writeCopiedFile(root: string, path: string, content: string): Promise<void> {
  if (!await checkedFile(root, path)) fail('copied_file_missing');
  const temporary = join(dirname(path), `.openclaw-relocate-${randomUUID()}.tmp`);
  try {
    await writeFile(temporary, content, { flag: 'wx', mode: 0o600 });
    await rename(temporary, path);
  } finally {
    await unlink(temporary).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') fail('temporary_cleanup_failed'); });
  }
}

export interface TranscriptFileEdit {
  readonly path: string;
  readonly headerBytes: number;
  readonly header: string;
}

/** Native JSONL has one leading session header. Never buffer its message history. */
export async function transcriptFileEdit(root: string, path: string, transform: (raw: string) => string): Promise<TranscriptFileEdit | undefined> {
  if (!await checkedFile(root, path)) fail('transcript_missing');
  const input = await open(path, 'r');
  try {
    const chunks: Buffer[] = [];
    let offset = 0;
    while (true) {
      const buffer = Buffer.allocUnsafe(64 * 1024);
      const { bytesRead } = await input.read(buffer, 0, buffer.length, offset);
      if (!bytesRead) break;
      const newline = buffer.subarray(0, bytesRead).indexOf(10);
      const bytes = newline < 0 ? bytesRead : newline;
      chunks.push(buffer.subarray(0, bytes));
      offset += bytes;
      if (newline >= 0) break;
    }
    const bytes = Buffer.concat(chunks);
    if (!bytes.length) return;
    let raw: string;
    try { raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
    catch { return fail('invalid_transcript_utf8'); }
    const next = transform(raw);
    return next === raw ? undefined : { path, headerBytes: bytes.length, header: next };
  } finally { await input.close(); }
}

export async function writeTranscriptFile(root: string, edit: TranscriptFileEdit): Promise<void> {
  if (!await checkedFile(root, edit.path)) fail('transcript_missing');
  const temporary = join(dirname(edit.path), `.openclaw-relocate-${randomUUID()}.tmp`);
  const output = await open(temporary, 'wx', 0o600);
  try {
    await output.writeFile(edit.header);
    await pipeline(createReadStream(edit.path, { start: edit.headerBytes }), output.createWriteStream({ start: Buffer.byteLength(edit.header, 'utf8'), autoClose: true }));
    await rename(temporary, edit.path);
  } finally {
    await output.close().catch(() => {});
    await unlink(temporary).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') fail('temporary_cleanup_failed'); });
  }
}

export function copyPath(root: string, path: string): string {
  const result = resolve(root, path);
  if (!within(root, result) || relative(root, result) === '') fail('invalid_registered_path');
  return result;
}

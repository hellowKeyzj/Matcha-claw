import { randomUUID } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { lstat, mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import { arch as osArch, release as osRelease, tmpdir, type as osType } from 'node:os';
import { basename, extname, join } from 'node:path';
import { app } from 'electron';
import { FEEDBACK_LIMITS } from '../../../src/types/desktop/feedback';
import type { CloudAccountApiContext } from '../context';
import type { DiagnosticsArchiveTransport } from '../../main/runtime-host-delivery/transport/diagnostics';
import type {
  CloudFeedbackAttachment,
  CloudFeedbackKind,
  CloudFeedbackSeverity,
} from '../../main/cloud-account/types';
import { CloudAccountClientError } from '../../main/cloud-account/client';
import {
  HostApiBodyTooLarge,
  jsonResult,
  parseJsonBytes,
  type HostApiRequest,
  type HostApiRouteResult,
} from '../execution';

const MAX_ATTACHMENT_JSON_BYTES = Math.ceil(FEEDBACK_LIMITS.videoBytes / 3) * 4 + 256 * 1024;
const STAGED_ATTACHMENT_TTL_MS = 30 * 60 * 1000;
const MAX_STAGED_ATTACHMENTS = 24;
const ARCHIVE_ID_PATTERN = /^[a-f0-9]{32}$/;

const IMAGE_MIME_BY_EXT: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const VIDEO_MIME_BY_EXT: Readonly<Record<string, string>> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

type StagedFeedbackAttachment = Readonly<{
  id: string;
  category: 'image' | 'video';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  filePath: string;
  createdAt: number;
}>;

const stagedFeedbackAttachments = new Map<string, StagedFeedbackAttachment>();
let sweptOrphanedStaging = false;

function feedbackStagingDir(): string {
  return join(tmpdir(), 'matchaclaw-feedback-staging');
}

async function sweepOrphanedStagingFiles(now: number): Promise<void> {
  if (sweptOrphanedStaging) return;
  sweptOrphanedStaging = true;
  const dir = feedbackStagingDir();
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return;
  }
  const activePaths = new Set(Array.from(stagedFeedbackAttachments.values(), (entry) => entry.filePath));
  await Promise.all(
    entries.map(async (name) => {
      const filePath = join(dir, name);
      if (activePaths.has(filePath)) return;
      const info = await lstat(filePath).catch(() => null);
      if (info && info.isFile() && now - info.mtimeMs > STAGED_ATTACHMENT_TTL_MS) {
        await unlink(filePath).catch(() => undefined);
      }
    }),
  );
}

async function pruneExpiredAttachments(): Promise<void> {
  const now = Date.now();
  const expired: StagedFeedbackAttachment[] = [];
  for (const [id, entry] of stagedFeedbackAttachments) {
    if (now - entry.createdAt > STAGED_ATTACHMENT_TTL_MS) {
      stagedFeedbackAttachments.delete(id);
      expired.push(entry);
    }
  }
  await Promise.all([
    ...expired.map((entry) => unlink(entry.filePath).catch(() => undefined)),
    sweepOrphanedStagingFiles(now),
  ]);
}

async function releaseFeedbackAttachments(ids: readonly string[]): Promise<void> {
  const entries: StagedFeedbackAttachment[] = [];
  for (const id of new Set(ids)) {
    const entry = stagedFeedbackAttachments.get(id);
    if (entry) {
      stagedFeedbackAttachments.delete(id);
      entries.push(entry);
    }
  }
  await Promise.all(entries.map((entry) => unlink(entry.filePath).catch(() => undefined)));
}

export async function handleFeedbackRoutes(
  req: HostApiRequest,
  url: URL,
  ctx: CloudAccountApiContext,
  getDiagnosticsArchiveTransport?: () => Promise<Pick<DiagnosticsArchiveTransport, 'download'> | undefined>,
): Promise<HostApiRouteResult> {
  if (url.pathname === '/api/feedback/attachments' && req.method === 'POST') {
    return handleStageAttachment(req);
  }

  if (url.pathname === '/api/feedback/attachments/release' && req.method === 'POST') {
    return handleReleaseAttachments(req);
  }

  if (url.pathname === '/api/feedback/issues' && req.method === 'POST') {
    return handleSubmitIssue(req, ctx, getDiagnosticsArchiveTransport);
  }

  return undefined;
}

async function handleStageAttachment(req: HostApiRequest): Promise<HostApiRouteResult> {
  await pruneExpiredAttachments();
  if (stagedFeedbackAttachments.size >= MAX_STAGED_ATTACHMENTS) {
    return jsonResult(429, { success: false, error: 'Too many staged feedback attachments' });
  }

  let body: unknown;
  try {
    body = parseJsonBytes<unknown>(await req.readBytes(MAX_ATTACHMENT_JSON_BYTES, true));
  } catch (error) {
    if (error instanceof HostApiBodyTooLarge) {
      return jsonResult(413, { success: false, error: 'Attachment exceeds the maximum allowed size' });
    }
    return jsonResult(400, { success: false, error: 'Invalid attachment payload' });
  }

  if (!isRecord(body) || typeof body.fileName !== 'string' || typeof body.mimeType !== 'string' || typeof body.base64 !== 'string') {
    return jsonResult(400, { success: false, error: 'Invalid attachment payload' });
  }

  const fileName = sanitizeFileName(body.fileName);
  const ext = extname(fileName).toLowerCase();
  const normalizedMime = body.mimeType.split(';', 1)[0].trim().toLowerCase();
  const isImage = ALLOWED_IMAGE_MIMES.has(normalizedMime) || Object.hasOwn(IMAGE_MIME_BY_EXT, ext);
  const isVideo = !isImage && (ALLOWED_VIDEO_MIMES.has(normalizedMime) || Object.hasOwn(VIDEO_MIME_BY_EXT, ext));

  if (!isImage && !isVideo) {
    return jsonResult(400, { success: false, error: 'Unsupported attachment format' });
  }

  const category: 'image' | 'video' = isImage ? 'image' : 'video';
  const maxBytes = isImage ? FEEDBACK_LIMITS.imageBytes : FEEDBACK_LIMITS.videoBytes;
  const mimeType = isImage
    ? (ALLOWED_IMAGE_MIMES.has(normalizedMime) ? (normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime) : IMAGE_MIME_BY_EXT[ext])
    : (ALLOWED_VIDEO_MIMES.has(normalizedMime) ? normalizedMime : VIDEO_MIME_BY_EXT[ext]);

  const rawBase64 = body.base64.trim();
  if (!rawBase64) {
    return jsonResult(400, { success: false, error: 'Attachment file is empty' });
  }
  const sizeLimitError = isImage
    ? `Image exceeds ${FEEDBACK_LIMITS.imageBytes >> 20} MiB limit`
    : `Video exceeds ${FEEDBACK_LIMITS.videoBytes >> 20} MiB limit`;
  if (rawBase64.length > Math.ceil(maxBytes / 3) * 4 + 8) {
    return jsonResult(413, { success: false, error: sizeLimitError });
  }

  const bytes = Buffer.from(rawBase64, 'base64');
  if (bytes.length === 0) {
    return jsonResult(400, { success: false, error: 'Attachment file is empty' });
  }
  if (bytes.length > maxBytes) {
    return jsonResult(413, { success: false, error: sizeLimitError });
  }

  const id = randomUUID();
  const dir = feedbackStagingDir();
  await mkdir(dir, { recursive: true });
  const filePath = join(dir, `${id}${ext || (isImage ? '.png' : '.mp4')}`);
  await writeFile(filePath, bytes, { flag: 'wx' });

  const entry: StagedFeedbackAttachment = {
    id,
    category,
    fileName,
    mimeType,
    sizeBytes: bytes.length,
    filePath,
    createdAt: Date.now(),
  };
  stagedFeedbackAttachments.set(id, entry);

  return jsonResult(200, {
    attachmentId: entry.id,
    category: entry.category,
    fileName: entry.fileName,
    mimeType: entry.mimeType,
    sizeBytes: entry.sizeBytes,
  });
}

async function handleReleaseAttachments(req: HostApiRequest): Promise<HostApiRouteResult> {
  let body: unknown;
  try {
    body = await req.readJson<unknown>();
  } catch {
    return jsonResult(400, { success: false, error: 'Invalid release request' });
  }
  if (!isRecord(body) || !Array.isArray(body.attachmentIds) || body.attachmentIds.some((id) => typeof id !== 'string')) {
    return jsonResult(400, { success: false, error: 'Invalid release request' });
  }
  await releaseFeedbackAttachments(body.attachmentIds as string[]);
  return jsonResult(200, { success: true });
}

async function handleSubmitIssue(
  req: HostApiRequest,
  ctx: CloudAccountApiContext,
  getDiagnosticsArchiveTransport?: () => Promise<Pick<DiagnosticsArchiveTransport, 'download'> | undefined>,
): Promise<HostApiRouteResult> {
  if (!ctx.cloudAccountService) {
    return jsonResult(503, { success: false, error: 'Cloud account service is unavailable' });
  }

  let body: unknown;
  try {
    body = await req.readJson<unknown>();
  } catch {
    return jsonResult(400, { success: false, error: 'Invalid feedback submission request' });
  }

  if (!isRecord(body)) {
    return jsonResult(400, { success: false, error: 'Invalid feedback submission request' });
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > 200) {
    return jsonResult(400, { success: false, error: 'Title is required and must be 200 characters or fewer' });
  }
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const kind = parseKind(body.kind);
  const severity = parseSeverity(body.severity, kind);
  if (!kind || !severity) {
    return jsonResult(400, { success: false, error: 'Invalid feedback category or severity' });
  }

  const attachmentIds: string[] = [];
  if (body.attachmentIds !== undefined) {
    if (!Array.isArray(body.attachmentIds) || body.attachmentIds.length > FEEDBACK_LIMITS.mediaCount) {
      return jsonResult(400, { success: false, error: `At most ${FEEDBACK_LIMITS.mediaCount} attachments are allowed` });
    }
    const seen = new Set<string>();
    for (const rawId of body.attachmentIds) {
      if (typeof rawId !== 'string' || !rawId.trim()) {
        return jsonResult(400, { success: false, error: 'Invalid attachment identifier' });
      }
      const trimmed = rawId.trim();
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        attachmentIds.push(trimmed);
      }
    }
  }

  if (attachmentIds.length > 0) {
    await pruneExpiredAttachments();
  }

  const attachments: CloudFeedbackAttachment[] = [];
  let mediaBytes = 0;
  for (const id of attachmentIds) {
    const entry = stagedFeedbackAttachments.get(id);
    const file = entry ? await openAsBlob(entry.filePath, { type: entry.mimeType }).catch(() => null) : null;
    if (!entry || !file) {
      stagedFeedbackAttachments.delete(id);
      return jsonResult(400, { success: false, error: 'One or more staged attachments expired; please re-attach them' });
    }
    mediaBytes += file.size;
    if (mediaBytes > FEEDBACK_LIMITS.totalBytes) return feedbackAttachmentsTooLarge();
    attachments.push({ fileName: entry.fileName, body: file });
  }

  let diagnostics: CloudFeedbackAttachment | undefined;
  const archiveId = typeof body.diagnosticsArchiveId === 'string' ? body.diagnosticsArchiveId.trim() : '';
  if (archiveId) {
    if (!ARCHIVE_ID_PATTERN.test(archiveId)) {
      return jsonResult(400, { success: false, error: 'Diagnostics archive id is invalid' });
    }
    const transport = await getDiagnosticsArchiveTransport?.();
    if (!transport) {
      return jsonResult(503, { success: false, error: 'Diagnostics archive is currently unavailable' });
    }
    const download = await transport.download(archiveId, req.signal);
    if (download.status !== 200 || !(download.body instanceof Uint8Array)) {
      return jsonResult(503, { success: false, error: 'Failed to read diagnostics archive' });
    }
    if (download.body.byteLength > FEEDBACK_LIMITS.diagnosticsBytes) {
      return jsonResult(413, {
        success: false,
        error: `Diagnostics archive exceeds the ${FEEDBACK_LIMITS.diagnosticsBytes >> 20} MiB feedback limit`,
      });
    }
    if (mediaBytes + download.body.byteLength > FEEDBACK_LIMITS.totalBytes) return feedbackAttachmentsTooLarge();
    diagnostics = {
      fileName: `matcha-diagnostics-${archiveId.slice(0, 8)}.zip`,
      body: new Blob([download.body], { type: 'application/zip' }),
    };
  }

  const clientRoute = typeof body.clientRoute === 'string' ? body.clientRoute.trim().slice(0, 255) : '';
  const clientLocale = typeof body.clientLocale === 'string' ? body.clientLocale.trim().slice(0, 32) : '';

  try {
    const result = await ctx.cloudAccountService.submitFeedbackIssue({
      title,
      description,
      kind,
      severity,
      appVersion: safeAppVersion(),
      clientOs: describeClientOs(),
      clientArch: osArch(),
      clientRoute,
      clientLocale,
      clientMeta: {
        electron: process.versions.electron,
        chrome: process.versions.chrome,
        platform: process.platform,
      },
      attachments,
      diagnostics,
    });
    await releaseFeedbackAttachments(attachmentIds);
    return jsonResult(200, result);
  } catch (error) {
    if (error instanceof CloudAccountClientError) {
      return jsonResult(error.status >= 400 && error.status < 600 ? error.status : 502, {
        success: false,
        error: error.message || 'Feedback submission failed',
        code: error.code,
      });
    }
    const message = error instanceof Error ? error.message : 'Feedback submission failed';
    const unauthorized = /signed in|unauth|session/i.test(message);
    return jsonResult(unauthorized ? 401 : 502, {
      success: false,
      error: message,
    });
  }
}

function feedbackAttachmentsTooLarge(): HostApiRouteResult {
  return jsonResult(413, {
    success: false,
    error: `Feedback attachments exceed the ${FEEDBACK_LIMITS.totalBytes >> 20} MiB total limit`,
  });
}

function parseKind(raw: unknown): CloudFeedbackKind | null {
  if (raw === undefined || raw === null || raw === '') return 'bug';
  if (raw === 'bug' || raw === 'feature' || raw === 'experience') return raw;
  return null;
}

function parseSeverity(raw: unknown, kind: CloudFeedbackKind | null): CloudFeedbackSeverity | null {
  if (raw === undefined || raw === null || raw === '') {
    return kind === 'feature' ? 'minor' : 'major';
  }
  if (raw === 'blocker' || raw === 'major' || raw === 'minor') return raw;
  return null;
}

function sanitizeFileName(raw: string): string {
  const base = basename(raw.trim()).replace(/[\0/\\:*?"<>|]/g, '_');
  return base && base !== '.' && base !== '..' ? base.slice(0, 160) : 'attachment.bin';
}

function safeAppVersion(): string {
  try {
    return `v${app.getVersion()}`;
  } catch {
    return '';
  }
}

function describeClientOs(): string {
  const t = osType();
  const rel = osRelease();
  if (process.platform === 'win32') return `Windows ${rel}`;
  if (process.platform === 'darwin') return `macOS ${rel}`;
  return `${t} ${rel}`.trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

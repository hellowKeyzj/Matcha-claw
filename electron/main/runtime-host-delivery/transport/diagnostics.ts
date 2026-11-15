import type { CallReceipt } from '../../../../src/types/call-log';
import type { RuntimeHostDeliveryIssuer } from '../issuer';
import {
  decisionHeaders,
  hasExactKeys,
  isRecord,
  loopbackUrl,
  sendLoopbackJson,
} from './client';

const UNAVAILABLE = {
  success: false,
  error: 'Diagnostics archive is unavailable',
} as const;
const NOT_FOUND = {
  success: false,
  error: 'Diagnostics archive was not found',
} as const;
const MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024;
const ARCHIVE_ID_HEADER = 'x-diagnostics-archive-id';

export type DiagnosticsArchiveTransportResponse = Readonly<{
  status: 202 | 503;
  body: CallReceipt | typeof UNAVAILABLE;
}>;

export type DiagnosticsArchiveDownloadResponse = Readonly<{
  status: 200 | 404 | 503;
  body: Uint8Array<ArrayBuffer> | typeof NOT_FOUND | typeof UNAVAILABLE;
}>;

export interface DiagnosticsArchiveTransport {
  archive(signal?: AbortSignal): Promise<DiagnosticsArchiveTransportResponse>;
  download(archiveId: string, signal?: AbortSignal): Promise<DiagnosticsArchiveDownloadResponse>;
}

export function createDiagnosticsArchiveTransport(
  issuer: RuntimeHostDeliveryIssuer,
  runtimeHostTransportPort: number,
  fetcher: typeof fetch = fetch,
): DiagnosticsArchiveTransport {
  return {
    async archive(signal?: AbortSignal): Promise<DiagnosticsArchiveTransportResponse> {
      const response = await sendLoopbackJson({
        port: runtimeHostTransportPort,
        path: '/api/diagnostics/archive',
        issuer,
        decision: {
          endpoint: '/api/diagnostics/archive',
          scope: 'diagnostics:write',
          capability: 'diagnostics.archive',
          subject: 'host-diagnostics',
        },
        method: 'POST',
        fetcher,
        body: {},
        signal,
      });
      if (response?.status === 202) {
        const receipt = decodeAdmission(response.body);
        if (receipt) return { status: 202, body: receipt };
      }
      return { status: 503, body: UNAVAILABLE };
    },
    async download(archiveId: string, signal?: AbortSignal): Promise<DiagnosticsArchiveDownloadResponse> {
      if (!isArchiveId(archiveId)) return { status: 404, body: NOT_FOUND };
      try {
        const response = await fetcher(
          loopbackUrl(runtimeHostTransportPort, '/api/diagnostics/archive/download'),
          {
            method: 'POST',
            headers: {
              ...decisionHeaders(issuer, {
                endpoint: '/api/diagnostics/archive/download',
                scope: 'diagnostics:read',
                capability: 'diagnostics.archive.download',
                subject: 'host-diagnostics',
              }),
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ archiveId }),
            signal,
          },
        );
        if (response.status === 404) return { status: 404, body: NOT_FOUND };
        if (response.status === 200) {
          const data = await decodeBinaryDownload(response, archiveId);
          if (data) return { status: 200, body: data };
        }
        return { status: 503, body: UNAVAILABLE };
      } catch {
        return { status: 503, body: UNAVAILABLE };
      }
    },
  };
}

function decodeAdmission(value: unknown): CallReceipt | null {
  if (!isRecord(value) || !hasExactKeys(value, ['callId', 'accepted'])
    || !isArchiveId(value.callId) || value.accepted !== true) return null;
  return { callId: value.callId, accepted: true };
}

async function decodeBinaryDownload(
  response: Response,
  archiveId: string,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const headers = response.headers;
  const contentType = headers?.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
  if (contentType !== 'application/zip') return null;
  if (headers?.get(ARCHIVE_ID_HEADER)?.trim() !== archiveId) return null;

  const declaredLength = parseBoundedContentLength(headers?.get('content-length'));
  if (declaredLength === 'invalid') return null;

  const data = await readBoundedBytes(response, declaredLength);
  if (!data) return null;
  if (declaredLength !== null && data.byteLength !== declaredLength) return null;
  return data.byteLength >= 2 && data[0] === 0x50 && data[1] === 0x4b ? data : null;
}

function parseBoundedContentLength(raw: string | null | undefined): number | null | 'invalid' {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (!/^[0-9]+$/.test(trimmed)) return 'invalid';
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > MAX_DOWNLOAD_BYTES) {
    return 'invalid';
  }
  return parsed;
}

async function readBoundedBytes(
  response: Response,
  declaredLength: number | null,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!ArrayBuffer.isView(value) || value.byteLength === 0) continue;
        const view = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
        total += view.byteLength;
        if (total > MAX_DOWNLOAD_BYTES || (declaredLength !== null && total > declaredLength)) {
          await reader.cancel().catch(() => undefined);
          return null;
        }
        chunks.push(view);
      }
    } finally {
      reader.releaseLock();
    }
    const output = new Uint8Array(new ArrayBuffer(total));
    let offset = 0;
    for (const chunk of chunks) {
      output.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return output;
  }

  if (typeof response.arrayBuffer !== 'function') return null;
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > MAX_DOWNLOAD_BYTES) return null;
  return new Uint8Array(buffer);
}

function isArchiveId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
}

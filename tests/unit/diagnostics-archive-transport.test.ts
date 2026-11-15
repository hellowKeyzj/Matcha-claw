import { describe, expect, it, vi } from 'vitest';
import { createDiagnosticsArchiveTransport } from '../../electron/main/runtime-host-delivery/transport/diagnostics';

const archiveId = '0123456789abcdef0123456789abcdef';
const admission = { callId: archiveId, accepted: true } as const;

describe('Electron Main diagnostics archive transport', () => {
  it('signs the fixed archive operation and returns the admission receipt', async () => {
    const signDecision = vi.fn().mockReturnValue('signed-decision');
    const fetcher = vi.fn().mockResolvedValue({
      status: 202,
      json: async () => admission,
    });
    const transport = createDiagnosticsArchiveTransport(
      { verificationKey: 'public', signDecision },
      34_104,
      fetcher,
    );

    await expect(transport.archive()).resolves.toEqual({ status: 202, body: admission });
    expect(signDecision).toHaveBeenCalledWith(expect.objectContaining({
      endpoint: '/api/diagnostics/archive',
      scope: 'diagnostics:write',
      capability: 'diagnostics.archive',
      subject: 'host-diagnostics',
    }));
    expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:34104/api/diagnostics/archive', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: 'Bearer signed-decision' }),
      body: '{}',
    }));
  });

  it.each([
    { ...admission, path: 'C:/private/archive.zip' },
    { ...admission, reveal: true },
    { ...admission, log: 'private-log-canary' },
    { ...admission, logs: ['private-log-canary'] },
    { ...admission, config: 'private-config-canary' },
    { ...admission, workspace: 'private-workspace-canary' },
    { ...admission, transcript: 'private-transcript-canary' },
    { ...admission, session: 'private-session-canary' },
    { ...admission, secret: 'private-secret-canary' },
    { ...admission, token: 'private-token-canary' },
    { ...admission, error: 'private-raw-error-canary' },
    { ...admission, callId: 'private-archive-id' },
    { ...admission, accepted: false },
    { archiveId, terminal: 'completed', entries: 1, bytes: 512 },
  ])('rejects a response outside the admission contract', async (body) => {
    const transport = createDiagnosticsArchiveTransport(
      { verificationKey: 'public', signDecision: () => 'signed-decision' },
      34_104,
      vi.fn().mockResolvedValue({ status: 202, json: async () => body }),
    );

    const response = await transport.archive();
    expect(response).toEqual({
      status: 503,
      body: { success: false, error: 'Diagnostics archive is unavailable' },
    });
    expect(JSON.stringify(response)).not.toContain('private');
    expect(JSON.stringify(response)).not.toContain('reveal');
    expect(JSON.stringify(response)).not.toContain('raw-error');
  });

  it('downloads only an exact binary ZIP response with the read decision', async () => {
    const signDecision = vi.fn().mockReturnValue('download-decision');
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x64, 0x69, 0x61, 0x67]);
    const fetcher = vi.fn().mockResolvedValue(new Response(zip, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'X-Diagnostics-Archive-Id': archiveId,
        'Content-Length': String(zip.byteLength),
      },
    }));
    const transport = createDiagnosticsArchiveTransport(
      { verificationKey: 'public', signDecision },
      34_104,
      fetcher,
    );

    const downloaded = await transport.download(archiveId);
    expect(downloaded.status).toBe(200);
    expect(downloaded.body).toEqual(zip);
    expect(signDecision).toHaveBeenCalledWith(expect.objectContaining({
      endpoint: '/api/diagnostics/archive/download',
      scope: 'diagnostics:read',
      capability: 'diagnostics.archive.download',
      subject: 'host-diagnostics',
    }));
    expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:34104/api/diagnostics/archive/download', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({
        Authorization: 'Bearer download-decision',
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({ archiveId }),
    }));
  });

  it.each([
    {
      label: 'non-zip payload',
      response: () => new Response(new TextEncoder().encode('not zip'), {
        status: 200,
        headers: { 'Content-Type': 'application/zip', 'X-Diagnostics-Archive-Id': archiveId },
      }),
    },
    {
      label: 'wrong content-type',
      response: () => new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'X-Diagnostics-Archive-Id': archiveId },
      }),
    },
    {
      label: 'mismatched archive id header',
      response: () => new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
        status: 200,
        headers: { 'Content-Type': 'application/zip', 'X-Diagnostics-Archive-Id': 'private-archive-id' },
      }),
    },
    {
      label: 'oversized declared content-length',
      response: () => ({
        status: 200,
        headers: new Headers({
          'Content-Type': 'application/zip',
          'X-Diagnostics-Archive-Id': archiveId,
          'Content-Length': String((50 << 20) + 1),
        }),
        arrayBuffer: vi.fn().mockRejectedValue(new Error('must reject before reading body')),
      }),
    },
    {
      label: 'oversized streamed body without content-length',
      response: () => new Response(new Uint8Array((50 << 20) + 1).fill(0x50), {
        status: 200,
        headers: { 'Content-Type': 'application/zip', 'X-Diagnostics-Archive-Id': archiveId },
      }),
    },
    {
      label: 'mismatched content-length',
      response: () => new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'X-Diagnostics-Archive-Id': archiveId,
          'Content-Length': '99',
        },
      }),
    },
  ])('fails closed for malformed or bounded download payloads ($label)', async ({ response }) => {
    const transport = createDiagnosticsArchiveTransport(
      { verificationKey: 'public', signDecision: () => 'signed-decision' },
      34_104,
      vi.fn().mockResolvedValue(response()),
    );

    await expect(transport.download(archiveId)).resolves.toEqual({
      status: 503,
      body: { success: false, error: 'Diagnostics archive is unavailable' },
    });
  });

  it('projects a not-found download without exposing Rust details', async () => {
    const transport = createDiagnosticsArchiveTransport(
      { verificationKey: 'public', signDecision: () => 'signed-decision' },
      34_104,
      vi.fn().mockResolvedValue({ status: 404, json: async () => ({ path: 'private' }) }),
    );

    await expect(transport.download(archiveId)).resolves.toEqual({
      status: 404,
      body: { success: false, error: 'Diagnostics archive was not found' },
    });
  });

  it('redacts abort and native transport failures as unavailable', async () => {
    const transport = createDiagnosticsArchiveTransport(
      { verificationKey: 'public', signDecision: () => 'signed-decision' },
      34_104,
      vi.fn().mockRejectedValue(new Error('native archive at C:/private/archive.zip')),
    );

    const response = await transport.archive();
    expect(response).toEqual({
      status: 503,
      body: { success: false, error: 'Diagnostics archive is unavailable' },
    });
    expect(JSON.stringify(response)).not.toContain('C:/private/archive.zip');
  });
});

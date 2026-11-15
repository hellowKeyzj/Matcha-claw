import { Blob } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostApiRequest } from '../../electron/api/execution';
import type { CloudAccountService } from '../../electron/main/cloud-account/service';
import type { CloudFeedbackSubmission } from '../../electron/main/cloud-account/types';
import { FEEDBACK_LIMITS } from '../../src/types/desktop/feedback';
import { handleFeedbackRoutes } from '../../electron/api/routes/feedback';

vi.mock('electron', () => ({ app: { getVersion: () => '1.2.3' } }));

const archiveId = '0123456789abcdef0123456789abcdef';
const issue = {
  id: 42, title: 'Feedback', status: 'open', kind: 'bug', severity: 'major',
  attachmentCount: 1, hasDiagnostics: true, createdAt: '2026-01-01T00:00:00Z',
};

function request(body: unknown): HostApiRequest {
  return {
    method: 'POST',
    headers: {},
    signal: new AbortController().signal,
    readJson: async <T>() => body as T,
    readBytes: async () => Buffer.from(JSON.stringify(body)),
  };
}

function route(path: string, body: unknown, submit: CloudAccountService['submitFeedbackIssue'], diagnostics?: Uint8Array<ArrayBuffer>) {
  return handleFeedbackRoutes(
    request(body),
    new URL(`/api/feedback/${path}`, 'http://localhost'),
    { cloudAccountService: { submitFeedbackIssue: submit } as CloudAccountService },
    diagnostics ? async () => ({ download: async () => ({ status: 200, body: diagnostics }) }) : undefined,
  );
}

describe('feedback attachment submission', () => {
  beforeEach(() => vi.stubGlobal('Blob', Blob));
  afterEach(() => vi.unstubAllGlobals());

  it('does not send a ZIP above the cloud feedback limit', async () => {
    const submit = vi.fn<CloudAccountService['submitFeedbackIssue']>().mockResolvedValue(issue);
    const response = await route('issues', { title: 'Feedback', diagnosticsArchiveId: archiveId }, submit, new Uint8Array(FEEDBACK_LIMITS.diagnosticsBytes + 1));

    expect(response?.status).toBe(413);
    expect(submit).not.toHaveBeenCalled();
  });

  it('passes readable media and ZIP parts to the cloud client and releases staged media on success', async () => {
    const bytes = Buffer.from('sample screenshot');
    const zip = new Uint8Array([0x50, 0x4b]);
    const submit = vi.fn(async (_: CloudFeedbackSubmission) => issue);
    const staged = await route('attachments', {
      fileName: 'screen.png', mimeType: 'image/png', base64: bytes.toString('base64'),
    }, submit);
    expect(staged?.kind).toBe('json');
    const id = JSON.parse(staged?.kind === 'json' ? staged.serializedBody ?? '{}' : '{}').attachmentId;

    try {
      submit.mockImplementationOnce(async (submission) => {
        const part = submission.attachments?.[0];
        expect(part?.fileName).toBe('screen.png');
        expect(part?.body.type).toBe('image/png');
        expect(Buffer.from(await part!.body.arrayBuffer())).toEqual(bytes);
        expect(submission.diagnostics?.body.type).toBe('application/zip');
        expect(new Uint8Array(await submission.diagnostics!.body.arrayBuffer())).toEqual(zip);
        return issue;
      });
      expect((await route('issues', { title: 'Feedback', attachmentIds: [id], diagnosticsArchiveId: archiveId }, submit, zip))?.status).toBe(200);
      expect((await route('issues', { title: 'Feedback', attachmentIds: [id] }, submit))?.status).toBe(400);
      expect(submit).toHaveBeenCalledOnce();
    } finally {
      await route('attachments/release', { attachmentIds: [id] }, submit);
    }
  });

  it('rejects empty base64 attachments with 400 rather than 413', async () => {
    const submit = vi.fn<CloudAccountService['submitFeedbackIssue']>().mockResolvedValue(issue);
    const response = await route('attachments', {
      fileName: 'empty.png',
      mimeType: 'image/png',
      base64: '   ',
    }, submit);

    expect(response?.status).toBe(400);
    expect(response?.kind).toBe('json');
    expect(JSON.parse(response?.kind === 'json' ? response.serializedBody ?? '{}' : '{}').error).toBe('Attachment file is empty');
  });

  it('deduplicates repeated attachmentIds on issue submission', async () => {
    const bytes = Buffer.from('dedupe screenshot');
    const submit = vi.fn(async (submission: CloudFeedbackSubmission) => {
      expect(submission.attachments).toHaveLength(1);
      expect(submission.attachments?.[0]?.fileName).toBe('dup.png');
      return issue;
    });
    const staged = await route('attachments', {
      fileName: 'dup.png',
      mimeType: 'image/png',
      base64: bytes.toString('base64'),
    }, submit);
    const id = JSON.parse(staged?.kind === 'json' ? staged.serializedBody ?? '{}' : '{}').attachmentId;

    try {
      const response = await route('issues', {
        title: 'Duplicate attachment test',
        attachmentIds: [id, id],
      }, submit);
      expect(response?.status).toBe(200);
      expect(submit).toHaveBeenCalledOnce();
    } finally {
      await route('attachments/release', { attachmentIds: [id] }, submit);
    }
  });
});

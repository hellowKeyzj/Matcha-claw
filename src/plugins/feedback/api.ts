import { hostApiFetch } from '@/lib/host-api';

export type FeedbackKind = 'bug' | 'feature' | 'experience';
export type FeedbackSeverity = 'blocker' | 'major' | 'minor';

export type StagedFeedbackAttachment = Readonly<{
  attachmentId: string;
  category: 'image' | 'video';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}>;

export type SubmitFeedbackIssueInput = Readonly<{
  title: string;
  description: string;
  kind: FeedbackKind;
  severity: FeedbackSeverity;
  attachmentIds: readonly string[];
  diagnosticsArchiveId?: string;
  clientRoute: string;
  clientLocale: string;
}>;

export type SubmitFeedbackIssueResult = Readonly<{
  id: number;
  title: string;
  status: string;
  kind: string;
  severity: string;
  attachmentCount: number;
  hasDiagnostics: boolean;
  createdAt: string;
}>;

export async function stageFeedbackAttachment(input: {
  fileName: string;
  mimeType: string;
  base64: string;
}): Promise<StagedFeedbackAttachment> {
  return await hostApiFetch<StagedFeedbackAttachment>('/api/feedback/attachments', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 120_000,
  });
}

export async function releaseFeedbackAttachments(attachmentIds: readonly string[]): Promise<void> {
  if (attachmentIds.length === 0) return;
  await hostApiFetch('/api/feedback/attachments/release', {
    method: 'POST',
    body: JSON.stringify({ attachmentIds }),
  }).catch(() => undefined);
}

export async function submitFeedbackIssue(input: SubmitFeedbackIssueInput): Promise<SubmitFeedbackIssueResult> {
  return await hostApiFetch<SubmitFeedbackIssueResult>('/api/feedback/issues', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 120_000,
  });
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(file);
  });
}

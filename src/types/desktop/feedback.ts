// Cloud feedback attachments, excluding multipart framing.
export const FEEDBACK_LIMITS = {
  mediaCount: 6,
  imageBytes: 10 << 20,
  videoBytes: 50 << 20,
  diagnosticsBytes: 50 << 20,
  totalBytes: 250 << 20,
} as const;

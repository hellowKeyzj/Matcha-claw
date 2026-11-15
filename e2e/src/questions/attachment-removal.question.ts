import { notes } from '@serenity-js/core';

export const AttachmentRemovalWasSaved = () => notes().has('attachmentRemovalSaved');
export const AttachmentRemovalDraft = () => 'E2E unsent image preview\nKeep this draft until the attachment is removed.';

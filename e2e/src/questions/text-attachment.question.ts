import { notes } from '@serenity-js/core';

type TextAttachmentNotes = { textAttachment: { name: string; draft: string } };

export const TextAttachmentWasSaved = () => notes<TextAttachmentNotes>().has('textAttachment');
export const TextAttachmentName = () => notes<TextAttachmentNotes>().get('textAttachment').name;
export const TextAttachmentDraft = () => notes<TextAttachmentNotes>().get('textAttachment').draft;
export const TextAttachmentRemoveName = () => TextAttachmentName().as(name => `Remove ${name}`);

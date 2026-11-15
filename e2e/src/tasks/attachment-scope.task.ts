import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait } from '@serenity-js/core';
import { AttachmentRemovalPage } from '../pages/attachment-removal.page.js';
import { ChatInputValue } from '../questions/chat.question.js';
import { TextAttachmentDraft, TextAttachmentWasSaved } from '../questions/text-attachment.question.js';
import { ObserveAttachmentScope } from '../interactions/text-attachment.interaction.js';
import { OpenPeerDraft, OpenPeerDraftJourney } from './chat-drafts.task.js';
import { StageOwnedTextAttachment } from './text-attachment.task.js';

export const StageScopedAttachment = () => Task.where('#actor confirms both peer drafts are empty and stages one owned text attachment in Matcha',
  OpenPeerDraftJourney(), StageOwnedTextAttachment(),
);
export const ReturnToAttachmentDraft = () => Task.where('#actor independently returns to their owned Matcha attachment draft before clearing its exact text',
  Check.whether(TextAttachmentWasSaved(), equals(true)).andIfSo(OpenPeerDraft('matcha-agent')),
);

export const SwitchAttachmentScopes = () => Task.where('#actor leaves the attached draft, sees exact staging release and never revives the chip on repeated peer returns',
  OpenPeerDraft('openclaw'), Ensure.that(ChatInputValue(), equals('')),
  Wait.until(AttachmentRemovalPage.attachments.count(), equals(0)), ObserveAttachmentScope('openclaw'),
  OpenPeerDraft('matcha-agent'), Ensure.that(ChatInputValue(), equals(TextAttachmentDraft())),
  Ensure.that(AttachmentRemovalPage.attachments.count(), equals(0)), ObserveAttachmentScope('matcha-agent'),
  OpenPeerDraft('openclaw'), Ensure.that(ChatInputValue(), equals('')),
  Ensure.that(AttachmentRemovalPage.attachments.count(), equals(0)), ObserveAttachmentScope('openclaw'),
  OpenPeerDraft('matcha-agent'), Ensure.that(ChatInputValue(), equals(TextAttachmentDraft())),
  Ensure.that(AttachmentRemovalPage.attachments.count(), equals(0)), ObserveAttachmentScope('matcha-agent'),
);

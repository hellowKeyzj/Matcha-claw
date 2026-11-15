import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait } from '@serenity-js/core';
import { Clear, Click, Enter, Press, Text, isActive } from '@serenity-js/web';
import { ConfirmAttachmentRemovalRestored, ObserveAttachmentPreview, ObserveStagedPng, RememberAttachmentRemoval } from '../interactions/attachment-removal.interaction.js';
import { AttachmentRemovalPage } from '../pages/attachment-removal.page.js';
import { ChatPage } from '../pages/chat.page.js';
import { AttachmentRemovalDraft, AttachmentRemovalWasSaved } from '../questions/attachment-removal.question.js';
import { ChatInputValue } from '../questions/chat.question.js';
import { AttachPng, EnterChat } from './chat.task.js';

const OpenAttachmentPreview = () => Task.where('#actor opens the ready PNG and sees its real decoded preview without submitting a message',
  Click.on(ChatPage.readyPng), Wait.until(AttachmentRemovalPage.previews.count(), equals(1)),
  Ensure.that(Text.of(AttachmentRemovalPage.title), equals('e2e-attachment.png')),
  ObserveAttachmentPreview(), Ensure.that(AttachmentRemovalPage.alerts.count(), equals(0)),
);
const ConfirmPreviewClosed = () => Task.where('#actor sees the preview fully closed and focus returned without losing the unsent draft or attachment',
  Wait.until(AttachmentRemovalPage.dialogs.count(), equals(0)), Ensure.that(ChatPage.readyPng, isActive()),
  Ensure.that(ChatInputValue(), equals(AttachmentRemovalDraft())), Ensure.that(AttachmentRemovalPage.attachments.count(), equals(1)),
);

export const OpenAttachmentRemoval = () => Task.where('#actor records an empty Chat composer and drops one PNG alongside an unsent multiline draft',
  EnterChat(), RememberAttachmentRemoval(), Enter.theValue(AttachmentRemovalDraft()).into(ChatPage.input),
  AttachPng(), Ensure.that(AttachmentRemovalPage.attachments.count(), equals(1)), ObserveStagedPng(),
);
export const PreviewAndRemoveAttachment = () => Task.where('#actor closes and reopens the image preview, escapes it and removes the unsent PNG through its normal control',
  OpenAttachmentPreview(), Click.on(AttachmentRemovalPage.close), ConfirmPreviewClosed(),
  OpenAttachmentPreview(), Press.the('Escape'), ConfirmPreviewClosed(),
  Click.on(AttachmentRemovalPage.remove), Wait.until(AttachmentRemovalPage.attachments.count(), equals(0)),
  Ensure.that(ChatInputValue(), equals(AttachmentRemovalDraft())),
);
export const RestoreAttachmentRemoval = () => Task.where('#actor removes only their own unsent attachment and exact draft, then proves native staging release',
  Check.whether(AttachmentRemovalWasSaved(), equals(true)).andIfSo(
    Check.whether(AttachmentRemovalPage.previews.count(), equals(0)).andIfSo().otherwise(
      Click.on(AttachmentRemovalPage.close), Wait.until(AttachmentRemovalPage.dialogs.count(), equals(0)),
    ),
    Check.whether(AttachmentRemovalPage.ownedAttachments.count(), equals(0)).andIfSo().otherwise(
      Ensure.that(AttachmentRemovalPage.ownedAttachments.count(), equals(1)), Click.on(AttachmentRemovalPage.remove),
      Wait.until(AttachmentRemovalPage.attachments.count(), equals(0)),
    ),
    Check.whether(ChatInputValue(), equals('')).andIfSo().otherwise(
      Ensure.that(ChatInputValue(), equals(AttachmentRemovalDraft())), Clear.theValueOf(ChatPage.input),
    ),
    ConfirmAttachmentRemovalRestored(),
  ),
);

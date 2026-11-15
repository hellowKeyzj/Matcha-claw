import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait } from '@serenity-js/core';
import { Clear, Click, Enter, Text, isEnabled } from '@serenity-js/web';
import { ConfirmAttachmentRemovalRestored } from '../interactions/attachment-removal.interaction.js';
import { DropTextAttachment, ObserveTextAttachment, PasteTextAttachment, PrepareTextAttachment } from '../interactions/text-attachment.interaction.js';
import { AttachmentRemovalPage } from '../pages/attachment-removal.page.js';
import { ChatPage } from '../pages/chat.page.js';
import { TextAttachmentPage } from '../pages/text-attachment.page.js';
import { ChatInputValue } from '../questions/chat.question.js';
import { TextAttachmentDraft, TextAttachmentName, TextAttachmentRemoveName, TextAttachmentWasSaved } from '../questions/text-attachment.question.js';
import { EnterChat } from './chat.task.js';

export const StageOwnedTextAttachment = (method: 'drop' | 'paste' = 'drop') => Task.where(`#actor ${method === 'paste' ? 'pastes a UTF-8 text file mixed with plain text' : 'drops a UTF-8 text file'} without sending the existing multiline draft`,
  EnterChat(), PrepareTextAttachment(), Enter.theValue(TextAttachmentDraft()).into(ChatPage.input),
  method === 'paste' ? PasteTextAttachment() : DropTextAttachment(),
  Wait.until(TextAttachmentPage.owned(TextAttachmentRemoveName()).count(), equals(1)),
  Wait.until(TextAttachmentPage.loading(TextAttachmentRemoveName()).count(), equals(0)),
  Ensure.that(TextAttachmentPage.errors(TextAttachmentRemoveName()).count(), equals(0)),
  Ensure.that(Text.of(TextAttachmentPage.name(TextAttachmentRemoveName())), equals(TextAttachmentName())),
  Ensure.that(TextAttachmentPage.previews.count(), equals(0)), Ensure.that(AttachmentRemovalPage.attachments.count(), equals(1)),
  Wait.until(ChatPage.send, isEnabled()), ObserveTextAttachment('staged'),
);
export const RemoveOwnedTextAttachment = () => Task.where('#actor normally removes only the owned text attachment and retains the exact unsent draft',
  Click.on(TextAttachmentPage.remove(TextAttachmentRemoveName())),
  Wait.until(AttachmentRemovalPage.attachments.count(), equals(0)),
  Ensure.that(ChatInputValue(), equals(TextAttachmentDraft())), ObserveTextAttachment('removed'),
);
export const ClearOwnedTextAttachment = () => Task.where('#actor independently removes only their exact owned text chip without touching other attachments',
  Check.whether(TextAttachmentWasSaved(), equals(true)).andIfSo(
    Check.whether(TextAttachmentPage.owned(TextAttachmentRemoveName()).count(), equals(0)).andIfSo().otherwise(
      Ensure.that(TextAttachmentPage.owned(TextAttachmentRemoveName()).count(), equals(1)),
      Click.on(TextAttachmentPage.remove(TextAttachmentRemoveName())),
      Wait.until(TextAttachmentPage.owned(TextAttachmentRemoveName()).count(), equals(0)),
    ),
  ),
);
export const ClearOwnedTextAttachmentDraft = () => Task.where('#actor clears only their exact unsent text-attachment draft',
  Check.whether(TextAttachmentWasSaved(), equals(true)).andIfSo(
    Check.whether(ChatInputValue(), equals('')).andIfSo().otherwise(
      Ensure.that(ChatInputValue(), equals(TextAttachmentDraft())), Clear.theValueOf(ChatPage.input), Wait.until(ChatInputValue(), equals('')),
    ),
  ),
);
export const ConfirmTextAttachmentRestored = () => Task.where('#actor verifies exact original native files, composer and both peer catalogs after text attachment cleanup',
  Check.whether(TextAttachmentWasSaved(), equals(true)).andIfSo(ConfirmAttachmentRemovalRestored()),
);

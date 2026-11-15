import { test } from '../../fixtures/serenity.js';
import {
  ClearOwnedTextAttachment, ClearOwnedTextAttachmentDraft, ConfirmTextAttachmentRestored,
  RemoveOwnedTextAttachment, StageOwnedTextAttachment,
} from '../../tasks/text-attachment.task.js';

test('文本文件与文字混合粘贴经真实输入框仅暂存完整UTF-8文件，保留原多行草稿且正常移除只释放自有暂存', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(StageOwnedTextAttachment('paste'), RemoveOwnedTextAttachment());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ClearOwnedTextAttachment(), ClearOwnedTextAttachmentDraft(), ConfirmTextAttachmentRestored()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Mixed text attachment paste failed; original and each independent cleanup failure are retained');
});

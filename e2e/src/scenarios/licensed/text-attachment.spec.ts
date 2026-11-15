import { test } from '../../fixtures/serenity.js';
import {
  ClearOwnedTextAttachment, ClearOwnedTextAttachmentDraft, ConfirmTextAttachmentRestored,
  RemoveOwnedTextAttachment, StageOwnedTextAttachment,
} from '../../tasks/text-attachment.task.js';

test('文本附件经真实拖放保留完整UTF-8字节和未发送草稿，正常移除后只释放自有暂存且双运行时目录与默认模型不变', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(StageOwnedTextAttachment(), RemoveOwnedTextAttachment());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ClearOwnedTextAttachment(), ClearOwnedTextAttachmentDraft(), ConfirmTextAttachmentRestored()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Text attachment custody failed; original and each independent cleanup failure are retained');
});

import { test } from '../../fixtures/serenity.js';
import { OpenAttachmentRemoval, PreviewAndRemoveAttachment, RestoreAttachmentRemoval } from '../../tasks/attachment-removal.task.js';

test('未发送PNG拖入后真实解码预览，关闭和Escape归还焦点并保留草稿，移除后释放原生暂存且不改变双运行时会话', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenAttachmentRemoval(), PreviewAndRemoveAttachment(), RestoreAttachmentRemoval());
  } catch (error) { failures.push(error); }
  finally {
    try { await actor.attemptsTo(RestoreAttachmentRemoval()); } catch (error) { failures.push(error); }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Unsent attachment removal failed; original and cleanup errors are retained');
});

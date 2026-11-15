import { test } from '../../fixtures/serenity.js';
import { ReturnToAttachmentDraft, StageScopedAttachment, SwitchAttachmentScopes } from '../../tasks/attachment-scope.task.js';
import { RestorePeerDraftJourney } from '../../tasks/chat-drafts.task.js';
import { ClearOwnedTextAttachment, ClearOwnedTextAttachmentDraft, ConfirmTextAttachmentRestored } from '../../tasks/text-attachment.task.js';

test('独立附件离开Matcha草稿后释放原生暂存，不串到OpenClaw也不在返回时复活，原文字草稿和双运行时事实保留', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(StageScopedAttachment(), SwitchAttachmentScopes());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [
      ClearOwnedTextAttachment(), ReturnToAttachmentDraft(), ClearOwnedTextAttachmentDraft(),
      ConfirmTextAttachmentRestored(), RestorePeerDraftJourney(),
    ]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Attachment scope isolation failed; original and every independent cleanup failure are retained');
});

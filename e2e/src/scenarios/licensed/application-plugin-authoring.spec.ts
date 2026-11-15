import { test } from '../../fixtures/serenity.js';
import {
  ConfirmApplicationPluginDraftRestored, RestoreApplicationPluginDraft, RestoreApplicationPluginUi, StageApplicationPluginDraft,
} from '../../tasks/application-plugin.task.js';

test('应用目录让 Agent 制作只在同一个聊天草稿追加完整提示，不发送、不创建开发实例', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(StageApplicationPluginDraft());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreApplicationPluginDraft(), ConfirmApplicationPluginDraftRestored(), RestoreApplicationPluginUi()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Application authoring failed; original and independent restoration failures are retained');
});

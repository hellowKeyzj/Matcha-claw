import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { CancelWorkspaceFileDrag, CloseDraggedMainPreview, RestoreDraggedWorkspaceFullscreen } from '../../tasks/workspace-tab-drag.task.js';

test('全屏工作区把文件拖出主区落点再松手，保留原预览与阅读位置', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CancelWorkspaceFileDrag());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreDraggedWorkspaceFullscreen(), CloseDraggedMainPreview(), CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-tab-fullscreen-drag-cancel-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Cancelled workspace drag and independent cleanup failures are retained');
});

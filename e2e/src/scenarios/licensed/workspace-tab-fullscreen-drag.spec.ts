import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { CloseDraggedMainPreview, DragWorkspaceFileOutOfFullscreen, RestoreDraggedWorkspaceFullscreen } from '../../tasks/workspace-tab-drag.task.js';

test('全屏工作区拖动文件时保持布局，松手后才在主区显示原预览并恢复双区', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(DragWorkspaceFileOutOfFullscreen());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreDraggedWorkspaceFullscreen(), CloseDraggedMainPreview(), CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-tab-fullscreen-drag-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Fullscreen drag and independent cleanup failures are retained');
});

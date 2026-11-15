import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseDraggedMainPreview, DragWorkspaceFileIntoClosedSide, RevealDragWorkspaceForCleanup } from '../../tasks/workspace-tab-drag.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';

test('从主区拖动文件页签会自动展开已收起的侧栏，松手后才移动原预览', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(DragWorkspaceFileIntoClosedSide());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseDraggedMainPreview(), RevealDragWorkspaceForCleanup(), CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-tab-closed-side-drag-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Closed-side drag and independent cleanup failures are retained');
});

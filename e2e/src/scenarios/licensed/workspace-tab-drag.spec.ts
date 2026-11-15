import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { CloseDraggedMainPreview, DragWorkspaceFileAcrossPanes } from '../../tasks/workspace-tab-drag.task.js';

test('工作区用鼠标把已滚动的文件页签拖到主区再拖回，原预览不重建，焦点和阅读位置保留', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(DragWorkspaceFileAcrossPanes());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseDraggedMainPreview(), CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-tab-drag-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace tab drag and independent cleanup failures are retained');
});

import { test } from '../../fixtures/serenity.js';
import { CleanUpMatchaAgent, ConfirmMatchaLifecycleFacts, RestoreMatchaAgentManagement } from '../../tasks/matcha-agent-lifecycle.task.js';
import { CloseOwnedWorkspace, RestoreOwnedWorkspace } from '../../tasks/workspace-file.task.js';
import { PreviewWorkspaceVideo } from '../../tasks/workspace-video.task.js';

test('从独立 Matcha 工作区打开真实 WebM，可播放、暂停、跳到第二幕，关闭释放原视频', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(PreviewWorkspaceVideo());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseOwnedWorkspace(), CleanUpMatchaAgent(), RestoreMatchaAgentManagement(), RestoreOwnedWorkspace('workspace-video-ui'), ConfirmMatchaLifecycleFacts()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Workspace video preview and independent cleanup failures are retained');
});

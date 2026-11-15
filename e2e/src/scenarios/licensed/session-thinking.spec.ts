import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { LifecycleCatalogEntryCount, LifecycleSessionDeleted } from '../../questions/session-lifecycle.question.js';
import { RestorePeerDraftJourney } from '../../tasks/chat-drafts.task.js';
import { DismissSessionManagementPopup } from '../../tasks/session-management.task.js';
import {
  CreateLifecycleSession, DeleteLifecycleSession, OpenLifecycleSession, ReloadLifecycleCatalog, RenameLifecycleSession, RestoreLifecycleSession,
} from '../../tasks/session-lifecycle.task.js';
import {
  DismissSessionThinkingMenu, PrepareOwnedSessionThinking, SelectOwnedSessionThinking, VerifyReloadedSessionThinking,
} from '../../tasks/session-thinking.task.js';

test('OpenClaw 独占会话经真实键盘滑杆保存两种思考强度，菜单重开与Renderer重载后原生值保留且不发送', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      CreateLifecycleSession(), ReloadLifecycleCatalog(), RenameLifecycleSession(), OpenLifecycleSession(),
      PrepareOwnedSessionThinking(), SelectOwnedSessionThinking('first'),
      ReloadLifecycleCatalog(), OpenLifecycleSession(), VerifyReloadedSessionThinking('first'),
      SelectOwnedSessionThinking('second'), ReloadLifecycleCatalog(), OpenLifecycleSession(), VerifyReloadedSessionThinking('second'),
      DeleteLifecycleSession(), Ensure.that(LifecycleSessionDeleted(), equals(true)),
      ReloadLifecycleCatalog(), Ensure.that(LifecycleCatalogEntryCount(), equals(0)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissSessionThinkingMenu(), DismissSessionManagementPopup(), RestoreLifecycleSession(), RestorePeerDraftJourney()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Session thinking persistence failed; original and every independent cleanup failure are retained');
});

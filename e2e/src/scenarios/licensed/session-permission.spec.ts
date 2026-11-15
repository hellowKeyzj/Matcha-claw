import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { LifecycleCatalogEntryCount, LifecycleSessionDeleted } from '../../questions/session-lifecycle.question.js';
import { RestorePeerDraftJourney } from '../../tasks/chat-drafts.task.js';
import { DismissSessionManagementPopup } from '../../tasks/session-management.task.js';
import {
  CreateLifecycleSession, DeleteLifecycleSession, OpenLifecycleSession, ReloadLifecycleCatalog, RenameLifecycleSession, RestoreLifecycleSession,
} from '../../tasks/session-lifecycle.task.js';
import {
  DismissSessionPermissionMenu, PrepareOwnedSessionPermission, SelectOwnedSessionPermission, VerifyReloadedSessionPermission,
} from '../../tasks/session-permission.task.js';

test('OpenClaw 独占会话从继承默认切为只读再恢复继承，菜单重开与Renderer重载保留原生权限且不发送或修改全局策略', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      CreateLifecycleSession(), ReloadLifecycleCatalog(), RenameLifecycleSession(), OpenLifecycleSession(), PrepareOwnedSessionPermission(),
      SelectOwnedSessionPermission('read-only'), ReloadLifecycleCatalog(), OpenLifecycleSession(), VerifyReloadedSessionPermission('read-only'),
      SelectOwnedSessionPermission('inherit'), ReloadLifecycleCatalog(), OpenLifecycleSession(), VerifyReloadedSessionPermission('inherit'),
      DeleteLifecycleSession(), Ensure.that(LifecycleSessionDeleted(), equals(true)),
      ReloadLifecycleCatalog(), Ensure.that(LifecycleCatalogEntryCount(), equals(0)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissSessionPermissionMenu(), DismissSessionManagementPopup(), RestoreLifecycleSession(), RestorePeerDraftJourney()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Session permission persistence failed; original and every independent cleanup failure are retained');
});

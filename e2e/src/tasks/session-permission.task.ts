import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait } from '@serenity-js/core';
import { Click, Press, isActive, isEnabled } from '@serenity-js/web';
import { ObserveSessionPermission, PrepareSessionPermission, PrepareSessionPermissionSelection } from '../interactions/session-permission.interaction.js';
import { ChatPermissionsPage } from '../pages/chat-permissions.page.js';

const OpenSessionPermissionMenu = () => Task.where('#actor opens the usable permission picker of only its owned native session',
  Wait.upTo(Duration.ofSeconds(8)).until(ChatPermissionsPage.picker, isEnabled()), Click.on(ChatPermissionsPage.picker),
  Wait.until(ChatPermissionsPage.menus.count(), equals(1)), Ensure.that(ChatPermissionsPage.checked.count(), equals(1)),
  Ensure.that(ChatPermissionsPage.statuses.count(), equals(0)),
);
export const DismissSessionPermissionMenu = () => Task.where('#actor dismisses only its permission menu without another selection',
  Check.whether(ChatPermissionsPage.menus.count(), equals(0)).andIfSo().otherwise(
    Press.the('Escape'), Wait.until(ChatPermissionsPage.menus.count(), equals(0)), Wait.until(ChatPermissionsPage.picker, isActive()),
  ),
);
export const PrepareOwnedSessionPermission = () => Task.where('#actor confirms the new session inherits its real native default and leaves shared policy untouched',
  PrepareSessionPermission(), OpenSessionPermissionMenu(), ObserveSessionPermission('native', 'initial'), DismissSessionPermissionMenu(),
);
export const SelectOwnedSessionPermission = (selection: 'read-only' | 'inherit') => Task.where(`#actor selects ${selection} once through the actual menu and verifies native persistence after reopening`,
  OpenSessionPermissionMenu(), Ensure.that(selection === 'read-only' ? ChatPermissionsPage.readOnly : ChatPermissionsPage.inherited, isEnabled()),
  PrepareSessionPermissionSelection(selection), Click.on(selection === 'read-only' ? ChatPermissionsPage.readOnly : ChatPermissionsPage.inherited),
  Wait.until(ChatPermissionsPage.menus.count(), equals(0)), OpenSessionPermissionMenu(),
  ObserveSessionPermission(selection, 'reopened'), DismissSessionPermissionMenu(),
);
export const VerifyReloadedSessionPermission = (selection: 'read-only' | 'inherit') => Task.where(`#actor verifies ${selection} survived a Renderer reload for the same native identity`,
  OpenSessionPermissionMenu(), ObserveSessionPermission(selection, 'reloaded'), DismissSessionPermissionMenu(),
);

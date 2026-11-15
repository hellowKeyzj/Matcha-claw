import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait, notes } from '@serenity-js/core';
import { Click, Hover, Navigate, Press, isActive, isEnabled, isVisible } from '@serenity-js/web';
import { ObserveChatPermissions, RememberChatPermissions, RestoreChatPermissions } from '../interactions/chat-permissions.interaction.js';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';
import { ChatModelPage } from '../pages/chat-model.page.js';
import { ChatPermissionsPage } from '../pages/chat-permissions.page.js';
import { ChatModelAgentIsActive } from '../questions/chat-model.question.js';
import { ChatPermissionExpanded, ChatPermissionLabel, ChatPermissionOriginalLabel, ChatPermissionsSidebarWasVisible, ChatPermissionsWereSaved } from '../questions/chat-permissions.question.js';
import { EnterChat } from './chat.task.js';

const OpenPermissionMenu = (count: number) => Task.where('#actor opens the usable permission menu without applying a selection',
  Click.on(ChatPermissionsPage.picker), Wait.until(ChatPermissionsPage.menus.count(), equals(1)),
  Wait.until(ChatPermissionsPage.options.count(), equals(count)), Ensure.that(ChatPermissionsPage.checked.count(), equals(0)),
  Ensure.that(ChatPermissionsPage.statuses.count(), equals(0)), Ensure.that(ChatPermissionExpanded(), equals('true')),
);
const CancelPermissionMenu = () => Task.where('#actor cancels with Escape and keeps the exact original permission label',
  Press.the('Escape'), Wait.until(ChatPermissionsPage.menus.count(), equals(0)),
  Wait.until(ChatPermissionsPage.picker, isActive()), Ensure.that(ChatPermissionExpanded(), equals('false')),
  Ensure.that(ChatPermissionLabel(), equals(ChatPermissionOriginalLabel())),
);
const BrowsePermissionMenu = (runtime: 'openclaw' | 'matcha-agent') => Task.where(`#actor browses ${runtime} native permission modes with keyboard focus and cancels without selection`,
  Hover.over(ChatModelPage.agent(runtime === 'openclaw' ? 'OpenClaw' : 'Matcha Agent', runtime === 'openclaw' ? 'main' : 'Matcha')),
  Click.on(ChatModelPage.newDraft(runtime === 'openclaw' ? 'OpenClaw' : 'Matcha Agent', runtime === 'openclaw' ? 'main' : 'Matcha')),
  Wait.until(ChatModelAgentIsActive(runtime === 'openclaw' ? 'OpenClaw' : 'Matcha Agent', runtime === 'openclaw' ? 'main' : 'Matcha'), equals(true)),
  Wait.until(ChatPermissionsPage.picker, isEnabled()), notes().set('chatPermissionLabel', ChatPermissionLabel()),
  OpenPermissionMenu(runtime === 'openclaw' ? 5 : 6), ObserveChatPermissions(runtime),
  Press.the('Home'), Wait.until(ChatPermissionsPage.first, isActive()),
  Press.the('End'), Wait.until(ChatPermissionsPage.last, isActive()), Ensure.that(ChatPermissionsPage.checked.count(), equals(0)),
  CancelPermissionMenu(), OpenPermissionMenu(runtime === 'openclaw' ? 5 : 6), ObserveChatPermissions(runtime, true), CancelPermissionMenu(),
);

export const OpenChatPermissionsJourney = () => Task.where('#actor captures the original Chat before opening peer permission menus',
  EnterChat(), notes().set('chatPermissionsSidebarVisible', ChatLayoutPage.sessions.isVisible()), RememberChatPermissions(),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
);
export const BrowsePeerPermissionMenus = () => Task.where('#actor checks both peer permission vocabularies before and after a real Renderer reload',
  BrowsePermissionMenu('openclaw'), BrowsePermissionMenu('matcha-agent'), Navigate.reloadPage(), EnterChat(),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
  BrowsePermissionMenu('openclaw'), BrowsePermissionMenu('matcha-agent'),
);
export const RestoreChatPermissionsUi = () => Task.where('#actor cancels any open permission menu and restores the original draft and sidebar without writing policy',
  Check.whether(ChatPermissionsWereSaved(), equals(true)).andIfSo(
    Check.whether(ChatPermissionsPage.menus.count(), equals(0)).andIfSo().otherwise(Press.the('Escape'), Wait.until(ChatPermissionsPage.menus.count(), equals(0))),
    RestoreChatPermissions(),
    Check.whether(ChatPermissionsSidebarWasVisible(), equals(false)).andIfSo(
      Check.whether(ChatLayoutPage.collapseSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.collapseSessions)),
    ),
  ),
);

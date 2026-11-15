import { notes } from '@serenity-js/core';
import { Attribute } from '@serenity-js/web';
import { ChatPermissionsPage } from '../pages/chat-permissions.page.js';

export const ChatPermissionsWereSaved = () => notes().has('chatPermissionsSaved');
export const ChatPermissionsSidebarWasVisible = () => notes<{ chatPermissionsSidebarVisible: boolean }>().get('chatPermissionsSidebarVisible');
export const ChatPermissionLabel = () => Attribute.called('aria-label').of(ChatPermissionsPage.picker);
export const ChatPermissionOriginalLabel = () => notes<{ chatPermissionLabel: string }>().get('chatPermissionLabel');
export const ChatPermissionExpanded = () => Attribute.called('aria-expanded').of(ChatPermissionsPage.picker);

import { notes } from '@serenity-js/core';
import { Attribute } from '@serenity-js/web';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';

type LayoutNotes = {
  chatLayoutBaseline: { sidebarVisible: boolean; panelOpen: boolean };
  chatLayoutDrag: { expanded: boolean; returned: boolean; originalComposer: boolean; preferenceUnchanged: boolean; mainAtLeast360: boolean };
  chatLayoutRestored: boolean;
  sessionsResizeOriginal: { width: number; max: number; reloadWidth: number };
  sessionsVisibilityOriginal: { visible: boolean };
};

export const ChatLayoutWasSaved = () => notes<LayoutNotes>().has('chatLayoutBaseline');
export const ChatLayoutBaseline = () => notes<LayoutNotes>().get('chatLayoutBaseline');
export const ChatLayoutDragResult = () => notes<LayoutNotes>().get('chatLayoutDrag');
export const ChatLayoutRestored = () => notes<LayoutNotes>().get('chatLayoutRestored');
export const ChatSessionsAreVisible = () => ChatLayoutPage.sessions.isVisible();
export const SessionsResizeWasSaved = () => notes<LayoutNotes>().has('sessionsResizeOriginal');
export const OriginalSessionsWidth = () => notes<LayoutNotes>().get('sessionsResizeOriginal');
export const SessionsVisibilityWasSaved = () => notes<LayoutNotes>().has('sessionsVisibilityOriginal');
export const OriginalSessionsVisibility = () => notes<LayoutNotes>().get('sessionsVisibilityOriginal').visible;
export const SessionsToggleExpanded = (visible: boolean) => Attribute.called('aria-expanded').of(visible ? ChatLayoutPage.collapseSessions : ChatLayoutPage.expandSessions);
export const SessionsWidth = () => Attribute.called('aria-valuenow').of(ChatLayoutPage.sessionsResizer).as(Number);

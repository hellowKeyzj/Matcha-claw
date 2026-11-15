import { Check, Task, Wait } from '@serenity-js/core';
import { equals } from '@serenity-js/assertions';
import { Click, Navigate, Press, isActive, isVisible } from '@serenity-js/web';
import {
  ConfirmChatLayoutRestored, ConfirmSessionListRestored, ConfirmSessionsWidthRestored, DragChatWorkspaceOutAndBack, NarrowChatWorkspace, ObserveSessionsResize,
  ObserveSessionsVisibility, ReleaseChatLayout, RememberChatLayout, RememberSessionsResize, RememberSessionsVisibility,
  RestoreChatWorkspaceWidth, RestoreSessionsDividerWidth, RestoreOriginalSessionsDraft, WidenChatWorkspace,
} from '../interactions/chat-layout.interaction.js';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';
import { ChatPage } from '../pages/chat.page.js';
import {
  ChatLayoutBaseline, ChatLayoutWasSaved, ChatSessionsAreVisible, OriginalSessionsVisibility, OriginalSessionsWidth,
  SessionsResizeWasSaved, SessionsToggleExpanded, SessionsVisibilityWasSaved, SessionsWidth,
} from '../questions/chat-layout.question.js';
import { ChatModelIsReady } from '../questions/chat-model.question.js';
import { EnterChat } from './chat.task.js';

const OpenLayoutWorkspace = () => Task.where('#actor opens the ordinary right workspace through its visible control',
  Check.whether(ChatLayoutPage.hideWorkspace, isVisible()).andIfSo().otherwise(Click.on(ChatLayoutPage.openWorkspace)),
  Wait.until(ChatLayoutPage.hideWorkspace, isVisible()),
  Wait.until(ChatLayoutPage.resizers.count(), equals(1)),
);

export const OpenChatLayout = () => Task.where('#actor enters complete Chat and records its original layout before resizing',
  EnterChat(),
  RememberChatLayout(),
  OpenLayoutWorkspace(),
  NarrowChatWorkspace(),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
  Wait.until(ChatSessionsAreVisible(), equals(true)),
);

export const ExerciseChatAutoCollapse = () => Task.where('#actor keeps the same pointer gesture while widening and narrowing the workspace',
  DragChatWorkspaceOutAndBack(false),
);

export const ExerciseManualChatCollapse = () => Task.where('#actor manually collapses the list and verifies that widening and narrowing never expands it',
  Click.on(ChatLayoutPage.collapseSessions),
  Wait.until(ChatSessionsAreVisible(), equals(false)),
  DragChatWorkspaceOutAndBack(true),
);

export const CloseAutoCollapsedWorkspace = () => Task.where('#actor closes a wide workspace and sees the temporarily hidden sessions return',
  Click.on(ChatLayoutPage.expandSessions),
  Wait.until(ChatSessionsAreVisible(), equals(true)),
  WidenChatWorkspace(),
  Wait.until(ChatSessionsAreVisible(), equals(false)),
  Click.on(ChatLayoutPage.hideWorkspace),
  Wait.until(ChatLayoutPage.resizers.count(), equals(0)),
  Wait.until(ChatSessionsAreVisible(), equals(true)),
);

export const ReleaseChatLayoutResources = () => Task.where('#actor releases the original composer observation', ReleaseChatLayout());

export const RestoreChatLayout = () => Task.where('#actor restores the original workspace width and manual sidebar preference without altering conversations',
  Check.whether(ChatLayoutWasSaved(), equals(true)).andIfSo(
    OpenLayoutWorkspace(),
    NarrowChatWorkspace(),
    Check.whether(ChatLayoutBaseline().sidebarVisible, equals(true)).andIfSo(
      Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
    ).otherwise(
      Check.whether(ChatLayoutPage.collapseSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.collapseSessions)),
    ),
    RestoreChatWorkspaceWidth(),
    Check.whether(ChatLayoutBaseline().panelOpen, equals(false)).andIfSo(
      Click.on(ChatLayoutPage.hideWorkspace),
      Wait.until(ChatLayoutPage.resizers.count(), equals(0)),
    ),
    ConfirmChatLayoutRestored(),
  ),
);

const ResizeSessionsWithKey = (key: 'Home' | 'End' | 'ArrowLeft' | 'ArrowRight', phase: string, expected: Parameters<typeof ObserveSessionsResize>[1]) =>
  Task.where(`#actor uses ${key} to resize the session list`,
    Press.the(key), Wait.until(SessionsWidth(), equals(expected)), ObserveSessionsResize(phase, expected),
  );

const MoveFocusToSessionsDivider = () => Task.where('#actor reaches the session-list divider using the real Tab order',
  Click.on(ChatPage.input), Wait.until(ChatPage.input, isActive()),
  ...Array.from({ length: 12 }, () => Check.whether(ChatLayoutPage.sessionsResizer, isActive()).andIfSo().otherwise(Press.the('Shift+Tab'))),
  Wait.until(ChatLayoutPage.sessionsResizer, isActive()),
  ObserveSessionsResize('tab-reached', OriginalSessionsWidth().width),
);

export const ResizeSessionsWithKeyboard = () => Task.where('#actor adjusts the session list with the keyboard and retains the original Chat',
  EnterChat(), Wait.until(ChatModelIsReady(), equals(true)), RememberSessionsResize(),
  Wait.until(ChatLayoutPage.sessionsResizer, isVisible()), MoveFocusToSessionsDivider(),
  Press.the('Home'), Wait.until(SessionsWidth(), equals(200)),
  Wait.until(ChatLayoutPage.sessionsResizer, isActive()), ObserveSessionsResize('minimum', 200),
  ResizeSessionsWithKey('ArrowLeft', 'minimum-clamped', 200),
  ResizeSessionsWithKey('ArrowRight', 'wider', 216),
  ResizeSessionsWithKey('End', 'maximum', OriginalSessionsWidth().max),
  ResizeSessionsWithKey('ArrowRight', 'maximum-clamped', OriginalSessionsWidth().max),
  ResizeSessionsWithKey('ArrowLeft', 'narrower', OriginalSessionsWidth().max.as(width => width - 16)),
);

export const ReloadSavedSessionsWidth = () => Task.where('#actor reloads the same Renderer and sees the newly saved session-list width without adjusting it again',
  Press.the('Home'), Wait.until(SessionsWidth(), equals(200)),
  Press.the('ArrowRight'), Wait.until(SessionsWidth(), equals(216)),
  Check.whether(OriginalSessionsWidth().reloadWidth, equals(232)).andIfSo(
    Press.the('ArrowRight'), Wait.until(SessionsWidth(), equals(232)),
  ),
  ObserveSessionsResize('before-reload', OriginalSessionsWidth().reloadWidth),
  Navigate.reloadPage(), EnterChat(), Wait.until(ChatModelIsReady(), equals(true)),
  Wait.until(ChatLayoutPage.sessionsResizer, isVisible()),
  ObserveSessionsResize('reloaded', OriginalSessionsWidth().reloadWidth),
);

const RestoreSessionsWidth = () => Task.where('#actor returns the session list to its original width through the divider',
  Wait.until(ChatLayoutPage.sessionsResizer, isVisible()),
  Check.whether(SessionsWidth(), equals(OriginalSessionsWidth().width)).andIfSo().otherwise(
    RestoreSessionsDividerWidth(OriginalSessionsWidth().width), Wait.until(SessionsWidth(), equals(OriginalSessionsWidth().width)),
  ),
);

export const RestoreSessionsKeyboardLayout = () => Task.where('#actor restores the original session-list width',
  Check.whether(SessionsResizeWasSaved(), equals(true)).andIfSo(
    Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
    RestoreSessionsWidth(), ConfirmSessionsWidthRestored(),
  ),
);

export const RestoreSessionsKeyboardDraft = () => Task.where('#actor restores the empty draft after checking the restored width',
  Check.whether(SessionsResizeWasSaved(), equals(true)).andIfSo(RestoreOriginalSessionsDraft()),
);

export const ConfirmSessionsKeyboardLayout = () => Task.where('#actor verifies that only the intended local width changed and was restored',
  Check.whether(SessionsResizeWasSaved(), equals(true)).andIfSo(ConfirmSessionListRestored()),
);

const SetSessionsVisibility = (visible: boolean) => Task.where(`#actor ${visible ? 'expands' : 'collapses'} the list through the title-bar button when needed`,
  Check.whether(ChatSessionsAreVisible(), equals(!visible)).andIfSo(Click.on(visible ? ChatLayoutPage.expandSessions : ChatLayoutPage.collapseSessions)),
  Wait.until(SessionsToggleExpanded(visible), equals(String(visible))),
  Wait.until(ChatSessionsAreVisible(), equals(visible)),
);

export const ReloadCollapsedSessions = () => Task.where('#actor manually collapses the list, reloads Chat, and reopens the list at its original width',
  EnterChat(), Wait.until(ChatModelIsReady(), equals(true)), RememberSessionsVisibility(),
  SetSessionsVisibility(true), SetSessionsVisibility(false), ObserveSessionsVisibility('collapsed', false),
  Navigate.reloadPage(), EnterChat(), Wait.until(ChatModelIsReady(), equals(true)),
  Wait.until(SessionsToggleExpanded(false), equals('false')),
  ObserveSessionsVisibility('reloaded-collapsed', false),
  SetSessionsVisibility(true), ObserveSessionsVisibility('reexpanded', true),
);

export const RestoreSessionsVisibilityDraft = () => Task.where('#actor makes the sidebar available and restores the original empty draft',
  Check.whether(SessionsVisibilityWasSaved(), equals(true)).andIfSo(SetSessionsVisibility(true), RestoreOriginalSessionsDraft()),
);

export const RestoreSessionsVisibility = () => Task.where('#actor restores the original manual sidebar preference',
  Check.whether(SessionsVisibilityWasSaved(), equals(true)).andIfSo(
    Check.whether(OriginalSessionsVisibility(), equals(true)).andIfSo(SetSessionsVisibility(true)).otherwise(SetSessionsVisibility(false)),
  ),
);

export const ConfirmSessionsVisibilityRestored = () => Task.where('#actor checks the original sidebar, draft and native facts after the visibility journey',
  Check.whether(SessionsVisibilityWasSaved(), equals(true)).andIfSo(ConfirmSessionListRestored()),
);

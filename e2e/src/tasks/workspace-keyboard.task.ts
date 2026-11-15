import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Press, isActive, isVisible } from '@serenity-js/web';
import { ObserveWorkspaceApplication } from '../interactions/workspace-tabs.interaction.js';
import { ChatPage } from '../pages/chat.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { ChatInputValue, UserMessageCount } from '../questions/chat.question.js';
import { OwnedMainTabCount, OwnedMainTabIsActive, OwnedSideTabCount, OwnedWorkspaceTab, WorkspaceChatTabIsSelected, WorkspaceKeyboardDraft, WorkspaceKeyboardDraftWasSaved } from '../questions/workspace-tabs.question.js';

const CheckKeyboardSelection = (selected: 'chat' | 'application') => Task.where(`#actor verifies keyboard focus and selection on ${selected}, with the original application state retained`,
  Wait.until(WorkspaceChatTabIsSelected(), equals(selected === 'chat' ? 'true' : 'false')),
  Ensure.that(OwnedMainTabIsActive(), equals(selected === 'application' ? 'true' : 'false')),
  Ensure.that(selected === 'chat' ? WorkspaceTabsPage.chatTab : WorkspaceTabsPage.mainTab(OwnedWorkspaceTab()), isActive()),
  Ensure.that(WorkspaceTabsPage.mainTabItems.count(), equals(2)),
  ObserveWorkspaceApplication('main'),
  Check.whether(selected, equals('chat')).andIfSo(
    Wait.until(ChatPage.input, isVisible()), Ensure.that(ChatInputValue(), equals(WorkspaceKeyboardDraft())),
    Ensure.that(UserMessageCount(), equals(notes<{ workspaceKeyboardMessages: number }>().get('workspaceKeyboardMessages'))),
  ),
);

export const CycleWorkspaceTabsWithKeyboard = () => Task.where('#actor retains an unsent multiline draft while Home, End and arrow keys cycle between Chat and the application',
  Wait.until(ChatPage.input, isVisible()), Ensure.that(ChatInputValue(), equals('')),
  notes().set('workspaceKeyboardMessages', UserMessageCount()), notes().set('workspaceKeyboardDraftSaved', true),
  Enter.theValue(WorkspaceKeyboardDraft()).into(ChatPage.input),
  Ensure.that(ChatInputValue(), equals(WorkspaceKeyboardDraft())),
  Click.on(WorkspaceTabsPage.sideTab(OwnedWorkspaceTab())), Press.the('Alt', 'Shift', 'ArrowLeft'),
  Wait.until(OwnedMainTabCount(), equals(1)), Ensure.that(OwnedSideTabCount(), equals(0)), CheckKeyboardSelection('application'),
  Press.the('Home'), CheckKeyboardSelection('chat'),
  Press.the('End'), CheckKeyboardSelection('application'),
  Press.the('ArrowRight'), CheckKeyboardSelection('chat'),
  Press.the('ArrowLeft'), CheckKeyboardSelection('application'),
  Press.the('ArrowLeft'), CheckKeyboardSelection('chat'),
  Press.the('ArrowRight'), CheckKeyboardSelection('application'),
  Press.the('Home'), CheckKeyboardSelection('chat'),
);

export const RestoreWorkspaceKeyboardDraft = () => Task.where('#actor clears only their exact owned draft and retains the original user message count',
  Check.whether(WorkspaceKeyboardDraftWasSaved(), equals(true)).andIfSo(
    Click.on(WorkspaceTabsPage.chatTab), Wait.until(ChatPage.input, isVisible()),
    Check.whether(ChatInputValue(), equals('')).andIfSo().otherwise(
      Ensure.that(ChatInputValue(), equals(WorkspaceKeyboardDraft())), Clear.theValueOf(ChatPage.input),
    ),
    Ensure.that(ChatInputValue(), equals('')),
    Ensure.that(UserMessageCount(), equals(notes<{ workspaceKeyboardMessages: number }>().get('workspaceKeyboardMessages'))),
  ),
);

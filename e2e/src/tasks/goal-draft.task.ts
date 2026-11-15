import { Ensure, equals, matches, not } from '@serenity-js/assertions';
import { Check, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Hover, Press, isActive, isEnabled, isVisible } from '@serenity-js/web';
import { ObserveGoalDraft, RememberGoalDraft, RestoreGoalDraftUi } from '../interactions/goal-draft.interaction.js';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';
import { ChatModelPage } from '../pages/chat-model.page.js';
import { ChatPage } from '../pages/chat.page.js';
import { GoalDraftPage } from '../pages/goal-draft.page.js';
import { ChatModelAgentIsActive } from '../questions/chat-model.question.js';
import { ChatInputValue } from '../questions/chat.question.js';
import { GoalDraftOriginalPlaceholder, GoalDraftPlaceholder, GoalDraftSidebarWasVisible, GoalDraftText, GoalDraftWasOpened, GoalDraftWasSaved } from '../questions/goal-draft.question.js';
import { EnterChat } from './chat.task.js';

const OpenGoalMenu = () => Task.where('#actor opens the real Goal action without submitting it',
  Click.on(GoalDraftPage.more), Wait.until(GoalDraftPage.menus.count(), equals(1)),
  Ensure.that(GoalDraftPage.setGoalItems.count(), equals(1)),
);
const CheckGoalMode = () => Task.where('#actor sees editable Goal draft mode with its localized placeholder',
  Wait.until(GoalDraftPage.modes.count(), equals(1)), Ensure.that(GoalDraftPage.cancel, isEnabled()),
  Ensure.that(GoalDraftPlaceholder(), matches(/^(输入目标正文，Enter 提交，Shift\+Enter 换行|Describe the goal, Enter to submit, Shift\+Enter for a newline|目標を入力、Enter で送信、Shift\+Enter で改行|Опишите цель, Enter — отправить, Shift\+Enter — новая строка)$/)),
);
const CancelGoalMode = () => Task.where('#actor cancels only Goal mode and keeps the exact composer text',
  Click.on(GoalDraftPage.cancel), Wait.until(GoalDraftPage.modes.count(), equals(0)),
  Ensure.that(GoalDraftPlaceholder(), equals(GoalDraftOriginalPlaceholder())),
);

export const OpenGoalDraftJourney = () => Task.where('#actor captures an empty Chat and opens an empty OpenClaw main draft',
  EnterChat(), notes().set('goalDraftSidebarVisible', ChatLayoutPage.sessions.isVisible()),
  Ensure.that(GoalDraftPage.modes.count(), equals(0)), RememberGoalDraft(),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
  Hover.over(ChatModelPage.agent('OpenClaw', 'main')), Wait.until(ChatModelPage.newDraft('OpenClaw', 'main'), isEnabled()),
  Click.on(ChatModelPage.newDraft('OpenClaw', 'main')), Wait.until(ChatModelAgentIsActive('OpenClaw', 'main'), equals(true)),
  Ensure.that(ChatInputValue(), equals('')), Ensure.that(GoalDraftPage.modes.count(), equals(0)),
  notes().set('goalDraftOriginalPlaceholder', GoalDraftPlaceholder()), notes().set('goalDraftOpened', true), ObserveGoalDraft('', false),
);
export const EnterAndCancelGoalFromMenu = () => Task.where('#actor starts Goal mode from the menu, sees blank send disabled and cancels without losing its draft',
  OpenGoalMenu(), Ensure.that(GoalDraftPage.setGoal, isEnabled()), Click.on(GoalDraftPage.setGoal),
  Wait.until(GoalDraftPage.menus.count(), equals(0)), CheckGoalMode(), Wait.until(ChatPage.input, isActive()),
  Ensure.that(ChatPage.send, not(isEnabled())), ObserveGoalDraft('', true),
  Enter.theValue(GoalDraftText()).into(ChatPage.input), Ensure.that(ChatPage.send, isEnabled()), ObserveGoalDraft(GoalDraftText(), true),
  OpenGoalMenu(), Ensure.that(GoalDraftPage.setGoal, not(isEnabled())), Press.the('Escape'), Wait.until(GoalDraftPage.menus.count(), equals(0)),
  CancelGoalMode(), ObserveGoalDraft(GoalDraftText(), false),
  OpenGoalMenu(), Ensure.that(GoalDraftPage.setGoal, isEnabled()), Click.on(GoalDraftPage.setGoal),
  Wait.until(GoalDraftPage.menus.count(), equals(0)), CheckGoalMode(), Ensure.that(ChatInputValue(), equals(GoalDraftText())),
  CancelGoalMode(), ObserveGoalDraft(GoalDraftText(), false), Clear.theValueOf(ChatPage.input),
);
export const EnterAndCancelGoalFromSlash = () => Task.where('#actor selects slash Goal with keyboard Enter without sending, then cancels with the unchanged text',
  Enter.theValue('/goal').into(ChatPage.input), Wait.until(GoalDraftPage.listboxes.count(), equals(1)),
  Wait.until(GoalDraftPage.goalOptions.count(), equals(1)), Ensure.that(GoalDraftPage.selectedGoal, isVisible()), Wait.until(ChatPage.input, isActive()),
  Press.the('Enter'), Wait.until(GoalDraftPage.listboxes.count(), equals(0)), CheckGoalMode(), Ensure.that(ChatInputValue(), equals('')),
  Wait.until(ChatPage.input, isActive()), Ensure.that(ChatPage.send, not(isEnabled())), ObserveGoalDraft('', true),
  Enter.theValue(GoalDraftText()).into(ChatPage.input), CancelGoalMode(), ObserveGoalDraft(GoalDraftText(), false),
  Enter.theValue('/goal').into(ChatPage.input), Wait.until(GoalDraftPage.listboxes.count(), equals(1)),
  Press.the('Escape'), Wait.until(GoalDraftPage.listboxes.count(), equals(0)),
  Ensure.that(GoalDraftPage.modes.count(), equals(0)), Ensure.that(ChatInputValue(), equals('/goal')), ObserveGoalDraft('/goal', false),
);
export const ClearOwnedGoalDraft = () => Task.where('#actor cancels the owned popups and Goal mode and clears only exact owned text',
  Check.whether(GoalDraftWasOpened(), equals(true)).andIfSo(
    Check.whether(GoalDraftPage.menus.count(), equals(0)).andIfSo().otherwise(Press.the('Escape'), Wait.until(GoalDraftPage.menus.count(), equals(0))),
    Check.whether(GoalDraftPage.listboxes.count(), equals(0)).andIfSo().otherwise(Press.the('Escape'), Wait.until(GoalDraftPage.listboxes.count(), equals(0))),
    Check.whether(GoalDraftPage.modes.count(), equals(0)).andIfSo().otherwise(CancelGoalMode()),
    Check.whether(ChatInputValue(), equals('')).andIfSo().otherwise(
      Check.whether(ChatInputValue(), equals('/goal')).andIfSo().otherwise(Ensure.that(ChatInputValue(), equals(GoalDraftText()))),
      Clear.theValueOf(ChatPage.input), Wait.until(ChatInputValue(), equals('')),
    ),
    ObserveGoalDraft('', false),
  ),
);
export const RestoreGoalDraftJourney = () => Task.where('#actor restores the original empty Agent draft and native facts',
  Check.whether(GoalDraftWasSaved(), equals(true)).andIfSo(RestoreGoalDraftUi()),
);
export const RestoreGoalDraftSidebar = () => Task.where('#actor restores the original session sidebar visibility independently of draft cleanup',
  Check.whether(GoalDraftWasSaved(), equals(true)).andIfSo(
    Check.whether(GoalDraftSidebarWasVisible(), equals(false)).andIfSo(
      Check.whether(ChatLayoutPage.collapseSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.collapseSessions)),
    ),
    Wait.until(ChatLayoutPage.sessions.isVisible(), equals(GoalDraftSidebarWasVisible())),
  ),
);

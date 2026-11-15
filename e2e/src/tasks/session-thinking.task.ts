import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait } from '@serenity-js/core';
import { Click, Press, isActive } from '@serenity-js/web';
import { ObserveSessionThinking, PrepareSessionThinking, PrepareSessionThinkingSelection } from '../interactions/session-thinking.interaction.js';
import { ChatModelPage } from '../pages/chat-model.page.js';
import { ThinkingDraftsPage } from '../pages/thinking-drafts.page.js';
import { ChatModelBusy, ChatModelLabel } from '../questions/chat-model.question.js';
import { SessionThinkingIndex, SessionThinkingKey } from '../questions/session-thinking.question.js';
import { ThinkingDraftSliderDisabled, ThinkingDraftSliderValue } from '../questions/thinking-drafts.question.js';

const OpenSessionThinkingMenu = () => Task.where('#actor opens only the owned session model menu and waits for usable native effort without changing the model',
  Wait.until(ChatModelBusy(), equals(false)), Ensure.that(ChatModelLabel(), equals('personal/gpt-6-luna')),
  Click.on(ChatModelPage.picker), Wait.until(ChatModelPage.dialogs.count(), equals(1)),
  Wait.until(ThinkingDraftsPage.sliders.count(), equals(1)), Wait.until(ThinkingDraftSliderDisabled(), equals('false')),
);
export const DismissSessionThinkingMenu = () => Task.where('#actor closes its model menu only after native effort submission settles',
  Check.whether(ChatModelPage.dialogs.count(), equals(0)).andIfSo().otherwise(
    Wait.upTo(Duration.ofSeconds(8)).until(ThinkingDraftSliderDisabled(), equals('false')),
    Press.the('Escape'), Wait.until(ChatModelPage.dialogs.count(), equals(0)), Wait.until(ChatModelPage.picker, isActive()),
  ),
);
export const PrepareOwnedSessionThinking = () => Task.where('#actor captures the exact native session effort and verifies its initial real slider',
  PrepareSessionThinking(), OpenSessionThinkingMenu(), ObserveSessionThinking('native', 'initial'), DismissSessionThinkingMenu(),
);
export const SelectOwnedSessionThinking = (selection: 'first' | 'second') => Task.where(`#actor selects the ${selection} distinct native effort once by keyboard and verifies persistence after menu reopening`,
  OpenSessionThinkingMenu(), PrepareSessionThinkingSelection(selection), Press.the(SessionThinkingKey(selection)).in(ThinkingDraftsPage.slider),
  Wait.upTo(Duration.ofSeconds(8)).until(ThinkingDraftSliderDisabled(), equals('false')),
  Wait.until(ThinkingDraftSliderValue(), equals(SessionThinkingIndex(selection))), Ensure.that(ThinkingDraftsPage.slider, isActive()),
  ObserveSessionThinking(selection, 'keyboard'), DismissSessionThinkingMenu(),
  OpenSessionThinkingMenu(), ObserveSessionThinking(selection, 'reopened'), DismissSessionThinkingMenu(),
);
export const VerifyReloadedSessionThinking = (selection: 'first' | 'second') => Task.where(`#actor verifies the ${selection} saved native effort in the reopened identical session after a Renderer reload`,
  OpenSessionThinkingMenu(), ObserveSessionThinking(selection, 'reloaded'), DismissSessionThinkingMenu(),
);

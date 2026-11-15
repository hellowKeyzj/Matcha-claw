import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait, notes } from '@serenity-js/core';
import { Click, Hover, Navigate, Press, isActive, isEnabled, isVisible } from '@serenity-js/web';
import { ObserveThinkingDraft, RememberThinkingDrafts, RestoreThinkingDraftUi } from '../interactions/thinking-drafts.interaction.js';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';
import { ChatModelPage } from '../pages/chat-model.page.js';
import { ThinkingDraftsPage } from '../pages/thinking-drafts.page.js';
import { ChatModelAgentIsActive, ChatModelBusy, ChatModelLabel } from '../questions/chat-model.question.js';
import { ChatInputValue } from '../questions/chat.question.js';
import { ThinkingDraftSliderDisabled, ThinkingDraftSliderMaximum, ThinkingDraftSliderValue, ThinkingDraftsSidebarWasVisible, ThinkingDraftsWereEdited, ThinkingDraftsWereSaved } from '../questions/thinking-drafts.question.js';
import { EnterChat } from './chat.task.js';

const OpenThinkingDraft = (runtime: 'openclaw' | 'matcha-agent') => {
  const adapter = runtime === 'openclaw' ? 'OpenClaw' : 'Matcha Agent';
  const name = runtime === 'openclaw' ? 'main' : 'Matcha';
  return Task.where(`#actor opens the ${runtime} empty draft thinking slider through its model menu`,
    Hover.over(ChatModelPage.agent(adapter, name)), Wait.until(ChatModelPage.newDraft(adapter, name), isEnabled()),
    Click.on(ChatModelPage.newDraft(adapter, name)), Wait.until(ChatModelAgentIsActive(adapter, name), equals(true)),
    Ensure.that(ChatInputValue(), equals('')), Wait.until(ChatModelBusy(), equals(false)),
    Ensure.that(ChatModelLabel(), equals('personal/gpt-6-luna')), Click.on(ChatModelPage.picker),
    Wait.until(ChatModelPage.dialogs.count(), equals(1)), Wait.until(ThinkingDraftsPage.sliders.count(), equals(1)),
    Wait.until(ThinkingDraftSliderDisabled(), equals('false')),
  );
};
const CloseThinkingMenu = () => Task.where('#actor closes the model menu without choosing a model or submitting text',
  Press.the('Escape'), Wait.until(ChatModelPage.dialogs.count(), equals(0)), Wait.until(ChatModelPage.picker, isActive()),
);
const SelectThinkingBoundary = (runtime: 'openclaw' | 'matcha-agent', boundary: 'first' | 'last') => Task.where(`#actor selects ${runtime} draft effort with the ${boundary === 'first' ? 'Home' : 'End'} key`,
  Press.the(boundary === 'first' ? 'Home' : 'End').in(ThinkingDraftsPage.slider),
  Wait.until(ThinkingDraftSliderValue(), equals(boundary === 'first' ? '0' : ThinkingDraftSliderMaximum())),
  Ensure.that(ThinkingDraftsPage.slider, isActive()), ObserveThinkingDraft(runtime, boundary, 'keyboard'),
);

export const OpenThinkingDraftJourney = () => Task.where('#actor captures the original Chat and confirms both draft sliders match their native defaults before editing',
  EnterChat(), notes().set('thinkingDraftsSidebarVisible', ChatLayoutPage.sessions.isVisible()), RememberThinkingDrafts(),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
  OpenThinkingDraft('openclaw'), ObserveThinkingDraft('openclaw', 'native', 'initial'), CloseThinkingMenu(),
  OpenThinkingDraft('matcha-agent'), ObserveThinkingDraft('matcha-agent', 'native', 'initial'), CloseThinkingMenu(),
);
export const SelectAndReopenPeerThinkingDrafts = () => Task.where('#actor keeps different keyboard effort choices per runtime draft across menu reopening and peer switches',
  notes().set('thinkingDraftsEdited', true),
  OpenThinkingDraft('openclaw'), SelectThinkingBoundary('openclaw', 'first'), SelectThinkingBoundary('openclaw', 'last'), CloseThinkingMenu(),
  OpenThinkingDraft('matcha-agent'), ObserveThinkingDraft('matcha-agent', 'native', 'other-peer-edited'),
  SelectThinkingBoundary('matcha-agent', 'last'), SelectThinkingBoundary('matcha-agent', 'first'), CloseThinkingMenu(),
  OpenThinkingDraft('openclaw'), ObserveThinkingDraft('openclaw', 'last', 'reopened'), CloseThinkingMenu(),
  OpenThinkingDraft('matcha-agent'), ObserveThinkingDraft('matcha-agent', 'first', 'reopened'), CloseThinkingMenu(),
);
export const DismissThinkingDraftMenu = () => Task.where('#actor dismisses only the model menu owned by this thinking journey',
  Check.whether(ThinkingDraftsWereSaved(), equals(true)).andIfSo(
    Check.whether(ChatModelPage.dialogs.count(), equals(0)).andIfSo().otherwise(CloseThinkingMenu()),
  ),
);
export const ResetThinkingDraftSelections = () => Task.where('#actor reloads the Renderer and verifies both ephemeral draft effort selections return to their native defaults',
  Check.whether(ThinkingDraftsWereEdited(), equals(true)).andIfSo(
    Ensure.that(ChatInputValue(), equals('')), Ensure.that(ChatModelPage.dialogs.count(), equals(0)),
    Navigate.reloadPage(), EnterChat(),
    Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
    OpenThinkingDraft('openclaw'), ObserveThinkingDraft('openclaw', 'native', 'reloaded'), CloseThinkingMenu(),
    OpenThinkingDraft('matcha-agent'), ObserveThinkingDraft('matcha-agent', 'native', 'reloaded'), CloseThinkingMenu(),
  ),
);
export const RestoreThinkingDraftJourney = () => Task.where('#actor restores the original empty Agent draft and native facts after effort selection',
  Check.whether(ThinkingDraftsWereSaved(), equals(true)).andIfSo(RestoreThinkingDraftUi()),
);
export const RestoreThinkingDraftSidebar = () => Task.where('#actor independently restores the original session sidebar visibility after effort selection',
  Check.whether(ThinkingDraftsWereSaved(), equals(true)).andIfSo(
    Check.whether(ThinkingDraftsSidebarWasVisible(), equals(false)).andIfSo(
      Check.whether(ChatLayoutPage.collapseSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.collapseSessions)),
    ),
    Wait.until(ChatLayoutPage.sessions.isVisible(), equals(ThinkingDraftsSidebarWasVisible())),
  ),
);

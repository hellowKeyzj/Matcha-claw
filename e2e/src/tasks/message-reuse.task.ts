import { Ensure, equals, isLessThan } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Hover, Press, isActive, isEnabled, isVisible } from '@serenity-js/web';
import { ObserveMessageReuse, PrepareMessageReuse, RememberMessageReuse, RestoreMessageReuseUi } from '../interactions/message-reuse.interaction.js';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';
import { ChatModelPage } from '../pages/chat-model.page.js';
import { ChatPage } from '../pages/chat.page.js';
import { MessageReusePage } from '../pages/message-reuse.page.js';
import { SessionSearchPage } from '../pages/session-search.page.js';
import { ChatModelAgentIsActive } from '../questions/chat-model.question.js';
import { ChatInputValue } from '../questions/chat.question.js';
import { MessageReuseAgentExpanded, MessageReuseBodyText, MessageReuseBusy, MessageReuseItem, MessageReuseMarker, MessageReuseSession, MessageReuseSidebarWasVisible, MessageReuseTarget, MessageReuseText, MessageReuseWasOpened, MessageReuseWasSaved } from '../questions/message-reuse.question.js';
import { SessionSearchInput } from '../questions/session-search.question.js';
import { EnterChat } from './chat.task.js';

const matchaGroup = ChatModelPage.agent('Matcha Agent', 'Matcha');

const FillMessageFromHistory = () => Task.where('#actor fills the current composer from the exact real historical user message without sending it',
  Hover.over(MessageReusePage.item(MessageReuseItem())), Wait.until(MessageReusePage.reuse(MessageReuseItem()), isEnabled()),
  Ensure.that(MessageReuseBusy(), equals('false')), Click.on(MessageReusePage.reuse(MessageReuseItem())),
  Wait.until(ChatInputValue(), equals(MessageReuseText())), Wait.until(ChatPage.input, isActive()),
);
const PrepareExistingMatchaHistory = (journey: Parameters<typeof RememberMessageReuse>[0]) => Task.where('#actor remembers the empty Chat and finds one exact ordinary Matcha session',
  EnterChat(), notes().set('messageReuseSidebarVisible', ChatLayoutPage.sessions.isVisible()), RememberMessageReuse(journey),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
  Check.whether(MessageReuseAgentExpanded(), equals('false')).andIfSo(Click.on(matchaGroup)),
  PrepareMessageReuse(),
);
const OpenExistingMatchaHistory = () => Task.where('#actor opens the exact sidebar row and waits for its public native message to appear',
  Click.on(MessageReusePage.session(MessageReuseSession())),
  Wait.until(ChatModelAgentIsActive('Matcha Agent', 'Matcha'), equals(true)),
  Wait.upTo(Duration.ofSeconds(45)).until(MessageReusePage.item(MessageReuseItem()), isVisible()),
  Wait.until(ChatPage.input, isEnabled()), Ensure.that(ChatInputValue(), equals('')),
  Ensure.that(MessageReuseBodyText(), equals(MessageReuseText())), notes().set('messageReuseOpened', true),
);
export const OpenMessageReuseJourney = () => Task.where('#actor opens existing history from its ordinary Agent group without searching',
  PrepareExistingMatchaHistory('message-reuse'), OpenExistingMatchaHistory(), ObserveMessageReuse('', 'initial'),
);
export const OpenHistoryFromSessionSearch = () => Task.where('#actor narrows the real session list by title and opens its existing history from the filtered result',
  PrepareExistingMatchaHistory('session-search-open'),
  Click.on(SessionSearchPage.searchButton), Wait.until(SessionSearchPage.searches.count(), equals(1)),
  Wait.until(SessionSearchPage.search, isActive()),
  Enter.theValue(MessageReuseTarget().title).into(SessionSearchPage.search),
  Wait.until(MessageReusePage.sessions.count(), isLessThan(MessageReuseTarget().agentRowCount)),
  Wait.until(MessageReusePage.session(MessageReuseSession()), isVisible()),
  OpenExistingMatchaHistory(), ObserveMessageReuse('', 'opened-from-search'),
);
export const CloseHistorySearch = () => Task.where('#actor clears the session filter through Escape and returns focus to its button',
  Check.whether(MessageReuseWasSaved(), equals(true)).andIfSo(
    Check.whether(SessionSearchPage.searches.count(), equals(1)).andIfSo(
      Click.on(SessionSearchPage.search), Press.the('Escape'),
      Wait.until(SessionSearchPage.searches.count(), equals(0)), Wait.until(SessionSearchPage.searchButton, isActive()),
    ),
    Wait.until(SessionSearchPage.searches.count(), equals(0)),
  ),
);
export const CloseSearchKeepingHistory = () => Task.where('#actor clears the filter without closing the selected history and sees the original rows again',
  Ensure.that(SessionSearchInput(), equals(MessageReuseTarget().title)), CloseHistorySearch(),
  Wait.until(MessageReusePage.sessions.count(), equals(MessageReuseTarget().agentRowCount)),
  ObserveMessageReuse('', 'search-closed'),
);
export const ToggleGroupKeepingHistory = () => Task.where('#actor collapses and reopens the active Matcha group without losing its selected history',
  PrepareExistingMatchaHistory('session-group-disclosure'), OpenExistingMatchaHistory(), ObserveMessageReuse('', 'group-open'),
  Click.on(matchaGroup), Wait.until(MessageReuseAgentExpanded(), equals('false')),
  Wait.until(MessageReusePage.sessions.count(), equals(0)), Ensure.that(matchaGroup, isActive()),
  Ensure.that(MessageReusePage.item(MessageReuseItem()), isVisible()), ObserveMessageReuse('', 'group-collapsed'),
  Press.the('Enter'), Wait.until(MessageReuseAgentExpanded(), equals('true')),
  Wait.until(MessageReusePage.sessions.count(), equals(MessageReuseTarget().agentRowCount)), Ensure.that(matchaGroup, isActive()),
  ObserveMessageReuse('', 'group-reopened'),
);
export const FillAndReplaceHistoricalMessage = () => Task.where('#actor reuses the message into empty and edited inputs and repeats without appending or sending',
  FillMessageFromHistory(), ObserveMessageReuse(MessageReuseText(), 'empty-input'),
  Enter.theValue(MessageReuseMarker()).into(ChatPage.input), Ensure.that(ChatInputValue(), equals(MessageReuseMarker())),
  FillMessageFromHistory(), ObserveMessageReuse(MessageReuseText(), 'replace-owned-edit'),
  FillMessageFromHistory(), ObserveMessageReuse(MessageReuseText(), 'repeat'),
);
export const ClearOwnedMessageReuse = () => Task.where('#actor clears only the exact historical text or replacement marker owned by this journey',
  Check.whether(MessageReuseWasOpened(), equals(true)).andIfSo(
    Check.whether(ChatInputValue(), equals('')).andIfSo().otherwise(
      Check.whether(ChatInputValue(), equals(MessageReuseMarker())).andIfSo().otherwise(Ensure.that(ChatInputValue(), equals(MessageReuseText()))),
      Clear.theValueOf(ChatPage.input), Wait.until(ChatInputValue(), equals('')),
    ),
    ObserveMessageReuse('', 'cleared'),
  ),
);
export const RestoreMessageReuseJourney = () => Task.where('#actor restores the original empty Agent draft after clearing reused text',
  Check.whether(MessageReuseWasSaved(), equals(true)).andIfSo(RestoreMessageReuseUi()),
);
export const RestoreMessageReuseSidebar = () => Task.where('#actor independently restores the original session sidebar visibility after history reuse',
  Check.whether(MessageReuseWasSaved(), equals(true)).andIfSo(
    Check.whether(MessageReuseSidebarWasVisible(), equals(false)).andIfSo(
      Check.whether(ChatLayoutPage.collapseSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.collapseSessions)),
    ),
    Wait.until(ChatLayoutPage.sessions.isVisible(), equals(MessageReuseSidebarWasVisible())),
  ),
);

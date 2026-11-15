import { Ensure, equals, isGreaterThan, matches } from '@serenity-js/assertions';
import { Check, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Hover, Navigate, Press, isEnabled, isVisible } from '@serenity-js/web';
import { ConfirmChatModelFacts, RememberChatModelMenu, RestoreChatModelDraft } from '../interactions/chat-model.interaction.js';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';
import { ChatModelPage } from '../pages/chat-model.page.js';
import { ChatModelAgentIsActive, ChatModelIsReady, ChatModelEmptyText, ChatModelLabel, ChatModelMenuWasSaved, ChatModelOriginalOptionCount, ChatModelSearch, ChatModelSidebarWasVisible } from '../questions/chat-model.question.js';
import { EnterChat } from './chat.task.js';

const OpenModelMenu = () => Task.where('#actor opens the real current Agent model menu',
  Wait.until(ChatModelIsReady(), equals(true)),
  Ensure.that(ChatModelLabel(), equals('personal/gpt-6-luna')),
  Click.on(ChatModelPage.picker),
  Wait.until(ChatModelPage.dialogs.count(), equals(1)),
  Wait.until(ChatModelPage.search, isVisible()),
  Wait.until(ChatModelPage.target, isEnabled()),
);
const CloseModelMenu = () => Task.where('#actor cancels the model menu with Escape',
  Press.the('Escape'),
  Wait.until(ChatModelPage.dialogs.count(), equals(0)),
  Ensure.that(ChatModelLabel(), equals('personal/gpt-6-luna')),
);
const OpenAgentDraft = (runtime: 'OpenClaw' | 'Matcha Agent', name: string) => Task.where(`#actor opens an empty ${runtime} draft without sending a message`,
  Hover.over(ChatModelPage.agent(runtime, name)),
  Wait.until(ChatModelPage.newDraft(runtime, name), isEnabled()),
  Click.on(ChatModelPage.newDraft(runtime, name)),
  Wait.until(ChatModelAgentIsActive(runtime, name), equals(true)),
);
const BrowseModelMenu = () => Task.where('#actor searches, sees an empty result, cancels and reopens the unchanged model menu',
  OpenModelMenu(),
  Ensure.that(ChatModelSearch(), equals('')),
  Ensure.that(ChatModelPage.options.count(), isGreaterThan(0)),
  notes().set('chatModelOptionCount', ChatModelPage.options.count()),
  Enter.theValue('GpT-6-LuNa').into(ChatModelPage.search),
  Wait.until(ChatModelPage.options.count(), equals(1)),
  Ensure.that(ChatModelPage.target, isEnabled()),
  Clear.theValueOf(ChatModelPage.search),
  Enter.theValue('e2e-no-model-73ce80ed').into(ChatModelPage.search),
  Wait.until(ChatModelPage.options.count(), equals(0)),
  Ensure.that(ChatModelEmptyText(), matches(/^(没有匹配的模型|No matching models)$/)),
  CloseModelMenu(),
  OpenModelMenu(),
  Ensure.that(ChatModelSearch(), equals('')),
  Ensure.that(ChatModelPage.options.count(), equals(ChatModelOriginalOptionCount())),
  CloseModelMenu(),
);

export const OpenChatModelMenuJourney = () => Task.where('#actor saves the current empty draft and sidebar before model browsing',
  EnterChat(),
  notes().set('chatModelSidebarWasVisible', ChatLayoutPage.sessions.isVisible()),
  RememberChatModelMenu(),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
);
export const BrowsePeerChatModelMenus = () => Task.where('#actor browses model menus for both peer runtimes without selecting or sending',
  OpenAgentDraft('OpenClaw', 'main'), BrowseModelMenu(),
  OpenAgentDraft('Matcha Agent', 'Matcha'), BrowseModelMenu(),
  ConfirmChatModelFacts(),
);
export const ReloadChatModelDefault = () => Task.where('#actor reloads the Renderer and confirms the default model for both empty drafts',
  Navigate.reloadPage(), EnterChat(),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
  OpenAgentDraft('OpenClaw', 'main'), OpenModelMenu(), CloseModelMenu(),
  OpenAgentDraft('Matcha Agent', 'Matcha'), OpenModelMenu(), CloseModelMenu(),
  ConfirmChatModelFacts(),
);
export const RestoreChatModelMenu = () => Task.where('#actor restores the original draft and sidebar even after a failed menu assertion',
  Check.whether(ChatModelMenuWasSaved(), equals(true)).andIfSo(
    RestoreChatModelDraft(),
    Check.whether(ChatModelSidebarWasVisible(), equals(false)).andIfSo(
      Check.whether(ChatLayoutPage.collapseSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.collapseSessions)),
    ),
    ConfirmChatModelFacts(),
  ),
);

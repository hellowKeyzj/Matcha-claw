import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Hover, Press, isEnabled, isVisible } from '@serenity-js/web';
import { ObservePeerDraft, RememberPeerDrafts, RestorePeerDraftUi } from '../interactions/chat-drafts.interaction.js';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';
import { ChatModelPage } from '../pages/chat-model.page.js';
import { ChatPage } from '../pages/chat.page.js';
import { PeerDraftLine, PeerDraftSidebarWasVisible, PeerDraftsWereSaved } from '../questions/chat-drafts.question.js';
import { ChatModelAgentIsActive } from '../questions/chat-model.question.js';
import { ChatInputValue } from '../questions/chat.question.js';
import { EnterChat } from './chat.task.js';

export const OpenPeerDraft = (runtime: 'openclaw' | 'matcha-agent') => {
  const adapter = runtime === 'openclaw' ? 'OpenClaw' : 'Matcha Agent';
  const name = runtime === 'openclaw' ? 'main' : 'Matcha';
  return Task.where(`#actor opens the ${runtime} composer draft through the normal sidebar`,
    Hover.over(ChatModelPage.agent(adapter, name)), Wait.until(ChatModelPage.newDraft(adapter, name), isEnabled()),
    Click.on(ChatModelPage.newDraft(adapter, name)), Wait.until(ChatModelAgentIsActive(adapter, name), equals(true)),
    Wait.until(ChatPage.input, isEnabled()),
  );
};
const WritePeerDraft = (runtime: 'openclaw' | 'matcha-agent') => Task.where(`#actor inserts a real Shift+Enter newline in the ${runtime} draft and selects its tail without sending`,
  OpenPeerDraft(runtime), Ensure.that(ChatInputValue(), equals('')), Enter.theValue(PeerDraftLine(runtime)).into(ChatPage.input),
  Press.the('Control', 'End'), Press.the('Shift', 'Enter'), Wait.until(ChatInputValue(), equals(PeerDraftLine(runtime).as(line => `${line}\n`))),
  ObservePeerDraft(runtime, PeerDraftLine(runtime).as(line => `${line}\n`)),
  Enter.theValue(PeerDraftLine(runtime).as(line => `${line}\ntail`)).into(ChatPage.input),
  Press.the('Control', 'End'), Press.the('Control', 'Shift', 'ArrowLeft'), ObservePeerDraft(runtime, PeerDraftLine(runtime).as(line => `${line}\ntail`), 'tail'),
);
const ReopenPeerDraft = (runtime: 'openclaw' | 'matcha-agent') => Task.where(`#actor returns to ${runtime} and retains its own exact text and backward selection`,
  OpenPeerDraft(runtime), ObservePeerDraft(runtime, PeerDraftLine(runtime).as(line => `${line}\ntail`), 'tail'),
);

export const OpenPeerDraftJourney = () => Task.where('#actor captures a restorable empty Chat and confirms both peer drafts are empty before any edit',
  EnterChat(), notes().set('chatPeerDraftsSidebarVisible', ChatLayoutPage.sessions.isVisible()), RememberPeerDrafts(),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
  OpenPeerDraft('openclaw'), Ensure.that(ChatInputValue(), equals('')), ObservePeerDraft('openclaw', ''),
  OpenPeerDraft('matcha-agent'), Ensure.that(ChatInputValue(), equals('')), ObservePeerDraft('matcha-agent', ''),
);
export const EditAndSwitchPeerDrafts = () => Task.where('#actor keeps independent text, newlines and native selections over repeated peer draft switches',
  WritePeerDraft('openclaw'), WritePeerDraft('matcha-agent'), ReopenPeerDraft('openclaw'), ReopenPeerDraft('matcha-agent'),
  ReopenPeerDraft('openclaw'), ReopenPeerDraft('matcha-agent'),
);
export const ClearOwnedPeerDraft = (runtime: 'openclaw' | 'matcha-agent') => Task.where(`#actor clears only the exact ${runtime} text owned by this journey`,
  Check.whether(PeerDraftsWereSaved(), equals(true)).andIfSo(
    OpenPeerDraft(runtime), Check.whether(ChatInputValue(), equals('')).andIfSo().otherwise(
      Check.whether(ChatInputValue(), equals(PeerDraftLine(runtime))).andIfSo().otherwise(
        Check.whether(ChatInputValue(), equals(PeerDraftLine(runtime).as(line => `${line}\n`))).andIfSo().otherwise(
          Ensure.that(ChatInputValue(), equals(PeerDraftLine(runtime).as(line => `${line}\ntail`))),
        ),
      ),
      Clear.theValueOf(ChatPage.input), Wait.until(ChatInputValue(), equals('')),
    ),
    ObservePeerDraft(runtime, ''),
  ),
);
export const RestorePeerDraftJourney = () => Task.where('#actor restores the original empty draft and sidebar after both owned drafts are cleared',
  Check.whether(PeerDraftsWereSaved(), equals(true)).andIfSo(
    RestorePeerDraftUi(), Check.whether(PeerDraftSidebarWasVisible(), equals(false)).andIfSo(
      Check.whether(ChatLayoutPage.collapseSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.collapseSessions)),
    ),
  ),
);

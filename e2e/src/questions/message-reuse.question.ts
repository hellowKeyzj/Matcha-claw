import { notes } from '@serenity-js/core';
import { Attribute, Text } from '@serenity-js/web';
import { ChatModelPage } from '../pages/chat-model.page.js';
import { MessageReusePage } from '../pages/message-reuse.page.js';

type ReuseNotes = { messageReuseSaved: boolean; messageReuseOpened: boolean; messageReuseSidebarVisible: boolean; messageReuseTarget: { title: string; text: string; itemId: string; marker: string; agentRowCount: number } };
export const MessageReuseWasSaved = () => notes<ReuseNotes>().has('messageReuseSaved');
export const MessageReuseWasOpened = () => notes<ReuseNotes>().has('messageReuseOpened');
export const MessageReuseSidebarWasVisible = () => notes<ReuseNotes>().get('messageReuseSidebarVisible');
export const MessageReuseTarget = () => notes<ReuseNotes>().get('messageReuseTarget');
export const MessageReuseText = () => MessageReuseTarget().as(target => target.text);
export const MessageReuseMarker = () => MessageReuseTarget().as(target => target.marker);
export const MessageReuseSession = () => MessageReuseTarget().as(target => `div[id] button[title=${JSON.stringify(target.title)}]`);
export const MessageReuseItem = () => MessageReuseTarget().as(target => `[data-chat-item-kind="user-message"][data-chat-item-key=${JSON.stringify(target.itemId)}]`);
export const MessageReuseBodyText = () => Text.of(MessageReusePage.text(MessageReuseItem()));
export const MessageReuseBusy = () => Attribute.called('aria-busy').of(MessageReusePage.reuse(MessageReuseItem()));
export const MessageReuseAgentExpanded = () => Attribute.called('aria-expanded').of(ChatModelPage.agent('Matcha Agent', 'Matcha'));

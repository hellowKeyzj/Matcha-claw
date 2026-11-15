import { Question, notes } from '@serenity-js/core';
import { Attribute, CssClasses, Text, Value } from '@serenity-js/web';
import { ChatModelPage } from '../pages/chat-model.page.js';

type ModelNotes = { chatModelMenuSaved: boolean; chatModelSidebarWasVisible: boolean; chatModelOptionCount: number; chatModelFactsUnchanged: boolean };
export const ChatModelMenuWasSaved = () => notes<ModelNotes>().has('chatModelMenuSaved');
export const ChatModelSidebarWasVisible = () => notes<ModelNotes>().get('chatModelSidebarWasVisible');
export const ChatModelOriginalOptionCount = () => notes<ModelNotes>().get('chatModelOptionCount');
export const ChatModelFactsUnchanged = () => notes<ModelNotes>().get('chatModelFactsUnchanged');
export const ChatModelAgentIsActive = (runtime: 'OpenClaw' | 'Matcha Agent', name: string) => Question.about('the exact runtime Agent owns the current empty draft', async actor =>
  (await actor.answer(CssClasses.of(ChatModelPage.agentState(runtime, name)))).includes('bg-secondary/50'),
);
export const ChatModelLabel = () => Attribute.called('title').of(ChatModelPage.picker);
export const ChatModelBusy = () => Attribute.called('aria-busy').of(ChatModelPage.picker).as(value => value === 'true');
export const ChatModelIsReady = () => Question.about('the actual draft model is luna and its picker has settled', async actor =>
  await actor.answer(ChatModelLabel()) === 'personal/gpt-6-luna' && !await actor.answer(ChatModelBusy()),
);
export const ChatModelSearch = () => Value.of(ChatModelPage.search);
export const ChatModelEmptyText = () => Text.of(ChatModelPage.empty);

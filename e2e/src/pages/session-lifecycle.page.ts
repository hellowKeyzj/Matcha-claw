import type { Answerable } from '@serenity-js/core';
import { By, PageElement } from '@serenity-js/web';
import { ChatModelPage } from './chat-model.page.js';

const agent = ChatModelPage.agent('OpenClaw', 'main');
const section = agent.element(By.xpath('ancestor::section[1]'));
const session = (selector: Answerable<string>) => section.element(By.css(selector));
const composer = PageElement.located(By.css('[data-testid="chat-composer"]'));
const messages = PageElement.located(By.css('[data-testid="chat-message-stack"]'));

export const SessionLifecyclePage = {
  agent,
  session,
  renamed: (title: Answerable<string>) => section.elements(By.role('button', { name: title, exact: true })),
  actions: (selector: Answerable<string>) => session(selector).element(By.xpath('parent::div')).element(By.css('button[aria-haspopup="menu"]')),
  send: composer.element(By.role('button', { name: /^(发送|Send|送信|Отправить)$/ })),
  stop: composer.element(By.role('button', { name: /^(停止|Stop|停止する|Остановить)$/ })),
  stops: composer.elements(By.role('button', { name: /^(停止|Stop|停止する|Остановить)$/ })),
  assistant: (marker: Answerable<string>) => messages.element(By.cssContainingText('[data-chat-item-kind="assistant-turn"] [data-chat-body-mode="settled"]', marker)),
  user: (prompt: Answerable<string>) => messages.element(By.cssContainingText('[data-chat-item-kind="user-message"] p.whitespace-pre-wrap', prompt)),
};

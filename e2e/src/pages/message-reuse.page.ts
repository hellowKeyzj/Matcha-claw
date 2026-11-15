import type { Answerable } from '@serenity-js/core';
import { By, PageElement } from '@serenity-js/web';
import { ChatModelPage } from './chat-model.page.js';

const messages = PageElement.located(By.css('[data-testid="chat-message-stack"]'));
const item = (selector: Answerable<string>) => messages.element(By.css(selector));
const matcha = ChatModelPage.agent('Matcha Agent', 'Matcha').element(By.xpath('ancestor::section[1]'));

export const MessageReusePage = {
  sessions: matcha.elements(By.css('div[id] button[title]')),
  session: (selector: Answerable<string>) => matcha.element(By.css(selector)),
  item,
  text: (selector: Answerable<string>) => item(selector).element(By.css('p.whitespace-pre-wrap')),
  reuse: (selector: Answerable<string>) => item(selector).element(By.role('button', { name: /^(填入输入框|Fill message input|入力欄に入れる|Вставить в поле ввода)$/ })),
};

import type { Answerable } from '@serenity-js/core';
import { By, PageElement } from '@serenity-js/web';

const pane = PageElement.located(By.css('[data-testid="agent-sessions-pane"]'));
const agent = (selector: Answerable<string>) => pane.element(By.css(selector));
const session = (agentSelector: Answerable<string>, selector: Answerable<string>) => agent(agentSelector)
  .element(By.xpath('ancestor::section[1]')).element(By.css(selector));
const messages = PageElement.located(By.css('[data-testid="chat-message-stack"]'));

export const MatchaHistoryPage = {
  agent,
  agentState: (selector: Answerable<string>) => agent(selector).element(By.xpath('parent::div')),
  newDraft: (selector: Answerable<string>) => agent(selector).element(By.xpath('ancestor::section[1]'))
    .element(By.role('button', { name: /^(与 .+ 新建会话|New session with .+|.+ と新しいセッションを開始|Новая сессия с .+)$/ })),
  session,
  actions: (agentSelector: Answerable<string>, selector: Answerable<string>) => session(agentSelector, selector)
    .element(By.xpath('parent::div')).element(By.css('button[aria-haspopup="menu"]')),
  selectedSessions: pane.elements(By.css('button[aria-current="true"]')),
  userMessage: messages.element(By.css('[data-chat-item-kind="user-message"]')),
  assistantBody: messages.element(By.css('[data-chat-item-kind="assistant-turn"] [data-chat-body-mode="settled"]')),
  exportMarkdown: PageElement.located(By.role('button', { name: /^(导出 Markdown|Export Markdown|Markdown をエクスポート)$/i })),
};

import { By, PageElement } from '@serenity-js/web';

const host = PageElement.located(By.css('[data-testid="chat-workspace-host"]'));
const sideHeader = host.element(By.css('[data-workspace-pane="side"]'));

export const ChatLayoutPage = {
  expandSessions: PageElement.located(By.role('button', { name: /^(展开会话列表|Expand session list|セッション一覧を展開|Развернуть список сессий)$/ })),
  collapseSessions: PageElement.located(By.role('button', { name: /^(收起会话列表|Collapse session list|セッション一覧を折りたたむ|Свернуть список сессий)$/ })),
  sessions: host.element(By.css('#chat-sessions-column')),
  sessionsResizer: host.element(By.role('separator', { name: /^(调整会话列表宽度|Resize session list|セッション一覧の幅を調整|Изменить ширину списка сессий)$/ })),
  resizers: host.elements(By.css('[data-testid="chat-side-panel-resizer"]')),
  hideWorkspace: sideHeader.element(By.role('button', { name: /^(收起工作区|Collapse workspace)$/ })),
  openWorkspace: host.element(By.role('button', { name: /^(打开右侧栏|Open side panel)$/i })),
};

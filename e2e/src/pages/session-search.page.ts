import { By, PageElement } from '@serenity-js/web';

const pane = PageElement.located(By.css('[data-testid="agent-sessions-pane"]'));
const searchName = /^(搜索会话|Search sessions|セッションを検索|Поиск сессий)$/;

export const SessionSearchPage = {
  pane,
  expandSidebar: PageElement.located(By.role('button', { name: /^(展开会话列表|Expand session list|セッション一覧を展開|Развернуть список сессий)$/ })),
  collapseSidebar: PageElement.located(By.role('button', { name: /^(收起会话列表|Collapse session list|セッション一覧を折りたたむ|Свернуть список сессий)$/ })),
  agentTab: pane.element(By.role('tab', { name: /^(Agent|Agents|エージェント|Агенты)$/ })),
  teamTab: pane.element(By.role('tab', { name: /^(团队|Teams|チーム|Команды)$/ })),
  searchButton: pane.element(By.role('button', { name: searchName })),
  addAgent: pane.element(By.role('button', { name: /^(添加 Agent|Add agent|エージェントを追加|Добавить агента)$/ })),
  search: pane.element(By.role('searchbox', { name: searchName })),
  searches: pane.elements(By.role('searchbox', { name: searchName })),
  rows: pane.elements(By.css('section > div[id] button[title]')),
  empty: pane.elements(By.xpath('.//p[normalize-space(.)="未找到匹配会话" or normalize-space(.)="No matching sessions found" or normalize-space(.)="一致するセッションが見つかりません" or normalize-space(.)="Подходящие сессии не найдены"]')),
  alerts: pane.elements(By.role('alert')),
};

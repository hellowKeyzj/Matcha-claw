import type { Answerable } from '@serenity-js/core';
import { By, PageElement } from '@serenity-js/web';

const host = PageElement.located(By.css('[data-testid="chat-workspace-host"]'));
const paneSelector = (pane: 'main' | 'side') => `[data-workspace-pane="${pane}"]`;
const side = host.element(By.css(paneSelector('side')));
const main = host.element(By.css(paneSelector('main')));
const overflowLabels = (total: string | number) => [`全部已打开页签（${total}）`, `All open tabs (${total})`, `開いているすべてのタブ（${total}）`, `Все открытые вкладки (${total})`];
const overflowLabel = (count?: number) => new RegExp(`^(?:${overflowLabels(count ?? 'COUNT')
  .map(label => label.replace(/[()]/g, '\\$&').replace('COUNT', '\\d+')).join('|')})$`);
const sideTabItemsSelector = '[role="tab"][data-page-id]';
const activeSideTabSelector = `${sideTabItemsSelector}[aria-selected="true"]`;
const panelSelector = `${paneSelector('side')} ~ [role="tabpanel"]`;

export const WorkspaceTabsPage = {
  host,
  side,
  main,
  chatTab: main.element(By.role('tab', { name: /^(聊天|Chat|チャット|Чат)$/ })),
  mainTabItems: main.elements(By.role('tab')),
  sideTabItemsSelector: `${paneSelector('side')} ${sideTabItemsSelector}`,
  panels: host.elements(By.css(panelSelector)),
  sideOverflow: (count: number) => side.element(By.role('button', { name: overflowLabel(count) })),
  sideOverflowButtons: side.elements(By.role('button', { name: overflowLabel() })),
  sideOverflowSelector: (count: number) => `${paneSelector('side')} button[aria-haspopup="menu"]:is(${overflowLabels(count).map(label => `[aria-label=${JSON.stringify(label)}]`).join(', ')})`,
  activeSideTab: side.element(By.css(activeSideTabSelector)),
  sideTab: (selector: Answerable<string>) => side.element(By.css(selector)),
  mainTab: (selector: Answerable<string>) => main.element(By.css(selector)),
  sideTabs: (selector: Answerable<string>) => side.elements(By.css(selector)),
  mainTabs: (selector: Answerable<string>) => main.elements(By.css(selector)),
  tabs: (selector: Answerable<string>) => host.elements(By.css(selector)),
  frames: (selector: Answerable<string>) => host.elements(By.css(selector)),
  closeSideTab: (selector: Answerable<string>) => side.element(By.css(selector)).element(By.role('button')),
  closeMainTab: (selector: Answerable<string>) => main.element(By.css(selector)).element(By.role('button')),
  paneSelector,
  dropTargetSelector: (pane: 'main' | 'side') => `[data-workspace-drop-target="${pane}"]`,
  launch: side.element(By.role('button', { name: /^(打开页面|Open a page|ページを開く|Открыть страницу)$/ })),
  fullscreen: side.element(By.role('button', { name: /^(全屏|Full screen|全画面表示|На весь экран)$/ })),
  restore: side.element(By.role('button', { name: /^(恢复工作区大小|Restore workspace|元のサイズに戻す|Восстановить размер)$/ })),
  hide: side.element(By.role('button', { name: /^(收起工作区|Collapse workspace|ワークスペースを折りたたむ|Свернуть рабочую область)$/ })),
  open: host.element(By.role('button', { name: /^(打开右侧栏|Open side panel|右側パネルを開く)$/i })),
};

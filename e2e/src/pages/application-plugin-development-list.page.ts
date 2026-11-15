import type { Answerable } from '@serenity-js/core';
import { By } from '@serenity-js/web';
import { WorkspaceTabsPage } from './workspace-tabs.page.js';

const host = WorkspaceTabsPage.host;
const title = /^(插件开发预览|Plugin development preview|プラグイン開発プレビュー|Предпросмотр разработки плагина)$/;
const panel = host.element(By.role('tabpanel', { name: /^(插件开发预览|Plugin development preview|プラグイン開発プレビュー|Предпросмотр разработки плагина)(?:\s|$)/ }));
const tab = '[role="tab"][data-page-id="application-development:recovery"]';

export const ApplicationDevelopmentListPage = {
  launcher: host.element(By.role('button', { name: title })),
  tabs: WorkspaceTabsPage.tabs(tab),
  tab: WorkspaceTabsPage.sideTab(tab),
  close: WorkspaceTabsPage.closeSideTab(tab),
  heading: panel.element(By.role('heading', { level: 2, name: title })),
  refresh: panel.element(By.role('button', { name: /^(刷新开发实例|Refresh development instances|開発インスタンスを更新|Обновить экземпляры разработки)$/ })),
  statuses: panel.elements(By.role('status')),
  alerts: panel.elements(By.role('alert')),
  rows: panel.elements(By.css('li')),
  instance: (selector: Answerable<string>) => panel.element(By.css(selector)),
  frames: host.elements(By.css('iframe')),
};

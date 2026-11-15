import { By, PageElement } from '@serenity-js/web';

const panel = PageElement.located(By.css('section.network-search'));
const addForm = panel.element(By.css('#network-search-add-engine'));
const drawer = PageElement.located(By.css('[role="dialog"].network-search-drawer'));

export const SearchSettingsPage = {
  openSettings: PageElement.located(By.css('button[title="Settings"], button[title="设置"], button[title="設定"], button[title="Настройки"]')),
  settings: PageElement.located(By.css('[data-testid="settings-page"]')),
  navigation: PageElement.located(By.css('[data-testid="settings-page"] nav')).element(By.role('button', { name: /^(网络搜索|Web search|ウェブ検索|Веб-поиск)$/ })),
  panel,
  sources: panel.element(By.role('tab', { name: /^(搜索源|Search sources|検索エンジン|Источники поиска)$/ })),
  runtimes: panel.element(By.role('tab', { name: /^(运行时接入|Runtime integrations|ランタイム連携|Интеграции сред)$/ })),
  advanced: panel.element(By.role('tab', { name: /^(高级设置|Advanced|詳細設定|Дополнительно)$/ })),
  runtimeNames: panel.elements(By.css('.network-search-runtime h3')),
  search: panel.element(By.role('searchbox')),
  rows: panel.elements(By.css('.network-search-table tbody th[scope="row"]')),
  rowSwitches: panel.elements(By.css('.network-search-table tbody [role="switch"]')),
  configure: panel.element(By.css('.network-search-table tbody button.network-search-config')),
  noMatches: panel.element(By.css('.network-search-table tbody td[colspan="4"]')),
  add: panel.element(By.css('button[aria-controls="network-search-add-engine"]')),
  addForms: panel.elements(By.css('#network-search-add-engine')),
  exactName: addForm.element(By.css('input')),
  submitDraft: addForm.element(By.css('button[type="submit"]')),
  discard: panel.element(By.role('button', { name: /^(撤销修改|Discard changes|変更を破棄|Отменить изменения)$/ })),
  discards: panel.elements(By.role('button', { name: /^(撤销修改|Discard changes|変更を破棄|Отменить изменения)$/ })),
  save: panel.element(By.role('button', { name: /^(保存并应用|Save and apply|保存して適用|Сохранить и применить)$/ })),
  resultCount: panel.element(By.css('#search-result-count')),
  timeout: panel.element(By.css('#search-timeout')),
  proxy: panel.element(By.css('#search-proxy')),
  alerts: panel.elements(By.role('alert')),
  footerAlerts: panel.elements(By.css('footer [role="alert"]')),
  drawers: PageElement.located(By.css('body')).elements(By.css('[role="dialog"].network-search-drawer')),
  drawerName: drawer.element(By.role('heading', { level: 2 })),
  drawerTimeout: drawer.element(By.css('#search-engine-timeout')),
  drawerClose: drawer.element(By.role('button', { name: /^(关闭搜索源详情|Close source settings|検索エンジンの設定を閉じる|Закрыть настройки источника)$/ })),
};

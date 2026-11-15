import { By, PageElement, PageElements } from '@serenity-js/web';
import { AppearancePage } from './appearance.page.js';

const title = /^(调用记录|Call log|呼び出し履歴|Журнал вызовов)$/;
const heading = AppearancePage.settings.element(By.role('heading', { name: title, level: 2 }));
const page = heading.element(By.xpath('../../..'));
const table = '[data-testid="settings-page"] [aria-busy]:has(> table)';
const dialog = PageElement.located(By.role('dialog'));
const result = dialog.element(By.role('heading', { name: /^(业务结果|Result|処理結果|Результат)$/, level: 3 })).element(By.xpath('..'));
const previous = page.element(By.role('button', { name: /^(上一页|Previous|前へ|Назад)$/ }));
const fields = (scope: typeof dialog) => ({ terms: scope.elements(By.css('dl > div > dt')), values: scope.elements(By.css('dl > div > dd')) });

export const CallLogPage = {
  openSettings: AppearancePage.openSettings,
  settings: AppearancePage.settings,
  navigation: AppearancePage.settings.element(By.role('navigation')).element(By.role('button', { name: title })),
  heading,
  table: PageElement.located(By.css(table)),
  tableSelector: table,
  moduleFilter: page.element(By.css('select:has(option[value="diagnostics"])')),
  status: page.element(By.css('select:has(option[value="succeeded"])')),
  action: (position: number) => page.element(By.css(`tbody > tr:nth-child(${position}) > td > button[aria-haspopup="dialog"]`)),
  refresh: page.element(By.role('button', { name: /^(刷新|Refresh|更新|Обновить)$/ })),
  previous,
  next: page.element(By.role('button', { name: /^(下一页|Next|次へ|Далее)$/ })),
  dialogs: PageElements.located(By.css('[role="dialog"]')),
  dialogTitle: dialog.element(By.role('heading', { level: 2 })),
  close: dialog.element(By.role('button', { name: /^(关闭|Close|閉じる|Закрыть)$/ })),
  result: fields(result),
  historyTimes: dialog.elements(By.css('ol > li time')),
  historyStatuses: dialog.elements(By.css('ol > li > div:first-of-type > div')),
  lastChange: fields(dialog.element(By.css('ol > li:last-child'))),
  technical: dialog.element(By.css('details > summary')),
  expandedTechnical: dialog.elements(By.css('details[open]')),
  callId: dialog.element(By.css('details > div > div:first-child > div > p:last-child')),
  technicalFields: fields(dialog.element(By.css('details'))),
  detailErrors: dialog.elements(By.role('alert')),
};

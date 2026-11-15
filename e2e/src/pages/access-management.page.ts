import { By, PageElement } from '@serenity-js/web';

const page = PageElement.located(By.css('.access-page'));
const main = page.element(By.css('main.access-workspace'));
const nav = page.element(By.css('.access-nav'));
const sheet = PageElement.located(By.css('[role="dialog"].access-sheet'));

export const AccessManagementPage = {
  page, main,
  navigation: PageElement.located(By.css('aside a[href="#/access"]')),
  heading: main.element(By.css('h1')),
  selectedSection: nav.element(By.css('button[aria-current="page"] span')),
  section: (name: RegExp) => nav.element(By.role('button', { name })),
  counts: nav.elements(By.css('button small')),
  refresh: main.element(By.role('button', { name: /^(刷新|Refresh)$/ })),
  inventory: main.element(By.css('section.access-inventory')),
  table: main.element(By.css('table.access-table')),
  search: main.element(By.css('input[type="search"]')),
  names: main.elements(By.css('tbody .access-entity-label > strong')),
  rows: main.elements(By.css('tbody tr:not(.access-resource-group)')),
  empty: main.elements(By.css('.access-empty')),
  errors: page.elements(By.role('alert')),
  clientOptions: main.elements(By.css('.access-client-filter select option')),
  hostName: page.element(By.css('button.access-host strong')),
  editHostName: page.element(By.css('button.access-host')),
  createRole: main.element(By.role('button', { name: /^(创建角色|Create role)$/ })),
  register: main.element(By.role('button', { name: /^(登记资源|Register resource)$/ })),
  invite: main.element(By.role('button', { name: /^(邀请客户端|Invite client)$/ })),
  connect: main.element(By.css('.access-header-actions')).element(By.role('button', { name: /^(连接客户端|Connect client)$/, exact: true })),
  firstEntity: main.elements(By.css('tbody tr:not(.access-resource-group)')).first().element(By.css('button.access-entity-button')),
  details: main.elements(By.css('aside.access-detail')),
  detail: main.element(By.css('aside.access-detail')),
  detailHeading: main.element(By.css('aside.access-detail h2')),
  closeDetail: main.element(By.css('aside.access-detail')).element(By.role('button', { name: /^(关闭|Close)$/ })),
  sheets: PageElement.located(By.css('body')).elements(By.css('[role="dialog"].access-sheet')),
  sheet,
  cancel: sheet.element(By.role('button', { name: /^(取消|Cancel)$/ })),
  submit: sheet.element(By.css('button[type="submit"]')),
  sheetInput: sheet.element(By.css('input:not([type="radio"]):not([type="checkbox"]):not([type="search"]):not([type="number"])')),
  invitationName: sheet.element(By.css('input[aria-describedby="access-invitation-name-note"]')),
  invitationLimit: sheet.element(By.css('input[aria-describedby="access-invitation-limit-note"]')),
  connectionCode: sheet.element(By.css('textarea')),
  pickerOptions: sheet.elements(By.css('.access-picker-options input[type="radio"]')),
};

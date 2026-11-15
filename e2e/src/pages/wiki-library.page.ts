import { By, PageElement } from '@serenity-js/web';

const home = PageElement.located(By.css('main.library-home'));
const dialog = PageElement.located(By.role('dialog', { name: /^(新建资料库|New library)$/ }));

export const WikiLibraryPage = {
  navigation: PageElement.located(By.css('aside a[href="#/wiki"]')),
  home,
  search: home.element(By.role('searchbox', { name: /^(搜索|Search)$/ })),
  refresh: home.element(By.role('button', { name: /^(刷新|Refresh)$/ })),
  create: home.element(By.role('button', { name: /^(新建资料库|New library)$/ })),
  rows: home.elements(By.css('tbody tr')),
  names: home.elements(By.css('tbody tr strong')),
  paths: home.elements(By.css('tbody tr .library-home-path')),
  current: home.elements(By.css('.library-home-current')),
  empty: home.element(By.role('status')),
  body: home.element(By.css('.library-home-body')),
  dialogs: PageElement.located(By.css('body')).elements(By.role('dialog', { name: /^(新建资料库|New library)$/ })),
  folderInput: dialog.element(By.css('input[placeholder="选择资料库文件夹"], input[placeholder="Choose library folder"]')),
  name: dialog.element(By.css('input[placeholder="可选"], input[placeholder="Optional"]')),
  submit: dialog.element(By.role('button', { name: /^(新建资料库|New library)$/ })),
  cancel: dialog.element(By.role('button', { name: /^(取消|Cancel)$/ })),
  templates: dialog.elements(By.css('button.w-full.items-start')),
  general: dialog.element(By.xpath('.//button[.//span[normalize-space(.)="通用" or normalize-space(.)="General"]]')),
  research: dialog.element(By.xpath('.//button[.//span[normalize-space(.)="研究" or normalize-space(.)="Research"]]')),
  selectedTemplate: dialog.element(By.css('button.border-foreground span.block.text-sm')),
};

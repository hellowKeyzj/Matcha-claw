import type { Answerable } from '@serenity-js/core';
import { By, PageElement, PageElements } from '@serenity-js/web';

const main = PageElement.located(By.css('main'));
const card = (name: Answerable<string>) => PageElement.located(By.css('article')).closestTo(
  main.element(By.role('heading', { level: 3, name, exact: true })),
);

export const NativePluginsPage = {
  navigation: main.element(By.css('header nav a[href^="#/plugins"]')),
  selectedRuntime: main.element(By.css('header [role="radio"][aria-checked="true"]')),
  singleRuntime: main.element(By.css('header [role="img"]')),
  runtime: (name: Answerable<string>) => main.element(By.role('radio', { name, exact: true })),
  search: main.element(By.role('textbox', { name: /^(搜索插件…|Search plugins…)$/ })),
  kindFilter: main.element(By.role('combobox', { name: /^(类型|Kind)$/ })),
  statusFilter: main.element(By.role('combobox', { name: /^(启用状态|Status)$/ })),
  grid: main.element(By.role('button', { name: /^(网格视图|Grid view)$/ })),
  list: main.element(By.role('button', { name: /^(列表视图|List view)$/ })),
  catalogCount: main.element(By.css('h2 > div')),
  names: main.elements(By.role('heading', { level: 3 })),
  cards: main.elements(By.css('article')),
  cardName: PageElement.located(By.css('h3[title]')),
  cardVersion: PageElement.located(By.css('span.min-w-24.tabular-nums')),
  cardEnabled: PageElement.located(By.role('switch')),
  cardIdentity: PageElements.located(By.css('h3[title] + p[title]')),
  cardSummary: PageElements.located(By.css('details > summary')),
  cardDetails: PageElement.located(By.css('details')),
  gridBody: PageElements.located(By.css('p.line-clamp-2, p.break-words')),
  listBody: PageElements.located(By.css('details[open] > div > p')),
  cardPills: PageElements.located(By.css('span.h-6')),
  cardDetail: PageElements.located(By.xpath('.//span[contains(@class,"tabular-nums")]/preceding-sibling::span[not(contains(@class,"h-6"))]')),
  resultCount: main.element(By.role('combobox', { name: /^(启用状态|Status)$/ })).element(By.xpath('following-sibling::div/span')),
  emptyMessages: main.elements(By.css('div.min-h-80 > p')),
  disclosure: (name: Answerable<string>) => card(name).element(By.css('summary')),
  details: (name: Answerable<string>) => card(name).element(By.css('details')),
  named: (name: Answerable<string>) => main.elements(By.role('heading', { level: 3, name, exact: true })),
  identity: (name: Answerable<string>, id: string) => card(name).element(By.css(`p[title=${JSON.stringify(id)}]`)),
  version: (name: Answerable<string>) => card(name).element(By.css('span.min-w-24.tabular-nums')),
  enabled: (name: Answerable<string>) => card(name).element(By.role('switch')),
  noResults: main.element(By.xpath('.//p[normalize-space(.)="没有符合筛选条件的插件。" or normalize-space(.)="No plugins match your filters."]')),
  errors: main.elements(By.role('alert')),
};

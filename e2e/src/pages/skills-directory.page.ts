import type { Answerable } from '@serenity-js/core';
import { By, PageElement, PageElements } from '@serenity-js/web';

const main = PageElement.located(By.css('main'));
const detail = PageElement.located(By.css('div.fixed.inset-0.z-50'));

export const SkillsDirectoryPage = {
  navigation: main.element(By.css('header nav a[href^="#/skills"]')),
  selectedRuntime: main.element(By.css('header [role="radio"][aria-checked="true"]')),
  runtime: (name: Answerable<string>) => main.element(By.role('radio', { name, exact: true })),
  installed: main.element(By.role('tab', { name: /^(技能|Skills)(?:\s*\d+)?$/ })),
  search: main.element(By.role('textbox', { name: /^(搜索技能\.\.\.|Search skills\.\.\.)$/ })),
  source: main.element(By.role('combobox', { name: /^(来源|Source)$/ })),
  sourceOptions: main.element(By.role('combobox', { name: /^(来源|Source)$/ })).elements(By.css('option')),
  status: main.element(By.role('combobox', { name: /^(状态|Status)$/ })),
  grid: main.element(By.role('button', { name: /^(网格视图|Grid view)$/ })),
  list: main.element(By.role('button', { name: /^(列表视图|List view)$/ })),
  catalogCount: main.element(By.role('tab', { name: /^(技能|Skills)(?:\s*\d+)?$/ })).element(By.css('span.tabular-nums')),
  count: main.element(By.css('span[aria-live="polite"]')),
  names: main.elements(By.css('article h3 button')),
  open: (name: Answerable<string>) => main.element(By.role('button', { name, exact: true })),
  empty: main.elements(By.css('[role="tabpanel"][data-state="active"] h3.text-lg')),
  emptyDescription: main.elements(By.css('[role="tabpanel"][data-state="active"] h3.text-lg + p')),
  errors: main.elements(By.css('div.border-destructive span')),
  details: PageElements.located(By.css('div.fixed.inset-0.z-50')),
  detail,
  detailTitle: detail.elements(By.css('h3')).first(),
  detailDescription: detail.element(By.css('[role="tabpanel"][data-state="active"] > div.space-y-4 > div:first-child > p')),
  detailVersion: detail.element(By.css('p.font-mono')),
  detailPath: detail.element(By.css('input[readonly]')),
  detailConfig: detail.elements(By.role('tab', { name: /^(配置|Configuration)$/ })),
  detailSwitches: detail.elements(By.role('switch')),
  detailClose: detail.element(By.role('button', { name: /^(关闭|Close)$/ })),
};

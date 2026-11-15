import type { Answerable } from '@serenity-js/core';
import { By, PageElement, PageElements } from '@serenity-js/web';
import { SkillsDirectoryPage } from './skills-directory.page.js';

const main = PageElement.located(By.css('main'));
const uploadHeadings = PageElements.located(By.role('heading', { level: 3, name: /^(上传技能|Upload Skill)$/ }));
const upload = uploadHeadings.first().element(By.xpath('../../..'));
const card = (name: Answerable<string>) => PageElement.located(By.css('article')).closestTo(
  main.element(By.role('button', { name, exact: true })),
);

export const LocalSkillsPage = {
  navigation: main.element(By.css('header nav a[href^="#/skills"]')),
  installedTab: main.element(By.role('tab', { name: /^(技能|Skills)(?:\s*\d+)?$/ })),
  marketplaceTab: main.element(By.role('tab', { name: /^(市场|Marketplace)$/ })),
  search: main.element(By.role('textbox', { name: /^(搜索技能\.\.\.|Search skills\.\.\.)$/ })),
  sourceFilter: main.element(By.role('combobox', { name: /^(来源|Source)$/ })),
  statusFilter: main.element(By.role('combobox', { name: /^(状态|Status)$/ })),
  grid: main.element(By.role('button', { name: /^(网格视图|Grid view)$/ })),
  upload: main.element(By.role('button', { name: /^(上传技能|Upload Skill)$/ })),
  uploadHeadings,
  chooseSource: upload.element(By.css('[role="button"]')),
  selectedSource: upload.element(By.css('[role="button"] p.text-base')),
  selectedPath: upload.element(By.css('[role="button"] p.break-all')),
  install: upload.element(By.role('button', { name: /^(安装到技能目录|Install to Skills Folder)$/ })),
  cancel: upload.element(By.role('button', { name: /^(取消|Cancel)$/ })),
  failure: PageElement.located(By.xpath('//li[@data-sonner-toast and @data-type="error"]//div[@data-title and (starts-with(normalize-space(.), "导入本地技能失败") or starts-with(normalize-space(.), "Failed to import local skill"))]')),
  cardsNamed: (name: Answerable<string>) => main.elements(By.role('heading', { level: 3, name, exact: true })),
  card,
  enabled: (name: Answerable<string>) => card(name).element(By.role('switch')),
  uninstall: (name: Answerable<string>) => card(name).element(By.role('button', { name: /^(卸载|Uninstall) / })),
  openDetail: (name: Answerable<string>) => card(name).element(By.role('button', { name, exact: true })),
  availability: (name: Answerable<string>) => card(name).element(By.css('span.truncate')),
  detailAvailability: SkillsDirectoryPage.detail.element(By.css('[role="tabpanel"][data-state="active"] > div.space-y-4 > div:last-child > div > div')),
  detailState: SkillsDirectoryPage.detail.element(By.css('div.border-t > div:first-child > span')),
};

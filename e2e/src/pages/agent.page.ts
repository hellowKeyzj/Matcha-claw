import type { Answerable } from '@serenity-js/core';
import { By, PageElement, PageElements } from '@serenity-js/web';

const main = PageElement.located(By.css('main'));
const grid = main.element(By.css('[data-testid="subagent-card-grid"]'));
const createDialog = PageElement.located(By.role('dialog', { name: /^(新增Agent|Create Subagent)$/i }));
const deleteDialog = PageElement.located(By.role('dialog', { name: /^(删除 |Delete )/i }));
const cardNamed = (name: Answerable<string>) => PageElement.located(By.css('article')).closestTo(
  grid.element(By.role('heading', { level: 2, name, exact: true })),
);

export const AgentPage = {
  navigation: PageElement.located(By.css('aside nav')).element(By.role('link', { name: /^(Subagents|Agent)$/i })),
  selectedRuntime: main.element(By.css('header [role="radio"][aria-checked="true"]')),
  runtime: (name: Answerable<string>) => main.element(By.role('radio', { name, exact: true })),
  listView: main.element(By.role('button', { name: /^(列表视图|List view)$/i })),
  openClawRuntime: main.element(By.role('radio', { name: 'OpenClaw', exact: true })),
  onlyOpenClawRuntime: main.element(By.role('img', { name: 'OpenClaw', exact: true })),
  myAgentsTab: main.element(By.role('tab', { name: /^(我的 Agent|My Agents)(?:\s*\d+)?$/i })),
  search: main.element(By.role('searchbox', { name: /^(搜索 Agent\.\.\.|Search agents\.\.\.)$/i })),
  grid,
  directoryCards: grid.elements(By.css('article')),
  directoryCardName: PageElement.located(By.css('h2[title]')),
  directoryCardId: PageElement.located(By.xpath('.//h2[@title]/parent::div/following-sibling::p[@title]')),
  resultCount: main.element(By.css('[role="tabpanel"][data-state="active"] span[aria-live="polite"]')),
  emptyResults: main.element(By.css('[role="tabpanel"][data-state="active"]')).elements(By.xpath('./p')),
  ids: grid.elements(By.xpath('.//article//h2[@title]/parent::div/following-sibling::p[@title]')),
  newAgent: main.element(By.role('button', { name: /^(新增 Agent|New Agent)$/i })),
  cardNamed,
  nameForName: (name: Answerable<string>) => cardNamed(name).element(By.role('heading', { level: 2 })),
  card: (selector: Answerable<string>) => grid.element(By.css(selector)),
  cards: (selector: Answerable<string>) => grid.elements(By.css(selector)),
  namedCards: (name: Answerable<string>) => grid.elements(By.role('heading', { level: 2, name, exact: true })),
  idForName: (name: Answerable<string>) => cardNamed(name).element(By.xpath('.//h2[@title]/parent::div/following-sibling::p[@title]')),
  moreForName: (name: Answerable<string>) => cardNamed(name).element(By.role('button', { name: /^(更多操作|More actions) /i })),
  chatForName: (name: Answerable<string>) => cardNamed(name).element(By.role('button', { name: /^(会话|Chat) /i })),
  cardName: (selector: Answerable<string>) => grid.element(By.css(selector)).element(By.role('heading', { level: 2 })),
  more: (selector: Answerable<string>) => grid.element(By.css(selector)).element(By.role('button', { name: /^(更多操作|More actions) /i })),
  chat: (selector: Answerable<string>) => grid.element(By.css(selector)).element(By.role('button', { name: /^(会话|Chat) /i })),
  createDialog,
  createDialogs: PageElements.located(By.role('dialog', { name: /^(新增Agent|Create Subagent)$/i })),
  name: createDialog.element(By.css('#subagent-name')),
  description: createDialog.element(By.css('#subagent-description')),
  workspace: createDialog.element(By.css('#subagent-workspace')),
  duplicateNames: createDialog.elements(By.xpath('.//p[normalize-space(.)="Agent 名称重复。" or normalize-space(.)="Agent name is duplicated."]')),
  createTabs: createDialog.elements(By.role('tab')),
  avatarOptions: createDialog.elements(By.css('button[aria-label^="pick-avatar-"]')),
  selectedAvatar: createDialog.element(By.css('button[aria-label^="pick-avatar-"].border-primary')),
  avatarOption: (index: number) => createDialog.element(By.xpath(`(.//button[starts-with(@aria-label,"pick-avatar-")])[${index + 1}]`)),
  avatarImage: (index: number) => createDialog.element(By.xpath(`(.//button[starts-with(@aria-label,"pick-avatar-")])[${index + 1}]//img`)),
  avatarStyle: (style: 'pixelArt' | 'bottts' | 'botttsNeutral') => createDialog.element(By.role('button', { name: `avatar-style-${style}`, exact: true })),
  refreshAvatars: createDialog.element(By.role('button', { name: /^(换一批|Refresh)$/i })),
  model: createDialog.element(By.css('#subagent-model')),
  availableModels: createDialog.elements(By.css('#subagent-model option:not([value=""]):not(:disabled)')),
  create: createDialog.element(By.role('button', { name: /^(创建|Create)$/i })),
  closeCreate: createDialog.element(By.role('button', { name: /^(取消|Cancel)$/i })),
  deleteMenuItem: PageElement.located(By.role('menuitem', { name: /^(删除|Delete)$/i })),
  deleteDialog,
  deleteDialogs: PageElements.located(By.role('dialog', { name: /^(删除 |Delete )/i })),
  deleteFiles: deleteDialog.element(By.css('input[type="checkbox"]')),
  delete: deleteDialog.element(By.role('button', { name: /^(确认删除|Delete)$/i })),
  closeDelete: deleteDialog.element(By.role('button', { name: /^(关闭|Close)$/i })),
};

import type { Answerable } from '@serenity-js/core';
import { By, PageElement } from '@serenity-js/web';

const pane = PageElement.located(By.css('[data-testid="agent-sessions-pane"]'));
const body = PageElement.located(By.css('body'));
const dialog = body.element(By.role('dialog'));
const row = (selector: Answerable<string>) => pane.element(By.css(selector));
const matchaGroup = row('button[aria-controls][title="Matcha Agent / Matcha"]');

export const SessionCancellationPage = {
  row,
  actions: (selector: Answerable<string>) => row(selector).element(By.xpath('parent::div')).element(By.css('button[aria-haspopup="menu"]')),
  matchaGroup,
  matchaActions: matchaGroup.element(By.xpath('parent::div')).element(By.css('button[aria-haspopup="menu"]')),
  groupEmpty: (selector: Answerable<string>) => row(selector).element(By.xpath('ancestor::section[1]')).elements(By.xpath('.//div[@id]/p[normalize-space(.)="暂无会话" or normalize-space(.)="No sessions" or normalize-space(.)="セッションなし" or normalize-space(.)="Нет сессий"]')),
  groupRows: (selector: Answerable<string>) => row(selector).element(By.xpath('ancestor::section[1]')).elements(By.css('div[id] button[title]')),
  batchDelete: body.element(By.role('menuitem', { name: /^(全部删除（\d+）|Delete all \(\d+\)|すべて削除（\d+）|Удалить все \(\d+\))$/ })),
  batchDialogs: body.elements(By.role('dialog', { name: /^(删除 Matcha 的会话|Delete sessions for Matcha|Matcha のセッションを削除|Удалить сессии агента Matcha)$/ })),
  description: dialog.element(By.xpath('.//p[@id and @id=ancestor::*[@role="dialog"]/@aria-describedby]')),
  menus: body.elements(By.role('menu')),
  rename: body.element(By.role('menuitem', { name: /^(重命名|Rename|名前を変更|Переименовать)$/ })),
  delete: body.element(By.role('menuitem', { name: /^(删除|Delete|削除|Удалить)$/ })),
  dialogs: body.elements(By.role('dialog')),
  pendingDialogs: body.elements(By.css('[role="dialog"][aria-busy="true"]')),
  heading: dialog.element(By.role('heading')),
  input: dialog.element(By.role('textbox')),
  save: dialog.element(By.role('button', { name: /^(保存|Save|Сохранить)$/ })),
  cancel: dialog.element(By.role('button', { name: /^(取消|Cancel|キャンセル|Отмена)$/ })),
  confirmDelete: dialog.element(By.css('button[type="submit"]')),
  alerts: dialog.elements(By.role('alert')),
};

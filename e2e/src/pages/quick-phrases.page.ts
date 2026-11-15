import type { Answerable } from '@serenity-js/core';
import { By, PageElement } from '@serenity-js/web';

const body = PageElement.located(By.css('body'));
const dialog = body.element(By.role('dialog'));
const row = (phrase: Answerable<string>) => dialog.element(By.cssContainingText('button > div.truncate', phrase)).element(By.xpath('parent::button/parent::div'));

export const QuickPhrasesPage = {
  more: PageElement.located(By.css('[data-testid="chat-composer"] button[data-chat-control="more"]')),
  menu: body.element(By.css('[role="menuitem"][data-chat-control="quick-phrase"]')),
  menus: body.elements(By.role('menu')),
  dialogs: body.elements(By.role('dialog')),
  heading: dialog.element(By.role('heading')),
  add: dialog.element(By.role('button', { name: /^(新增短语|Add phrase|定型文を追加|Добавить фразу)$/ })),
  save: dialog.element(By.role('button', { name: /^(添加短语|Save phrase|定型文を保存|Сохранить фразу)$/ })),
  cancel: dialog.element(By.role('button', { name: /^(取消|Cancel|キャンセル|Отмена)$/ })),
  close: dialog.element(By.role('button', { name: /^(关闭|Close|閉じる|Закрыть)$/ })),
  draft: dialog.element(By.css('#quick-phrase-draft')),
  drafts: dialog.elements(By.css('#quick-phrase-draft')),
  entries: dialog.elements(By.css('button > div.truncate')),
  empty: dialog.element(By.css('div.border-dashed')),
  ownedEntries: (phrase: Answerable<string>) => dialog.elements(By.cssContainingText('button > div.truncate', phrase)),
  apply: (phrase: Answerable<string>) => row(phrase).element(By.xpath('./button')),
  up: (phrase: Answerable<string>) => row(phrase).element(By.css('div.shrink-0 > button:nth-child(1)')),
  down: (phrase: Answerable<string>) => row(phrase).element(By.css('div.shrink-0 > button:nth-child(2)')),
  remove: (phrase: Answerable<string>) => row(phrase).element(By.css('div.shrink-0 > button:nth-child(3)')),
};

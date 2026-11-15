import type { Answerable } from '@serenity-js/core';
import { By, PageElement } from '@serenity-js/web';

const body = PageElement.located(By.css('body'));
const composer = PageElement.located(By.css('[data-testid="chat-composer"]'));
export const SlashSkillsPage = {
  listboxes: body.elements(By.role('listbox')),
  options: body.elements(By.css('[role="listbox"] [role="option"]')),
  option: (selector: Answerable<string>) => body.element(By.css(selector)),
  selectedId: body.element(By.css('[role="listbox"] [role="option"][aria-selected="true"] > span:last-child')),
  empty: body.element(By.css('[role="listbox"] > div')),
  selectedSkills: composer.elements(By.css('button[aria-label^="remove skill "]')),
  remove: (name: Answerable<string>) => composer.element(By.role('button', { name, exact: true })),
};

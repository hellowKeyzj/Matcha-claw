import { By, PageElement } from '@serenity-js/web';

const body = PageElement.located(By.css('body'));
const composer = PageElement.located(By.css('[data-testid="chat-composer"]'));
const cancelName = /^(取消目标模式|Cancel goal mode|目標モードを解除|Отменить режим цели)$/;

export const GoalDraftPage = {
  more: composer.element(By.css('button[data-chat-control="more"]')),
  menus: body.elements(By.role('menu')),
  setGoal: body.element(By.css('[role="menuitem"][data-chat-control="goal"]')),
  setGoalItems: body.elements(By.css('[role="menuitem"][data-chat-control="goal"]')),
  cancel: composer.element(By.role('button', { name: cancelName })),
  modes: composer.elements(By.role('button', { name: cancelName })),
  listboxes: body.elements(By.role('listbox')),
  goalOptions: body.elements(By.css('[role="listbox"] [role="option"]:has(> span:last-child:text-is("/goal"))')),
  selectedGoal: body.element(By.css('[role="listbox"] [role="option"][aria-selected="true"]:has(> span:last-child:text-is("/goal"))')),
};

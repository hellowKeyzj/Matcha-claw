import { By, PageElement } from '@serenity-js/web';

const body = PageElement.located(By.css('body'));
const menu = body.element(By.role('menu'));
const options = menu.elements(By.role('menuitemradio'));

export const ChatPermissionsPage = {
  picker: PageElement.located(By.css('[data-testid="chat-permission-picker"]')),
  menus: body.elements(By.role('menu')),
  options,
  first: options.first(),
  last: options.last(),
  checked: menu.elements(By.css('[role="menuitemradio"][aria-checked="true"]')),
  statuses: menu.elements(By.role('status')),
  readOnly: menu.element(By.role('menuitemradio', { name: /^(只读|Read-only)(\s|$)/ })),
  inherited: menu.element(By.role('menuitemradio', { name: /^(默认|Default|デフォルト権限|Разрешения по умолчанию)([（(]|\s|$)/ })),
};

import { By, PageElement } from '@serenity-js/web';

const settings = PageElement.located(By.css('[data-testid="settings-page"]'));
const title = settings.element(By.role('heading', { level: 3, name: /^(更新|Updates|アップデート|Обновления)$/ }));
const card = title.element(By.xpath('parent::div/parent::div'));

export const UpdatePreferencesPage = {
  openSettings: PageElement.located(By.css('button[title="Settings"], button[title="设置"], button[title="設定"], button[title="Настройки"]')),
  settings,
  navigation: settings.element(By.role('navigation')).element(By.role('button', { name: /^(更新|Updates|アップデート|Обновления)$/ })),
  title,
  toggle: card.element(By.role('switch')),
  version: card.element(By.css('p.text-2xl.font-bold')),
};

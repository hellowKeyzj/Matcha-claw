import { By, PageElement } from '@serenity-js/web';

const settings = PageElement.located(By.css('[data-testid="settings-page"]'));
const title = settings.element(By.role('heading', { level: 3, name: /^(浏览器|Browser|ブラウザ|Браузер)$/ }));
const card = title.element(By.xpath('parent::div/parent::div'));

export const BrowserSettingsPage = {
  settings,
  openSettings: PageElement.located(By.css('button[title="Settings"], button[title="设置"], button[title="設定"], button[title="Настройки"]')),
  navigation: settings.element(By.role('navigation')).element(By.role('button', { name: /^(浏览器|Browser|ブラウザ|Браузер)$/ })),
  title,
  modes: card.elements(By.css('button.rounded-xl.text-left')),
  mode: (name: RegExp) => card.element(By.role('button', { name })),
  selectedModes: card.elements(By.css('button.rounded-xl.text-left.border-primary')),
  current: (name: RegExp) => card.element(By.role('button', { name })).element(By.xpath('.//div[text()="当前" or text()="Current" or text()="現在" or text()="Текущий"]')),
  explanations: card.elements(By.css('p.text-lg.font-semibold')),
  extensionActions: card.elements(By.role('button', { name: /^(打开 chrome:\/\/extensions|Open chrome:\/\/extensions|chrome:\/\/extensions を開く|Открыть chrome:\/\/extensions)$/ })),
  extensionSteps: card.elements(By.css('div.flex.h-8.w-8.rounded-full')),
};

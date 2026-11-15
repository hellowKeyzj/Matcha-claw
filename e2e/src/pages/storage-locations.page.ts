import { By, PageElement } from '@serenity-js/web';

const settings = PageElement.located(By.css('[data-testid="settings-page"]'));
const title = settings.element(By.role('heading', { level: 3, name: /^(数据位置|Data location|データの保存先|Расположение данных)$/ }));
const card = title.element(By.xpath('parent::div/parent::div'));
const directory = (name: RegExp) => card.element(By.role('heading', { level: 4, name })).element(By.xpath('parent::div/parent::div'));

export const StorageLocationsPage = {
  openSettings: PageElement.located(By.css('button[title="Settings"], button[title="设置"], button[title="設定"], button[title="Настройки"]')),
  settings,
  navigation: settings.element(By.role('navigation')).element(By.role('button', { name: /^(数据位置|Data location|データの保存先|Расположение данных)$/ })),
  title,
  directoryHeadings: card.elements(By.role('heading', { level: 4 })),
  paths: card.elements(By.css('p[dir="ltr"]')),
  desktop: directory(/^(桌面应用|Desktop app|デスクトップアプリ|Настольное приложение)$/).element(By.css('p[dir="ltr"]')),
  host: directory(/^(应用服务|Application services|アプリサービス|Сервисы приложения)$/).element(By.css('p[dir="ltr"]')),
  openClaw: directory(/^OpenClaw$/).element(By.css('p[dir="ltr"]')),
  matchaAgent: directory(/^Matcha Agent$/).element(By.css('p[dir="ltr"]')),
  openButtons: card.elements(By.role('button', { name: /^(打开文件夹：|Open folder: |フォルダーを開く：|Открыть папку: )/ })),
  disabledOpenButtons: card.elements(By.css('button[disabled], button[aria-busy="true"]')),
  alerts: card.elements(By.role('alert')),
};

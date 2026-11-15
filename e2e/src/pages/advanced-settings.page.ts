import { By, PageElement } from '@serenity-js/web';

const settings = PageElement.located(By.css('[data-testid="settings-page"]'));
const advanced = settings.element(By.role('heading', { level: 3, name: /^(高级|Advanced|詳細設定|Дополнительные)$/ }));
const developer = settings.element(By.role('heading', { level: 3, name: /^(开发者|Developer|開発者|Разработчик)$/ }));
const developerCard = developer.element(By.xpath('parent::div/parent::div'));
const viewerControls = developerCard.element(By.xpath('.//label[text()="埋点查看器" or text()="Telemetry Viewer" or text()="テレメトリビューア" or text()="Просмотр телеметрии"]/parent::div/parent::div'));
const viewer = developerCard.element(By.css('div.space-y-3.rounded-lg.border.p-3'));

export const AdvancedSettingsPage = {
  openSettings: PageElement.located(By.css('button[title="Settings"], button[title="设置"], button[title="設定"], button[title="Настройки"]')),
  settings,
  navigation: settings.element(By.role('navigation')).element(By.role('button', { name: /^(高级|Advanced|詳細設定|Дополнительные)$/ })),
  advanced,
  toggle: advanced.element(By.xpath('parent::div/parent::div')).element(By.role('switch')),
  developerTitles: settings.elements(By.role('heading', { level: 3, name: /^(开发者|Developer|開発者|Разработчик)$/ })),
  viewerToggle: viewerControls.element(By.role('button')),
  viewer,
  viewers: developerCard.elements(By.css('div.space-y-3.rounded-lg.border.p-3')),
  historyOnly: viewer.element(By.role('switch')),
  sample: viewer.element(By.css('input[type="number"]')),
  allTime: viewer.element(By.role('button', { name: /^(全部|All|すべて)$/ })),
  fiveMinutes: viewer.element(By.role('button', { name: /^(5 分钟|5m|5分)$/ })),
  fifteenMinutes: viewer.element(By.role('button', { name: /^(15 分钟|15m|15分)$/ })),
  sixtyMinutes: viewer.element(By.role('button', { name: /^(60 分钟|60m|60分)$/ })),
  sortCount: viewer.element(By.role('button', { name: /^(次数|count|回数)$/ })),
  sortAverage: viewer.element(By.role('button', { name: /^(均值|avg|平均)$/ })),
  sortP95: viewer.element(By.role('button', { name: /^(P95|p95)$/ })),
  sortP99: viewer.element(By.role('button', { name: /^(P99|p99)$/ })),
  direction: viewer.element(By.role('button', { name: /^(降序|desc|降順|升序|asc|昇順)$/ })),
};

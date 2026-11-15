import { By, PageElement, PageElements } from '@serenity-js/web';

const heading = PageElement.located(By.role('heading', { level: 1, name: /^(Messaging Channels|消息频道|メッセージングチャンネル|Каналы сообщений)$/ }));
const runtimeSelector = heading.element(By.xpath('..'));
const available = PageElement.located(By.role('heading', { level: 2, name: /^(Available Channels|可用频道|利用可能なチャンネル|Доступные каналы)$/ }));
const add = /^(Add Channel|添加频道|チャンネルを追加|Добавить канал)$/;
const catalogTitle = By.role('heading', { level: 3, name: add });
const catalog = PageElement.located(catalogTitle).element(By.xpath('../../../..'));
const bindingTitle = By.role('heading', { level: 3, name: '微信 · Matcha 原生绑定', exact: true });
const binding = PageElement.located(bindingTitle).element(By.xpath('../../..'));

export const ChannelsPage = {
  navigation: PageElement.located(By.css('aside nav a[href="#/channels"]')).describedAs('sidebar Channels navigation'),
  heading,
  total: PageElement.located(By.xpath('//span[strong and (contains(., "频道总数") or contains(., "Total Channels") or contains(., "全チャンネル") or contains(., "Всего каналов"))]/strong'))
    .describedAs('configured channel count'),
  available,
  runtime: (runtime: 'openclaw' | 'matcha-agent') => runtimeSelector.element(By.role('radio', { name: runtime === 'openclaw' ? 'OpenClaw' : 'Matcha Agent', exact: true })),
  add: PageElement.located(By.role('button', { name: add })),
  availableNames: available.element(By.xpath('../../..')).elements(By.css(':scope > div:last-child > button > div:nth-child(2) > p:first-child')),
  catalogTitles: PageElements.located(catalogTitle),
  catalogNames: catalog.elements(By.css('button > p:first-of-type')),
  catalogClose: catalog.element(By.css(':scope > div:first-child > button')).describedAs('close Add Channel catalog'),
  bindingTitles: PageElements.located(bindingTitle),
  bindingId: binding.element(By.id('weixin-binding')),
  bindingAgent: binding.element(By.id('weixin-agent')),
  bindingAgents: binding.elements(By.css('#weixin-agent > option:not([value=""])')),
  bindingSession: binding.element(By.id('weixin-session')),
  bindingEnabled: binding.element(By.role('checkbox', { name: '下次会话启动时启用' })),
  bindingSave: binding.element(By.role('button', { name: '保存绑定', exact: true })),
  bindingLogin: binding.element(By.role('button', { name: '原生登录', exact: true })),
  bindingClose: binding.element(By.role('button', { name: '关闭微信绑定', exact: true })),
  openClawSelected: runtimeSelector.element(By.css('[role="radiogroup"] [role="radio"][aria-label="OpenClaw"][aria-checked="true"], [role="img"][aria-label="OpenClaw"]')),
  matchaSelected: runtimeSelector.element(By.css('[role="radiogroup"] [role="radio"][aria-label="Matcha Agent"][aria-checked="true"], [role="img"][aria-label="Matcha Agent"]')),
  loadErrors: PageElements.located(By.css('main [class~="border-destructive"]')),
  body: PageElement.located(By.css('body')),
};

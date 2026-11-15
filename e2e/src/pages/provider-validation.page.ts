import type { Answerable } from '@serenity-js/core';
import { By, PageElement, PageElements } from '@serenity-js/web';

const main = PageElement.located(By.css('main'));
const dialogSelector = By.role('dialog', { name: /^(添加 AI 提供商|Add AI Provider|编辑提供商|Edit provider)$/ });
const dialogs = PageElements.located(dialogSelector);
const dialog = PageElement.located(dialogSelector);
const providerToggle = main.element(By.role('button', { name: /^(模型|Models)$/ }));
const providers = providerToggle.element(By.xpath('ancestor::div[3]'));
const header = (label: Answerable<string>) => providers.element(By.role('heading', { name: label, exact: true, level: 3 }));
const card = (label: Answerable<string>) => header(label).element(By.xpath('ancestor::div[4]'));
const modelInputs = dialog.elements(By.role('textbox', { name: /^(模型 ID|Model ID)$/ }));

export const ProviderValidationPage = {
  navigation: PageElement.located(By.css('aside a[href="#/providers"]')),
  heading: main.element(By.role('heading', { name: /^(模型|Models)$/, level: 1 })),
  providerToggle,
  add: providers.element(By.role('button', { name: /^(添加提供商|Add Provider)$/ })),
  refresh: providers.element(By.role('button', { name: /^(刷新|Refresh)$/ })),
  dialog, dialogs,
  custom: dialog.element(By.role('button', { name: /(自定义|Custom)$/ })),
  ollama: dialog.element(By.role('button', { name: /Ollama$/ })),
  name: dialog.element(By.id('provider-name')),
  apiKey: dialog.element(By.id('provider-secret')),
  apiKeys: dialog.elements(By.id('provider-secret')),
  apiKeyLabels: dialog.elements(By.css('label[for="provider-secret"]')),
  baseUrl: dialog.element(By.id('provider-endpoint')),
  protocol: dialog.element(By.id('provider-protocol')),
  kind: dialog.element(By.id('provider-kind')),
  submit: dialog.element(By.css('footer')).element(By.role('button', { name: /^(保存|Save)$/ })),
  cancel: dialog.element(By.css('header')).element(By.role('button', { name: /^(取消|Cancel)$/ })),
  invalidKey: dialog.element(By.role('alert')).describedAs('the unified provider form validation error'),
  formErrors: dialog.elements(By.role('alert')),
  body: PageElement.located(By.css('body')),
  header,
  headers: (label: Answerable<string>) => providers.elements(By.role('heading', { name: label, exact: true, level: 3 })),
  edit: (label: Answerable<string>) => card(label).element(By.role('button', { name: /^(编辑|Edit)$/ })),
  delete: (label: Answerable<string>) => card(label).element(By.css('button[title="删除提供商"], button[title="Delete provider"]')),
  modelSummary: (label: Answerable<string>) => card(label).element(By.css('p.font-mono')),
  addModel: dialog.element(By.role('button', { name: /^(添加模型|Add model)$/ })),
  modelInputs,
  lastModelChat: modelInputs.last().element(By.xpath('../..')).element(By.role('button', { name: /^(聊天|Chat)$/ })),
};

import { By, PageElement, PageElements } from '@serenity-js/web';
import { AdvancedSettingsPage } from './advanced-settings.page.js';

const title = /^(团队提示词|Team prompts|チームのプロンプト|Промпты команды)$/;
const discussionBody = /^(任务讨论 · 正文提示词|Discussion · Body prompt|タスク相談 · 本文のプロンプト|Обсуждение · Текст — промпт)$/;
const navigation = AdvancedSettingsPage.settings.element(By.role('navigation'));
const entry = By.role('button', { name: title });
const panel = AdvancedSettingsPage.settings.element(By.role('region', { name: title }));
const dialog = By.role('dialog', { name: discussionBody });
const footer = PageElement.located(By.css('.team-prompts-save-bar'));
const discard = By.role('button', { name: /^(放弃更改|Discard changes|変更を破棄|Отменить изменения)$/ });
const previewSelector = '.team-prompts-preview > pre';

export const TeamPromptsPage = {
  navigation: navigation.element(entry), navigationEntries: navigation.elements(entry),
  discussion: panel.element(By.role('tab', { name: /^(任务讨论|Discussion|タスク相談|Обсуждение)$/ })),
  design: panel.element(By.role('tab', { name: /^(工作流设计|Workflow design|ワークフロー設計|Проектирование)$/ })),
  execution: panel.element(By.role('tab', { name: /^(节点执行|Node execution|ノード実行|Выполнение узлов)$/ })),
  repair: panel.element(By.role('tab', { name: /^(完成补答|Result repair|結果の修復|Исправление ответа)$/ })),
  introduction: panel.element(By.role('tab', { name: /^(成员介绍|Member introductions|メンバー紹介|Участники)$/ })),
  rule: panel.element(By.role('combobox', { name: /^(选择规则|Select rule|ルールを選択|Выбрать правило)$/ })),
  example: panel.element(By.role('combobox', { name: /^(预览情形|Preview scenario|プレビュー条件|Сценарий примера)$/ })),
  editor: PageElement.located(By.role('textbox', { name: discussionBody })),
  designEditor: panel.element(By.role('textbox', { name: /^(工作流设计 · 正文提示词|Workflow design · Body prompt|ワークフロー設計 · 本文のプロンプト|Проектирование · Текст — промпт)$/ })),
  introductionEditor: panel.element(By.css('textarea.team-prompts-body')),
  restoreDefault: panel.element(By.role('button', { name: /^(恢复此项默认|Restore this default|この項目を既定に戻す|Вернуть стандартный текст)$/ })),
  dialogs: PageElements.located(dialog),
  expand: panel.element(By.role('button', { name: /^(展开编辑器|Expand editor|エディターを拡大|Развернуть редактор)$/ })),
  collapse: PageElement.located(dialog).element(By.role('button', { name: /^(收起编辑器|Collapse editor|エディターを縮小|Свернуть редактор)$/ })),
  edit: PageElement.located(By.css('.team-prompts-modes')).element(By.role('button', { name: /^(编辑|Edit|編集|Редактор)$/ })),
  preview: panel.element(By.role('button', { name: /^(拼装示例|Assembled example|組み立て例|Пример сборки)$/ })),
  // Check the scroll pane: Serenity's visibility check hit-tests the center of long, clipped text.
  previewOutput: panel.element(By.css('.team-prompts-preview:has(> pre:visible)')), previewSelector,
  save: footer.element(By.role('button', { name: /^(保存修改|Save changes|変更を保存|Сохранить)$/ })),
  saveStatus: footer.element(By.role('status')),
  discard: footer.element(discard), discards: footer.elements(discard),
  alerts: footer.elements(By.role('alert')),
};

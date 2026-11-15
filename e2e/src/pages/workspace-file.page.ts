import type { Answerable } from '@serenity-js/core';
import { By, PageElement, PageElements } from '@serenity-js/web';
import { WorkspaceTabsPage } from './workspace-tabs.page.js';

const host = WorkspaceTabsPage.host;
const workspaceTitle = /^(工作区|Workspace|ワークスペース|Рабочая папка)$/;
const workspaceSelector = '[role="tab"][data-page-id=' + JSON.stringify(JSON.stringify(['files', 'workspace'])) + ']';
const tree = host.element(By.role('tabpanel', { name: /^(工作区|Workspace|ワークスペース|Рабочая папка)(?:\s|$)/ })).element(By.css('[data-testid="workspace-browser-body"]'));
const htmlFrame = 'iframe[data-testid="html-preview-frame"]';
const visiblePanelSelector = '[data-testid="chat-workspace-host"] [role="tabpanel"]:not([hidden])';
const textPreviewBody = '[data-stable-scroll] pre';
const markdownPreviewSelector = `${visiblePanelSelector} .chat-markdown`;
const markdownPreview = host.element(By.css('[role="tabpanel"]:not([hidden]) .chat-markdown'));
const openErrorSelector = By.xpath('//li[@data-sonner-toast and @data-type="error" and @data-visible="true" and @data-removed="false"][.//*[@data-title][starts-with(., "打开文件失败：") or starts-with(., "Failed to open file:") or starts-with(., "ファイルを開けませんでした:") or starts-with(., "Не удалось открыть файл:")]]');
const openError = PageElement.located(openErrorSelector);
const previewLimitNotice = host.element(By.xpath('.//p[normalize-space(.)="文件过大，已禁用内置预览。" or normalize-space(.)="This file is too large for inline preview." or normalize-space(.)="ファイルが大きすぎるため、内蔵プレビューを無効化しました。" or normalize-space(.)="Файл слишком большой для встроенного предпросмотра."]'));
const previewLimitActions = previewLimitNotice.element(By.xpath('..'));
const revealLabel = /^(定位文件|Reveal|場所を表示|Показать в папке)$/;
const openExternallyLabel = /^(系统打开|Open externally|外部で開く|Открыть вне приложения)$/;
const visiblePanel = host.element(By.css('[role="tabpanel"]:not([hidden])'));

export const WorkspaceFilePage = {
  previewLimitNotice,
  previewLimitOpenExternally: previewLimitActions.element(By.role('button', { name: openExternallyLabel })),
  previewLimitReveal: previewLimitActions.element(By.role('button', { name: revealLabel })),
  previewReveal: visiblePanel.element(By.role('button', { name: revealLabel })),
  previewOpenExternally: visiblePanel.element(By.role('button', { name: openExternallyLabel })),
  visibleTextPreviews: host.elements(By.css(`[role="tabpanel"]:not([hidden]) ${textPreviewBody}`)),
  tabs: host.elements(By.css('[role="tab"][data-page-id]')),
  workspaceTitle,
  launcher: host.element(By.role('button', { name: workspaceTitle })),
  workspaceDirectorySelector: `[data-testid="chat-workspace-host"] ${workspaceSelector}`,
  workspaceTab: WorkspaceTabsPage.sideTab(workspaceSelector),
  workspaceTabs: WorkspaceTabsPage.tabs(workspaceSelector),
  closeWorkspace: WorkspaceTabsPage.closeSideTab(workspaceSelector),
  openInFileManager: tree.element(By.role('button', { name: /^(在文件管理器中打开|Open workspace folder|ワークスペースのフォルダを開く|Открыть рабочую папку)$/ })),
  refresh: tree.element(By.role('button', { name: /^(刷新|Refresh|更新|Обновить)$/ })),
  directoryStatuses: tree.elements(By.role('status')),
  directoryErrorPath: tree.element(By.role('status')).element(By.css('p:first-child')),
  directoryErrorMessage: tree.element(By.role('status')).element(By.css('p:nth-child(2)')),
  retryDirectory: tree.element(By.role('status')).element(By.role('button', { name: /^(刷新|Refresh|更新|Обновить)$/ })),
  openErrorToasts: PageElements.located(openErrorSelector),
  openErrorTitle: openError.element(By.css('[data-title]')),
  openErrorDescription: openError.element(By.css('[data-description]')),
  dismissOpenError: openError.element(By.css('[data-close-button]')),
  nodes: (name: Answerable<string>) => tree.elements(By.role('button', { name, exact: true })),
  node: (name: Answerable<string>) => tree.element(By.role('button', { name, exact: true })),
  directoryWithoutChildren: (name: Answerable<string>) => tree.element(By.role('button', { name, exact: true })).element(By.css('span:empty')),
  nodeAtPath: (selector: Answerable<string>) => tree.element(By.css(selector)),
  htmlFrames: host.elements(By.css(htmlFrame)),
  htmlFrameSelector: `[data-testid="chat-workspace-host"] ${htmlFrame}`,
  pdfFrameSelector: '[data-testid="chat-workspace-host"] [data-testid="pdf-viewer"] iframe',
  videoPlayerSelector: `${visiblePanelSelector} video`,
  textPreviewSelector: `${visiblePanelSelector} ${textPreviewBody}`,
  activeTextPreview: host.element(By.css(`[role="tabpanel"]:not([hidden]) ${textPreviewBody}`)),
  textPreviewBody,
  markdownPreviewSelector,
  markdownHeading: markdownPreview.element(By.css('h1')),
  markdownSummary: markdownPreview.element(By.css('details > summary')),
  markdownChecklist: markdownPreview.elements(By.css('details li')),
  openMarkdownDisclosures: markdownPreview.elements(By.css('details[open]')),
  visiblePanelSelector,
};

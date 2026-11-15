import { By, PageElement } from '@serenity-js/web';
import { WorkspaceFilePage } from './workspace-file.page.js';

const selector = `${WorkspaceFilePage.visiblePanelSelector} [data-testid="monaco-viewer"]`;
const preview = PageElement.located(By.css(selector));
const find = preview.element(By.css('.find-widget[aria-hidden="false"]'));

export const WorkspaceCodePage = {
  selector,
  firstLine: preview.element(By.css('.view-lines > .view-line:first-child')),
  findWidgets: preview.elements(By.css('.find-widget[aria-hidden="false"]')),
  search: find.element(By.role('textbox', { name: 'Find', exact: true })),
  previous: find.element(By.role('button', { name: /^Previous Match\b/ })),
  next: find.element(By.role('button', { name: /^Next Match\b/ })),
  replace: find.element(By.css('[role="button"][aria-label="Toggle Replace"]')),
  matches: find.element(By.css('.matchesCount')),
};

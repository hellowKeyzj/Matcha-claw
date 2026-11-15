import { By, PageElement } from '@serenity-js/web';
import { WorkspaceFilePage } from './workspace-file.page.js';

const selector = `${WorkspaceFilePage.visiblePanelSelector} [data-testid="sheet-viewer"]`;
const viewer = PageElement.located(By.css(selector));
const previous = 'button:has(> svg.lucide-chevron-left)';

export const WorkspaceSheetPage = {
  selector,
  sheet: (name: string) => viewer.element(By.role('button', { name, exact: true })),
  previous: viewer.element(By.css(previous)).describedAs('previous workbook page'),
  next: viewer.element(By.css('button:has(> svg.lucide-chevron-right)')).describedAs('next workbook page'),
  position: viewer.element(By.css(`${previous} + span`)).describedAs('workbook page position'),
};

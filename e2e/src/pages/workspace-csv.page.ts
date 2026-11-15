import { By } from '@serenity-js/web';
import { WorkspaceTabsPage } from './workspace-tabs.page.js';

const preview = WorkspaceTabsPage.host.element(By.role('tabpanel', { name: /^样本\.csv(?:\s|$)/ }));

export const WorkspaceCsvPage = {
  preview,
  tables: preview.elements(By.role('table')),
  headers: preview.elements(By.role('columnheader')),
  rows: preview.elements(By.css('table > tbody > tr')),
  cells: (index: number) => preview.elements(By.css(`table > tbody > tr:nth-child(${index + 1}) > td`)),
};

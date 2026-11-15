import { notes } from '@serenity-js/core';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';

type PreviewNotes = { applicationDevelopmentPreview: { developmentId: string; name: string } };
const preview = () => notes<PreviewNotes>().get('applicationDevelopmentPreview');

export const DevelopmentPreviewWasPrepared = () => notes<PreviewNotes>().has('applicationDevelopmentPreview');
export const DevelopmentPreviewInstance = () => preview().name.as(name => `li button:text-matches(${JSON.stringify(`^${name} · (开发中|Developing|開発中|Разработка)$`)})`);
export const DevelopmentPreviewTab = () => preview().developmentId.as(id =>
  `[role="tab"][data-page-id=${JSON.stringify(JSON.stringify([`application-development:${id}`, 'counter']))}]`,
);
export const DevelopmentPreviewFrameCount = () => WorkspaceTabsPage.frames(preview().name.as(name => `iframe[title=${JSON.stringify(name)}]`)).count();

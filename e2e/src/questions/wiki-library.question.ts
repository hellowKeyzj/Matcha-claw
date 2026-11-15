import { Question, notes } from '@serenity-js/core';
import { Attribute, Text, Value } from '@serenity-js/web';
import { AccountPage } from '../pages/account.page.js';
import { WikiLibraryPage } from '../pages/wiki-library.page.js';

type WikiNotes = {
  wikiLibraryCatalog: { currentProjectId: string | null; projects: { title: string; rootPath: string; openedAtMs: number; isCurrent: boolean }[] };
  wikiLibraryDraft: { name: string; path: string };
  wikiLibraryForm: { path: string; name: string; template: string };
  wikiLibrarySearch: string;
  wikiLibrarySidebarCollapsed: boolean;
  wikiLibraryTemplateCount: number;
  wikiLibraryUnchanged: boolean;
};

export const WikiLibraryDraft = () => notes<WikiNotes>().get('wikiLibraryDraft');
export const WikiLibraryForm = () => notes<WikiNotes>().get('wikiLibraryForm');
export const WikiLibraryFormWasSaved = () => notes<WikiNotes>().has('wikiLibraryForm');
export const WikiLibrarySearchWasSaved = () => notes<WikiNotes>().has('wikiLibrarySearch');
export const WikiLibraryOriginalSearch = () => notes<WikiNotes>().get('wikiLibrarySearch');
export const WikiLibrarySidebarWasCollapsed = () => notes<WikiNotes>().get('wikiLibrarySidebarCollapsed');
export const WikiLibrarySidebarIsCollapsed = () => AccountPage.expandSidebar.isVisible();
export const WikiLibraryUnchanged = () => notes<WikiNotes>().get('wikiLibraryUnchanged');
export const WikiLibraryTemplateCount = () => notes<WikiNotes>().get('wikiLibraryTemplateCount');
export const WikiLibraryBaselineWasSaved = () => notes<WikiNotes>().has('wikiLibraryCatalog');

export const WikiLibraryResearchIsSelected = () => Question.about('the research template is selected in the draft', async actor =>
  /^(研究|Research)$/.test(await actor.answer(Text.of(WikiLibraryPage.selectedTemplate))),
);

export const WikiLibraryInitialForm = () => Question.about('the original new-library form without submitting it', async actor => ({
  path: await actor.answer(Value.of(WikiLibraryPage.folderInput)),
  name: await actor.answer(Value.of(WikiLibraryPage.name)),
  template: await actor.answer(Text.of(WikiLibraryPage.selectedTemplate)),
}));

export const WikiLibraryCatalogMatchesUi = () => Question.about('the library table matches public titles, paths, recent ordering and current markers', async actor => {
  const value = await actor.answer(notes<WikiNotes>().get('wikiLibraryCatalog'));
  const expected = [...value.projects].sort((left, right) => right.openedAtMs - left.openedAtMs);
  return await actor.answer(Attribute.called('aria-busy').of(WikiLibraryPage.body)) === 'false'
    && JSON.stringify(await actor.answer(Text.ofAll(WikiLibraryPage.names))) === JSON.stringify(expected.map(project => project.title))
    && JSON.stringify(await actor.answer(Text.ofAll(WikiLibraryPage.paths))) === JSON.stringify(expected.map(project => project.rootPath))
    && await actor.answer(WikiLibraryPage.rows.count()) === expected.length
    && await actor.answer(WikiLibraryPage.current.count()) === expected.filter(project => project.isCurrent).length;
});

export const WikiLibraryEmptyStateMatchesUi = () => Question.about('the empty or no-matching-libraries message matches this catalog', async actor => {
  const value = await actor.answer(notes<WikiNotes>().get('wikiLibraryCatalog'));
  const expected = value.projects.length > 0 ? /^(搜索无匹配资料库|No matching libraries)$/ : /^(无记录|No records)$/;
  return expected.test(await actor.answer(Text.of(WikiLibraryPage.empty)));
});

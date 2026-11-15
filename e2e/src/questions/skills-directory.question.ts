import { Question, notes } from '@serenity-js/core';
import { Attribute, Selected, Text, Value } from '@serenity-js/web';
import { AccountPage } from '../pages/account.page.js';
import { SkillsDirectoryPage } from '../pages/skills-directory.page.js';

type Ui = { search: string; source: string; status: string; list: boolean; runtime: string; sidebarCollapsed: boolean };
type DirectoryNotes = { skillsDirectory: { targets: { id: string; name: string }[]; noMatch: string }; skillsDirectoryUi: Ui; skillsDirectoryPreviousRuntime: string; skillsDirectorySidebar: boolean; skillsDirectoryExpectedNames: string[]; skillsDirectoryUnchanged: boolean };

export const SkillsDirectoryTarget = (runtime: 'openclaw' | 'matcha-agent') => notes<DirectoryNotes>().get('skillsDirectory').as(state => runtime === 'openclaw' ? state.targets[0] : state.targets[1]);
export const SkillsDirectoryNoMatch = () => notes<DirectoryNotes>().get('skillsDirectory').noMatch;
export const SkillsDirectoryNames = () => Text.ofAll(SkillsDirectoryPage.names);
export const SkillsDirectoryExpectedNames = () => notes<DirectoryNotes>().get('skillsDirectoryExpectedNames');
export const SkillsDirectorySidebarCollapsed = () => AccountPage.expandSidebar.isVisible();
export const SkillsDirectorySelectedRuntime = () => Attribute.called('aria-label').of(SkillsDirectoryPage.selectedRuntime);
export const SkillsDirectoryUi = () => notes<DirectoryNotes>().get('skillsDirectoryUi');
export const SkillsDirectoryUiSaved = () => notes<DirectoryNotes>().has('skillsDirectoryUi');
export const SkillsDirectoryUnchanged = () => notes<DirectoryNotes>().get('skillsDirectoryUnchanged');
export const SkillsDirectoryUiState = () => Question.about('the original Skills directory filters, view, runtime and sidebar', async actor => ({
  search: await actor.answer(Value.of(SkillsDirectoryPage.search)), source: await actor.answer(Selected.valueOf(SkillsDirectoryPage.source)),
  status: await actor.answer(Selected.valueOf(SkillsDirectoryPage.status)),
  list: await actor.answer(Attribute.called('aria-pressed').of(SkillsDirectoryPage.list)) === 'true',
  runtime: await actor.answer(notes<DirectoryNotes>().get('skillsDirectoryPreviousRuntime')),
  sidebarCollapsed: await actor.answer(notes<DirectoryNotes>().get('skillsDirectorySidebar')),
}));
export const SkillsDirectoryObservation = () => Question.about('the actual Skills directory filters, count, errors and view controls', async actor => ({
  runtime: await actor.answer(SkillsDirectorySelectedRuntime()), search: await actor.answer(Value.of(SkillsDirectoryPage.search)),
  source: await actor.answer(Selected.valueOf(SkillsDirectoryPage.source)),
  status: await actor.answer(SkillsDirectoryPage.status.isPresent()) ? await actor.answer(Selected.valueOf(SkillsDirectoryPage.status)) : null,
  list: await actor.answer(Attribute.called('aria-pressed').of(SkillsDirectoryPage.list)) === 'true',
  grid: await actor.answer(Attribute.called('aria-pressed').of(SkillsDirectoryPage.grid)) === 'true',
  count: await actor.answer(Text.of(SkillsDirectoryPage.count)), catalogCount: await actor.answer(Text.of(SkillsDirectoryPage.catalogCount)),
  sourceOptions: await actor.answer(Text.ofAll(SkillsDirectoryPage.sourceOptions)), errors: await actor.answer(Text.ofAll(SkillsDirectoryPage.errors)),
  empty: await actor.answer(Text.ofAll(SkillsDirectoryPage.empty)), emptyDescription: await actor.answer(Text.ofAll(SkillsDirectoryPage.emptyDescription)),
}));
export const SkillsDirectoryDetailObservation = () => Question.about('the exact native Skills detail identity, public fields and runtime-specific controls', async actor => ({
  title: await actor.answer(Text.of(SkillsDirectoryPage.detailTitle)), description: await actor.answer(Text.of(SkillsDirectoryPage.detailDescription)),
  version: await actor.answer(Text.of(SkillsDirectoryPage.detailVersion)), path: await actor.answer(Value.of(SkillsDirectoryPage.detailPath)),
  configTabs: await actor.answer(SkillsDirectoryPage.detailConfig.count()), switches: await actor.answer(SkillsDirectoryPage.detailSwitches.count()),
}));

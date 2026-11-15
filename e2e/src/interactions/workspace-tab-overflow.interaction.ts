import { Ensure, equals, matches } from '@serenity-js/assertions';
import { Duration, Interaction, Question, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Press, isActive, isVisible } from '@serenity-js/web';
import { IabBrowserTools } from '../abilities/iab-browser-tools.ability.js';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

const pageNumber = (page: 1 | 2) => new RegExp(`^(?:第 ${page} / 2 页|Page ${page} of 2|${page} / 2 ページ|Страница ${page} из 2)$`);
type Fixture = Awaited<ReturnType<Subagents['prepareWorkspaceTabOverflow']>>;
type Opened = { id: string | null; path: string | null; panel: string | null };
type OverflowNotes = { workspaceFile: Fixture['fixture']; workspaceOverflow: Fixture; workspaceOverflowOpened: Opened[]; workspaceOverflowDirectory: string };

export const PrepareWorkspaceTabOverflow = () => Interaction.where('#actor prepares distinct text originals under the confirmed managed workspace', async actor => {
  const values = await actor.abilityTo(Subagents).prepareWorkspaceTabOverflow();
  await notes<OverflowNotes>().set('workspaceFile', values.fixture).performAs(actor);
  await notes<OverflowNotes>().set('workspaceOverflow', values).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

const overflowState = (subagents: Subagents) => subagents.observeWorkspaceTabOverflow(
  WorkspaceTabsPage.sideTabItemsSelector, WorkspaceFilePage.textPreviewSelector, WorkspaceTabsPage.sideOverflowSelector(51),
);

export const OpenWorkspaceTabOverflow = () => Interaction.where('#actor opens 50 distinct files through the actual tree to cross the side-tab limit', async actor => {
  const subagents = actor.abilityTo(Subagents);
  const saved = notes<OverflowNotes>();
  const { fixture, names } = await actor.answer(saved.get('workspaceOverflow'));
  const opened: Opened[] = [];
  const directory = await actor.answer(Attribute.called('title').of(WorkspaceFilePage.workspaceTab));
  const directoryTitle = directory?.split(' · ')[0] ?? '';
  await Ensure.that(directoryTitle, matches(WorkspaceFilePage.workspaceTitle)).performAs(actor);
  await saved.set('workspaceOverflowDirectory', directoryTitle).performAs(actor);
  const actedAt = Date.now();
  for (const [index, name] of names.entries()) {
    await Click.on(WorkspaceFilePage.workspaceTab).performAs(actor);
    const file = WorkspaceFilePage.node(name);
    const path = await actor.answer(Attribute.called('data-path').of(file));
    await Click.on(file).performAs(actor);
    const tab = WorkspaceTabsPage.activeSideTab;
    const id = Attribute.called('data-page-id').of(tab);
    await Wait.until(id.as(value => value?.endsWith(`,"${fixture.directory}/${name}"]`) ?? false), equals(true)).performAs(actor);
    opened.push({ id: await actor.answer(id), path, panel: await actor.answer(Attribute.called('aria-controls').of(tab)) });
    if (index === names.length - 2 || index === names.length - 1) {
      const boundary = await overflowState(subagents);
      await subagents.recordWorkspaceTabOverflowOpening(opened, fixture, names, actedAt, boundary);
      const belowLimit = index === names.length - 2;
      await Ensure.that(boundary.tabs.length, equals(belowLimit ? 50 : 40)).performAs(actor);
      if (belowLimit) await Ensure.that(WorkspaceTabsPage.sideOverflowButtons.count(), equals(0)).performAs(actor);
      else await Ensure.that(WorkspaceTabsPage.sideOverflow(51), isVisible()).performAs(actor);
    }
  }
  await saved.set('workspaceOverflowOpened', opened).performAs(actor);
});

export const BrowseWorkspaceTabOverflow = () => Interaction.where('#actor uses the real two-page overflow menu to switch to an off-strip tab and cancels a later choice', async actor => {
  const saved = notes<OverflowNotes>();
  const { fixture, names } = await actor.answer(saved.get('workspaceOverflow'));
  const opened = await actor.answer(saved.get('workspaceOverflowOpened'));
  const directory = await actor.answer(saved.get('workspaceOverflowDirectory'));
  const subagents = actor.abilityTo(Subagents);
  const tools = actor.abilityTo(IabBrowserTools);
  const trigger = WorkspaceTabsPage.sideOverflow(51);
  const expanded = Attribute.called('aria-expanded').of(trigger);
  const [firstText, lastText] = await subagents.readWorkspaceTabOverflow(names, fixture);
  const first = opened[0];
  const last = opened.at(-1)!;
  await Wait.until(WorkspaceFilePage.activeTextPreview, isVisible()).performAs(actor);
  const boundary = await overflowState(subagents);
  if (boundary.active.id !== last.id || boundary.tabs.some(tab => tab.id === first.id) || boundary.text !== lastText) {
    throw new Error('The earliest file must be off the visible tab strip while the last original is selected');
  }
  const at = Date.now();
  let after = boundary;
  await Click.on(trigger).performAs(actor);
  try {
    await Wait.upTo(Duration.ofSeconds(8)).until(Question.about('the overflow menu is shown or reports a new error', async () => {
      after = await overflowState(subagents);
      return after.expanded === 'true' || after.errors.some(error => !boundary.errors.includes(error));
    }), equals(true)).performAs(actor);
  } finally {
    await subagents.recordWorkspaceTabOverflow('menu-click', { at, boundary, after });
  }
  if (after.expanded !== 'true') throw new Error(`The workspace overflow menu did not open: ${after.errors.join('; ')}`);
  const page2 = await tools.readWorkspaceChoices();
  await subagents.recordWorkspaceTabOverflow('menu-page-2', page2);
  await Ensure.that(page2.page, matches(pageNumber(2))).performAs(actor);
  await Ensure.that(page2.items.map(item => item.label), equals(names.slice(39))).performAs(actor);
  await Ensure.that(page2.items.filter(item => item.selected).map(item => item.label), equals([names[names.length - 1]])).performAs(actor);
  await tools.turnWorkspaceChoices('previous');
  const page1 = await tools.readWorkspaceChoices();
  await subagents.recordWorkspaceTabOverflow('menu-page-1', page1);
  await Ensure.that(page1.page, matches(pageNumber(1))).performAs(actor);
  await Ensure.that(page1.items.map(item => item.label), equals([directory, ...names.slice(0, 39)])).performAs(actor);
  await Ensure.that(page1.items.filter(item => item.selected).length, equals(0)).performAs(actor);
  await Ensure.that(page1.items.filter(item => item.focused).map(item => item.label), equals([directory])).performAs(actor);
  await tools.selectWorkspaceChoice(names[0]);
  await Wait.until(expanded, equals('false')).performAs(actor);
  await Wait.until(Attribute.called('data-page-id').of(WorkspaceTabsPage.activeSideTab), equals(first.id)).performAs(actor);
  const selected = await overflowState(subagents);
  await subagents.recordWorkspaceTabOverflow('menu-selected', selected);
  if (selected.active.id !== first.id || selected.active.panel !== first.panel || selected.text !== firstText
    || selected.tabs.length !== 40 || selected.tabs.some(tab => tab.id === last.id)) {
    throw new Error('An off-strip selection must reveal the original text tab without moving or duplicating it');
  }
  await Click.on(trigger).performAs(actor);
  await Wait.until(expanded, equals('true')).performAs(actor);
  const active = await tools.readWorkspaceChoices();
  await Ensure.that(active.page, matches(pageNumber(1))).performAs(actor);
  await Ensure.that(active.items.filter(item => item.selected).map(item => item.label), equals([names[0]])).performAs(actor);
  await tools.turnWorkspaceChoices('next');
  const next = await tools.readWorkspaceChoices();
  await Ensure.that(next.page, matches(pageNumber(2))).performAs(actor);
  await Ensure.that(next.items.map(item => item.label), equals(names.slice(39))).performAs(actor);
  await Ensure.that(next.items.filter(item => item.focused).map(item => item.label), equals([names[39]])).performAs(actor);
  await tools.dismissWorkspaceChoices();
  await Wait.until(expanded, equals('false')).performAs(actor);
  await Wait.until(trigger, isActive()).performAs(actor);
  const cancelled = await overflowState(subagents);
  await subagents.recordWorkspaceTabOverflow('menu-cancelled', { active, next, cancelled });
  if (cancelled.active.id !== selected.active.id || cancelled.active.panel !== selected.active.panel || cancelled.text !== selected.text || !cancelled.triggerFocused) {
    throw new Error('Escape must keep the original selected preview and restore focus to the overflow trigger');
  }
});

export const DismissWorkspaceTabOverflow = () => Interaction.where('#actor dismisses only the overflow menu opened for these files', async actor => {
  if (!await actor.answer(notes<OverflowNotes>().has('workspaceOverflowOpened'))) return;
  const trigger = WorkspaceTabsPage.sideOverflow(51);
  const expanded = Attribute.called('aria-expanded').of(trigger);
  if (await actor.answer(WorkspaceTabsPage.sideOverflowButtons.count()) !== 1 || await actor.answer(expanded) !== 'true') return;
  await actor.abilityTo(IabBrowserTools).dismissWorkspaceChoices();
  await Wait.until(expanded, equals('false')).performAs(actor);
});

export const RevealOverflowWorkspaceDirectory = () => Interaction.where('#actor reveals the owned directory through the tab strip before cleanup', async actor => {
  if (await actor.answer(WorkspaceTabsPage.sideOverflowButtons.count()) !== 1) return;
  await Press.the('Home').in(WorkspaceTabsPage.activeSideTab).performAs(actor);
  await Wait.until(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')).performAs(actor);
});

export const RecordOverflowWorkspaceClosed = () => Interaction.where('#actor records the empty original workspace including off-strip panels', async actor => {
  const facts = {
    panels: await actor.answer(WorkspaceTabsPage.panels.count()),
    tabs: await actor.answer(WorkspaceFilePage.tabs.count()),
    overflowButtons: await actor.answer(WorkspaceTabsPage.sideOverflowButtons.count()),
  };
  await actor.abilityTo(Subagents).recordWorkspaceTabOverflow('ui-restored', facts);
  await Ensure.that(facts, equals({ panels: 0, tabs: 0, overflowButtons: 0 })).performAs(actor);
});

import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Navigate, Value, isEnabled, isVisible } from '@serenity-js/web';
import { ConfirmWikiLibraryUnchanged, ReadWikiLibraryBaseline } from '../interactions/wiki-library.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { WikiLibraryPage } from '../pages/wiki-library.page.js';
import {
  WikiLibraryBaselineWasSaved, WikiLibraryCatalogMatchesUi, WikiLibraryDraft, WikiLibraryEmptyStateMatchesUi,
  WikiLibraryForm, WikiLibraryFormWasSaved, WikiLibraryInitialForm, WikiLibraryOriginalSearch, WikiLibraryResearchIsSelected,
  WikiLibrarySearchWasSaved, WikiLibrarySidebarIsCollapsed, WikiLibrarySidebarWasCollapsed, WikiLibraryTemplateCount,
} from '../questions/wiki-library.question.js';
import { EnterChat } from './chat.task.js';

const GoToWikiLibrary = () => Task.where('#actor enters Wiki through the application navigation',
  EnterChat(),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(WikiLibraryPage.navigation),
  Wait.upTo(Duration.ofSeconds(45)).until(WikiLibraryPage.create, isEnabled()),
);

export const OpenWikiLibrary = () => Task.where('#actor opens the library home without selecting or creating a project',
  EnterChat(),
  notes().set('wikiLibrarySidebarCollapsed', WikiLibrarySidebarIsCollapsed()),
  GoToWikiLibrary(),
  notes().set('wikiLibrarySearch', Value.of(WikiLibraryPage.search)),
  ReadWikiLibraryBaseline(),
  Clear.theValueOf(WikiLibraryPage.search),
  Wait.until(WikiLibraryCatalogMatchesUi(), equals(true)),
);

export const BrowseWikiLibrary = () => Task.where('#actor checks the real library table, search, empty results and refresh',
  Enter.theValue(WikiLibraryDraft().name).into(WikiLibraryPage.search),
  Wait.until(WikiLibraryPage.rows.count(), equals(0)),
  Ensure.that(WikiLibraryEmptyStateMatchesUi(), equals(true)),
  Clear.theValueOf(WikiLibraryPage.search),
  Wait.until(WikiLibraryCatalogMatchesUi(), equals(true)),
  Click.on(WikiLibraryPage.refresh),
  Wait.until(WikiLibraryPage.refresh, isEnabled()),
  Wait.until(WikiLibraryCatalogMatchesUi(), equals(true)),
);

export const CancelWikiLibraryCreation = () => Task.where('#actor fills a uniquely named draft, checks required-folder gating and cancels without creating anything',
  Click.on(WikiLibraryPage.create),
  Wait.until(WikiLibraryPage.dialogs.count(), equals(1)),
  Wait.until(WikiLibraryPage.templates.count(), equals(WikiLibraryTemplateCount())),
  notes().set('wikiLibraryForm', WikiLibraryInitialForm()),
  Click.on(WikiLibraryPage.general),
  Clear.theValueOf(WikiLibraryPage.folderInput),
  Ensure.that(WikiLibraryPage.submit.isEnabled(), equals(false)),
  Clear.theValueOf(WikiLibraryPage.name),
  Enter.theValue(WikiLibraryDraft().name).into(WikiLibraryPage.name),
  Ensure.that(WikiLibraryPage.submit.isEnabled(), equals(false)),
  Enter.theValue(WikiLibraryDraft().path).into(WikiLibraryPage.folderInput),
  Wait.until(WikiLibraryPage.submit, isEnabled()),
  Ensure.that(Value.of(WikiLibraryPage.folderInput), equals(WikiLibraryDraft().path)),
  Click.on(WikiLibraryPage.research),
  Ensure.that(WikiLibraryResearchIsSelected(), equals(true)),
  Click.on(WikiLibraryPage.cancel),
  Wait.until(WikiLibraryPage.dialogs.count(), equals(0)),
  ConfirmWikiLibraryUnchanged(),
);

export const ReloadWikiLibrary = () => Task.where('#actor reloads the same Renderer, re-enters Wiki and verifies cancellation left the catalog and current selection untouched',
  Navigate.reloadPage(),
  GoToWikiLibrary(),
  Clear.theValueOf(WikiLibraryPage.search),
  Wait.until(WikiLibraryCatalogMatchesUi(), equals(true)),
  ConfirmWikiLibraryUnchanged(),
);

export const RestoreWikiLibraryUi = () => Task.where('#actor restores the original new-library draft, search and application sidebar without writing project state',
  Check.whether(WikiLibraryPage.dialogs.count(), equals(1)).andIfSo(
    Click.on(WikiLibraryPage.cancel),
    Wait.until(WikiLibraryPage.dialogs.count(), equals(0)),
  ),
  Check.whether(WikiLibrarySearchWasSaved(), equals(true)).andIfSo(
    GoToWikiLibrary(),
    Check.whether(WikiLibraryFormWasSaved(), equals(true)).andIfSo(
      Click.on(WikiLibraryPage.create),
      Wait.until(WikiLibraryPage.dialogs.count(), equals(1)),
      Clear.theValueOf(WikiLibraryPage.folderInput),
      Enter.theValue(WikiLibraryForm().path).into(WikiLibraryPage.folderInput),
      Clear.theValueOf(WikiLibraryPage.name),
      Enter.theValue(WikiLibraryForm().name).into(WikiLibraryPage.name),
      Click.on(WikiLibraryPage.general),
      Ensure.that(WikiLibraryInitialForm(), equals(WikiLibraryForm())),
      Click.on(WikiLibraryPage.cancel),
      Wait.until(WikiLibraryPage.dialogs.count(), equals(0)),
    ),
    Clear.theValueOf(WikiLibraryPage.search),
    Enter.theValue(WikiLibraryOriginalSearch()).into(WikiLibraryPage.search),
    Check.whether(WikiLibraryBaselineWasSaved(), equals(true)).andIfSo(ConfirmWikiLibraryUnchanged()),
    EnterChat(),
    Check.whether(WikiLibrarySidebarWasCollapsed(), equals(true)).andIfSo(
      Check.whether(AccountPage.collapseSidebar, isVisible()).andIfSo(Click.on(AccountPage.collapseSidebar)),
    ),
  ),
);

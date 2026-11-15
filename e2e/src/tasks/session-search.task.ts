import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Press, isActive, isVisible } from '@serenity-js/web';
import { ExpandSessionSearchGroups, ObserveSessionSearch, PrepareSessionSearch, RememberSessionSearch, RestoreSessionSearch } from '../interactions/session-search.interaction.js';
import { SessionSearchPage } from '../pages/session-search.page.js';
import { SessionSearchAgentMode, SessionSearchCases, SessionSearchExpanded, SessionSearchInput, SessionSearchOriginalAgentMode, SessionSearchOriginalModeWasSaved, SessionSearchSidebarWasHidden, SessionSearchSidebarWasSaved, SessionSearchWasSaved } from '../questions/session-search.question.js';
import { EnterChat } from './chat.task.js';

export const RememberUnfilteredSessionList = () => Task.where('#actor opens the Agent list and saves its original visibility, mode and disclosures',
  EnterChat(), notes().set('sessionSearchSidebarHidden', SessionSearchPage.expandSidebar.isVisible()),
  Check.whether(SessionSearchPage.expandSidebar, isVisible()).andIfSo(Click.on(SessionSearchPage.expandSidebar)),
  notes().set('sessionSearchAgentMode', SessionSearchAgentMode()),
  Check.whether(SessionSearchAgentMode(), equals('active')).andIfSo().otherwise(Click.on(SessionSearchPage.agentTab)),
  Wait.until(SessionSearchPage.alerts.count(), equals(0)), RememberSessionSearch(),
);
export const OpenSessionSearch = () => Task.where('#actor saves the original mode and disclosures before opening the session title search',
  RememberUnfilteredSessionList(), PrepareSessionSearch(),
  Click.on(SessionSearchPage.searchButton), Wait.until(SessionSearchPage.searches.count(), equals(1)),
  Ensure.that(SessionSearchPage.search, isActive()), Ensure.that(SessionSearchInput(), equals('')),
);
export const ExerciseSessionSearch = () => Task.where('#actor filters existing session titles case-insensitively, sees an empty result and restores the complete list',
  Enter.theValue(SessionSearchCases().query).into(SessionSearchPage.search), ExpandSessionSearchGroups(),
  Wait.until(SessionSearchPage.rows.count(), equals(SessionSearchCases().matches)), ObserveSessionSearch(SessionSearchCases().query),
  Ensure.that(SessionSearchPage.empty.count(), equals(0)),
  Enter.theValue(SessionSearchCases().noMatch).into(SessionSearchPage.search),
  Wait.until(SessionSearchPage.rows.count(), equals(0)), Wait.until(SessionSearchPage.empty.count(), equals(1)), ObserveSessionSearch(SessionSearchCases().noMatch),
  Clear.theValueOf(SessionSearchPage.search), ExpandSessionSearchGroups(),
  Wait.until(SessionSearchPage.rows.count(), equals(SessionSearchCases().total)), ObserveSessionSearch(''),
  Enter.theValue('   ').into(SessionSearchPage.search),
  Wait.until(SessionSearchPage.rows.count(), equals(SessionSearchCases().total)), ObserveSessionSearch('   '),
  Press.the('Escape'), Wait.until(SessionSearchPage.searches.count(), equals(0)), Ensure.that(SessionSearchExpanded(), equals('false')),
  Ensure.that(SessionSearchPage.searchButton, isActive()),
  Click.on(SessionSearchPage.searchButton), Wait.until(SessionSearchPage.searches.count(), equals(1)),
  Ensure.that(SessionSearchInput(), equals('')), Ensure.that(SessionSearchExpanded(), equals('true')), ObserveSessionSearch(''),
  Click.on(SessionSearchPage.searchButton), Wait.until(SessionSearchPage.searches.count(), equals(0)),
);
export const RestoreSessionSearchUi = () => Task.where('#actor restores the exact original disclosures, selected conversation, mode and sidebar',
  Check.whether(SessionSearchWasSaved(), equals(true)).andIfSo(RestoreSessionSearch()),
  Check.whether(SessionSearchOriginalModeWasSaved(), equals(true)).andIfSo(
    Check.whether(SessionSearchOriginalAgentMode(), equals('inactive')).andIfSo(Click.on(SessionSearchPage.teamTab)),
  ),
  Check.whether(SessionSearchSidebarWasSaved(), equals(true)).andIfSo(
    Check.whether(SessionSearchSidebarWasHidden(), equals(true)).andIfSo(
      Check.whether(SessionSearchPage.collapseSidebar, isVisible()).andIfSo(Click.on(SessionSearchPage.collapseSidebar)),
    ),
  ),
  Check.whether(SessionSearchOriginalModeWasSaved(), equals(true)).andIfSo(
    Ensure.that(SessionSearchAgentMode(), equals(SessionSearchOriginalAgentMode())),
  ),
  Check.whether(SessionSearchSidebarWasSaved(), equals(true)).andIfSo(
    Ensure.that(SessionSearchPage.expandSidebar.isVisible(), equals(SessionSearchSidebarWasHidden())),
  ),
);

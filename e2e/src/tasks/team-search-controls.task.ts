import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait } from '@serenity-js/core';
import { Clear, Click, Enter, Press, isActive } from '@serenity-js/web';
import { ObserveTeamSearchControls, PrepareTeamSearchControls } from '../interactions/team-boundaries.interaction.js';
import { SessionSearchPage } from '../pages/session-search.page.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { SessionSearchExpanded, SessionSearchInput } from '../questions/session-search.question.js';
import { TeamBoundaryListIsReady, TeamBoundaryTeamsAreSelected, TeamSearchControls, TeamSearchControlsWereSaved } from '../questions/team-boundaries.question.js';
import { RememberUnfilteredSessionList, RestoreSessionSearchUi } from './session-search.task.js';

export const OpenTeamSearchControls = () => Task.where('#actor opens the settled Teams search without selecting or creating a Run',
  RememberUnfilteredSessionList(), Click.on(TeamBoundariesPage.teamsTab),
  Wait.until(TeamBoundaryTeamsAreSelected(), equals(true)),
  Wait.upTo(Duration.ofSeconds(45)).until(TeamBoundaryListIsReady(), equals(true)), PrepareTeamSearchControls(),
  Click.on(SessionSearchPage.searchButton), Wait.until(SessionSearchPage.searches.count(), equals(1)),
  Ensure.that(SessionSearchPage.search, isActive()), Ensure.that(SessionSearchInput(), equals('')),
  Ensure.that(SessionSearchExpanded(), equals('true')), ObserveTeamSearchControls('opened', ''),
);
export const ExerciseTeamSearchControls = () => Task.where('#actor clears its Team query, closes with Escape, then reopens and toggles the search closed',
  Enter.theValue(TeamSearchControls().noMatch).into(SessionSearchPage.search),
  Ensure.that(SessionSearchInput(), equals(TeamSearchControls().noMatch)),
  Enter.theValue('   ').into(SessionSearchPage.search), Ensure.that(SessionSearchInput(), equals('   ')),
  ObserveTeamSearchControls('whitespace', '   '), Clear.theValueOf(SessionSearchPage.search),
  Ensure.that(SessionSearchInput(), equals('')), ObserveTeamSearchControls('cleared', ''),
  Enter.theValue(TeamSearchControls().noMatch).into(SessionSearchPage.search), Press.the('Escape'),
  Wait.until(SessionSearchPage.searches.count(), equals(0)), Ensure.that(SessionSearchExpanded(), equals('false')),
  Ensure.that(SessionSearchPage.searchButton, isActive()), ObserveTeamSearchControls('escape-closed', null),
  Click.on(SessionSearchPage.searchButton), Wait.until(SessionSearchPage.searches.count(), equals(1)),
  Ensure.that(SessionSearchInput(), equals('')), Ensure.that(SessionSearchPage.search, isActive()),
  ObserveTeamSearchControls('reopened', ''), Click.on(SessionSearchPage.searchButton),
  Wait.until(SessionSearchPage.searches.count(), equals(0)), Ensure.that(SessionSearchExpanded(), equals('false')),
  ObserveTeamSearchControls('toggle-closed', null),
);
export const RestoreTeamSearchControls = () => Task.where('#actor closes only its Team search and restores the original Agent mode, conversation and sidebar',
  Check.whether(TeamSearchControlsWereSaved(), equals(true)).andIfSo(
    Check.whether(SessionSearchPage.searches.count(), equals(1)).andIfSo(Click.on(SessionSearchPage.search), Press.the('Escape')),
    Wait.until(SessionSearchPage.searches.count(), equals(0)), ObserveTeamSearchControls('restored-team-view', null),
  ),
);
export const ReturnFromTeamSearchControls = () => Task.where('#actor restores the original Agent disclosures, selection, mode and sidebar independently of Team search cleanup',
  Click.on(SessionSearchPage.agentTab), RestoreSessionSearchUi(),
);

import { notes } from '@serenity-js/core';
import { Attribute, Value } from '@serenity-js/web';
import { SessionSearchPage } from '../pages/session-search.page.js';

type SearchNotes = {
  sessionSearchSaved: boolean; sessionSearchSidebarHidden: boolean; sessionSearchAgentMode: string;
  sessionSearch: { query: string; noMatch: string; total: number; matches: number };
};
export const SessionSearchWasSaved = () => notes<SearchNotes>().has('sessionSearchSaved');
export const SessionSearchSidebarWasHidden = () => notes<SearchNotes>().get('sessionSearchSidebarHidden');
export const SessionSearchOriginalModeWasSaved = () => notes<SearchNotes>().has('sessionSearchAgentMode');
export const SessionSearchSidebarWasSaved = () => notes<SearchNotes>().has('sessionSearchSidebarHidden');
export const SessionSearchOriginalAgentMode = () => notes<SearchNotes>().get('sessionSearchAgentMode');
export const SessionSearchInput = () => Value.of(SessionSearchPage.search);
export const SessionSearchExpanded = () => Attribute.called('aria-expanded').of(SessionSearchPage.searchButton);
export const SessionSearchCases = () => notes<SearchNotes>().get('sessionSearch');
export const SessionSearchAgentMode = () => Attribute.called('data-state').of(SessionSearchPage.agentTab);

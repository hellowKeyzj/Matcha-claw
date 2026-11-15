import { Question, notes } from '@serenity-js/core';
import { Attribute, Text, Value } from '@serenity-js/web';
import { AgentPage } from '../pages/agent.page.js';
import { SubagentsPage } from '../pages/subagents.page.js';
import { AgentDraftRuntime } from './subagents.question.js';

type DirectoryNotes = { agentDirectory: {
  targets: Record<'openclaw' | 'matcha-agent', { id: string; name: string }>; noMatch: string;
  ids: Record<'openclaw' | 'matcha-agent', string[]>;
} };
export const AgentDirectoryTarget = (runtime: 'openclaw' | 'matcha-agent') => notes<DirectoryNotes>().get('agentDirectory').as(state => runtime === 'openclaw' ? state.targets.openclaw : state.targets['matcha-agent']);
export const AgentDirectoryNoMatch = () => notes<DirectoryNotes>().get('agentDirectory').noMatch;
export const AgentDirectoryIds = (runtime: 'openclaw' | 'matcha-agent') => notes<DirectoryNotes>().get('agentDirectory').as(state => runtime === 'openclaw' ? state.ids.openclaw : state.ids['matcha-agent']);
export const AgentDirectoryObservation = () => Question.about('all visible Agent identities, search, localized result count and real view controls', async actor => ({
  runtime: await actor.answer(AgentDraftRuntime()), search: await actor.answer(Value.of(AgentPage.search)),
  list: await actor.answer(Attribute.called('aria-pressed').of(AgentPage.listView)) === 'true',
  grid: await actor.answer(Attribute.called('aria-pressed').of(SubagentsPage.gridView)) === 'true',
  count: await actor.answer(Text.of(AgentPage.resultCount)), empty: await actor.answer(Text.ofAll(AgentPage.emptyResults)),
  cards: await Promise.all((await actor.answer(AgentPage.directoryCards)).map(async card => ({
    id: await actor.answer(Text.of(AgentPage.directoryCardId.of(card))), name: await actor.answer(Text.of(AgentPage.directoryCardName.of(card))),
  }))),
}));

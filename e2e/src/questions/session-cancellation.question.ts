import { notes } from '@serenity-js/core';
import { Text, Value } from '@serenity-js/web';
import { SessionCancellationPage } from '../pages/session-cancellation.page.js';
import { MatchaAgentName } from './subagents.question.js';

export const OwnedEmptyMatchaGroup = () => MatchaAgentName().as(name => `button[aria-controls][title=${JSON.stringify(`Matcha Agent / ${name}`)}]`);

type CancellationNotes = { sessionCancellation: { title: string; draft: string }; sessionBatchCancelCount: number };
export const SessionBatchCancellationCount = () => notes<CancellationNotes>().get('sessionBatchCancelCount');
export const SessionBatchCancellationWasPrepared = () => notes<CancellationNotes>().has('sessionBatchCancelCount');
export const SessionBatchMenuCount = () => Text.of(SessionCancellationPage.batchDelete).as(text => Number(text.match(/\d+/)?.[0]));
export const SessionBatchDescriptionCount = () => Text.of(SessionCancellationPage.description).as(text => Number(text.match(/\d+/)?.[0]));
export const SessionCancellationTarget = () => notes<CancellationNotes>().get('sessionCancellation');
export const SessionCancellationRow = () => SessionCancellationTarget().title.as(title => `section > div[id] button[title=${JSON.stringify(title)}]`);
export const SessionCancellationTitle = () => Text.of(SessionCancellationPage.heading);
export const SessionCancellationInput = () => Value.of(SessionCancellationPage.input);

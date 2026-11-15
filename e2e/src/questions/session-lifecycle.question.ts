import { notes } from '@serenity-js/core';
import { Attribute, Text } from '@serenity-js/web';
import { SessionLifecyclePage } from '../pages/session-lifecycle.page.js';

type LifecycleNotes = {
  sessionLifecycle: { title: string; marker: string; prompt: string; cancellationPrompt: string };
  lifecycleLocated: { selector: string; title: string };
  lifecycleCompleted: boolean;
  lifecyclePersisted: boolean;
  lifecycleCancelled: boolean;
  lifecycleDeleted: boolean;
};

export const LifecycleWasPrepared = () => notes<LifecycleNotes>().has('sessionLifecycle');
export const LifecycleTitle = () => notes<LifecycleNotes>().get('sessionLifecycle').title;
export const LifecyclePrompt = () => notes<LifecycleNotes>().get('sessionLifecycle').prompt;
export const LifecycleCancellationPrompt = () => notes<LifecycleNotes>().get('sessionLifecycle').cancellationPrompt;
export const LifecycleSelector = () => notes<LifecycleNotes>().get('lifecycleLocated').selector;
export const LifecycleCatalogTitle = () => Attribute.called('title').of(SessionLifecyclePage.session(LifecycleSelector()));
export const LifecycleCatalogEntryCount = () => SessionLifecyclePage.renamed(LifecycleTitle()).count();
export const LifecycleAgentExpanded = () => Attribute.called('aria-expanded').of(SessionLifecyclePage.agent);
export const LifecycleUserText = () => Text.of(SessionLifecyclePage.user(LifecyclePrompt()));
export const LifecycleAssistantText = () => Text.of(SessionLifecyclePage.assistant(notes<LifecycleNotes>().get('sessionLifecycle').marker));
export const LifecycleMarker = () => notes<LifecycleNotes>().get('sessionLifecycle').marker;
export const LifecycleTurnCompleted = () => notes<LifecycleNotes>().get('lifecycleCompleted');
export const LifecycleTurnPersisted = () => notes<LifecycleNotes>().get('lifecyclePersisted');
export const LifecycleTurnCancelled = () => notes<LifecycleNotes>().get('lifecycleCancelled');
export const LifecycleSessionDeleted = () => notes<LifecycleNotes>().get('lifecycleDeleted');

import { notes } from '@serenity-js/core';

type SessionThinkingNotes = {
  sessionThinkingTargets: Record<'first' | 'second', { key: 'Home' | 'End'; index: string; level: string }>;
};
const target = (selection: 'first' | 'second') => selection === 'first'
  ? notes<SessionThinkingNotes>().get('sessionThinkingTargets').first : notes<SessionThinkingNotes>().get('sessionThinkingTargets').second;
export const SessionThinkingKey = (selection: 'first' | 'second') => target(selection).key;
export const SessionThinkingIndex = (selection: 'first' | 'second') => target(selection).index;

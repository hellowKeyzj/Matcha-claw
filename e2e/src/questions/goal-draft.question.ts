import { notes } from '@serenity-js/core';
import { Attribute } from '@serenity-js/web';
import { ChatPage } from '../pages/chat.page.js';

type GoalDraftNotes = { goalDraftText: string; goalDraftOpened: boolean; goalDraftSidebarVisible: boolean; goalDraftOriginalPlaceholder: string };
export const GoalDraftWasSaved = () => notes<GoalDraftNotes>().has('goalDraftText');
export const GoalDraftWasOpened = () => notes<GoalDraftNotes>().has('goalDraftOpened');
export const GoalDraftText = () => notes<GoalDraftNotes>().get('goalDraftText');
export const GoalDraftSidebarWasVisible = () => notes<GoalDraftNotes>().get('goalDraftSidebarVisible');
export const GoalDraftOriginalPlaceholder = () => notes<GoalDraftNotes>().get('goalDraftOriginalPlaceholder');
export const GoalDraftPlaceholder = () => Attribute.called('placeholder').of(ChatPage.input);

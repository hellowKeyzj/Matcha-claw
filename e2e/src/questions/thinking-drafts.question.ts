import { notes } from '@serenity-js/core';
import { Attribute, Value } from '@serenity-js/web';
import { ThinkingDraftsPage } from '../pages/thinking-drafts.page.js';

type ThinkingDraftNotes = { thinkingDraftsSaved: boolean; thinkingDraftsEdited: boolean; thinkingDraftsSidebarVisible: boolean };
export const ThinkingDraftsWereSaved = () => notes<ThinkingDraftNotes>().has('thinkingDraftsSaved');
export const ThinkingDraftsWereEdited = () => notes<ThinkingDraftNotes>().has('thinkingDraftsEdited');
export const ThinkingDraftsSidebarWasVisible = () => notes<ThinkingDraftNotes>().get('thinkingDraftsSidebarVisible');
export const ThinkingDraftSliderDisabled = () => Attribute.called('aria-disabled').of(ThinkingDraftsPage.slider);
export const ThinkingDraftSliderValue = () => Value.of(ThinkingDraftsPage.slider);
export const ThinkingDraftSliderMaximum = () => Attribute.called('max').of(ThinkingDraftsPage.slider);

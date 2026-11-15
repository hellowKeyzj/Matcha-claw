import { notes } from '@serenity-js/core';
import { Attribute, Text } from '@serenity-js/web';
import { UpdatePreferencesPage } from '../pages/update-preferences.page.js';

type UpdatePreferencesNotes = { updatePreferencesBaseline: { enabled: boolean; version: string }; updatePreferencesMatch: boolean };
export const UpdatePreferencesBaseline = () => notes<UpdatePreferencesNotes>().get('updatePreferencesBaseline');
export const UpdatePreferencesBaselineWasSaved = () => notes<UpdatePreferencesNotes>().has('updatePreferencesBaseline');
export const UpdatePreferencesMatch = () => notes<UpdatePreferencesNotes>().get('updatePreferencesMatch');
export const UpdateAutoCheckState = () => Attribute.called('data-state').of(UpdatePreferencesPage.toggle);
export const UpdateDisplayedVersion = () => Text.of(UpdatePreferencesPage.version);
export const UpdateExpectedVersion = () => UpdatePreferencesBaseline().version.as(version => `v${version}`);

import { notes } from '@serenity-js/core';
import { Text } from '@serenity-js/web';
import { StorageLocationsPage } from '../pages/storage-locations.page.js';

type StorageNotes = { storageLocations: { desktop: string; host: string; openClaw: string; matchaAgent: string } };
export const ExpectedStorageLocations = () => notes<StorageNotes>().get('storageLocations');
export const DesktopStoragePath = () => Text.of(StorageLocationsPage.desktop);
export const HostStoragePath = () => Text.of(StorageLocationsPage.host);
export const OpenClawStoragePath = () => Text.of(StorageLocationsPage.openClaw);
export const MatchaAgentStoragePath = () => Text.of(StorageLocationsPage.matchaAgent);

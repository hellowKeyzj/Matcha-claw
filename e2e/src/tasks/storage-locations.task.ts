import { Ensure, equals } from '@serenity-js/assertions';
import { Task, Wait } from '@serenity-js/core';
import { Click, Navigate, isVisible } from '@serenity-js/web';
import { ObserveStorageLocations } from '../interactions/storage-locations.interaction.js';
import { StorageLocationsPage } from '../pages/storage-locations.page.js';
import { DesktopStoragePath, ExpectedStorageLocations, HostStoragePath, MatchaAgentStoragePath, OpenClawStoragePath } from '../questions/storage-locations.question.js';
import { EnterChat } from './chat.task.js';

export const VerifyStorageLocations = () => Task.where('#actor opens Data location and sees the four real owned directories without opening external folders',
  EnterChat(), Click.on(StorageLocationsPage.openSettings), Wait.until(StorageLocationsPage.settings, isVisible()),
  Click.on(StorageLocationsPage.navigation), Wait.until(StorageLocationsPage.title, isVisible()),
  Wait.until(StorageLocationsPage.paths.count(), equals(4)), ObserveStorageLocations(),
  Ensure.that(StorageLocationsPage.directoryHeadings.count(), equals(4)), Ensure.that(StorageLocationsPage.alerts.count(), equals(0)),
  Ensure.that(DesktopStoragePath(), equals(ExpectedStorageLocations().desktop)), Ensure.that(HostStoragePath(), equals(ExpectedStorageLocations().host)),
  Ensure.that(OpenClawStoragePath(), equals(ExpectedStorageLocations().openClaw)), Ensure.that(MatchaAgentStoragePath(), equals(ExpectedStorageLocations().matchaAgent)),
  Ensure.that(StorageLocationsPage.openButtons.count(), equals(4)), Ensure.that(StorageLocationsPage.disabledOpenButtons.count(), equals(0)),
);
export const ReloadStorageLocations = () => Task.where('#actor reloads the same Renderer and verifies the same dedicated storage paths',
  Navigate.reloadPage(), VerifyStorageLocations(),
);

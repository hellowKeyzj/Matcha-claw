import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Navigate, Press, isVisible } from '@serenity-js/web';
import { ConfirmAdvancedRuntimeSettings, RememberAdvancedRuntimeSettings } from '../interactions/advanced-settings.interaction.js';
import { AdvancedSettingsPage } from '../pages/advanced-settings.page.js';
import { AdvancedSettingsBaselineWasSaved, AdvancedSettingsOriginalMode, DeveloperMode, TelemetryAllTimeIsSelected, TelemetryAverageIsSelected, TelemetryCountIsSelected, TelemetryDirectionIsAscending, TelemetryFifteenMinutesIsSelected, TelemetryFiveMinutesIsSelected, TelemetryHistoryOnly, TelemetryP95IsSelected, TelemetryP99IsSelected, TelemetrySample, TelemetrySixtyMinutesIsSelected } from '../questions/advanced-settings.question.js';
import { EnterChat } from './chat.task.js';

const EnterAdvancedSettings = () => Task.where('#actor opens Advanced settings through the visible application controls',
  EnterChat(), Click.on(AdvancedSettingsPage.openSettings), Wait.until(AdvancedSettingsPage.settings, isVisible()),
  Click.on(AdvancedSettingsPage.navigation), Wait.until(AdvancedSettingsPage.advanced, isVisible()),
);
export const OpenAdvancedSettings = () => Task.where('#actor remembers the original developer mode before changing it',
  EnterAdvancedSettings(), notes().set('advancedSettingsOriginalMode', DeveloperMode()), RememberAdvancedRuntimeSettings(),
);
export const SetDeveloperMode = (enabled: boolean) => Task.where(`#actor ${enabled ? 'enables' : 'disables'} developer mode through its normal switch`,
  Check.whether(DeveloperMode(), equals(enabled ? 'checked' : 'unchecked')).andIfSo().otherwise(Click.on(AdvancedSettingsPage.toggle)),
  Wait.until(DeveloperMode(), equals(enabled ? 'checked' : 'unchecked')),
  Wait.until(AdvancedSettingsPage.developerTitles.count(), equals(enabled ? 1 : 0)),
  ConfirmAdvancedRuntimeSettings(),
);
export const EnableAndReloadDeveloperMode = () => Task.where('#actor verifies hidden tools, enables them and observes persistence after Renderer reload',
  SetDeveloperMode(false), SetDeveloperMode(true), Navigate.reloadPage(), EnterAdvancedSettings(),
  Ensure.that(DeveloperMode(), equals('checked')), Ensure.that(AdvancedSettingsPage.developerTitles.count(), equals(1)),
  ConfirmAdvancedRuntimeSettings(),
);
const NormalizeTelemetrySample = (value: string, expected: string) => Task.where(`#actor sees minimum sample ${value} normalized to ${expected} on blur`,
  Enter.theValue(value).into(AdvancedSettingsPage.sample), Press.the('Tab'), Wait.until(TelemetrySample(), equals(expected)),
);
export const ExerciseTelemetryControls = () => Task.where('#actor uses viewer filters and sorting without copying, clearing or injecting telemetry',
  Click.on(AdvancedSettingsPage.viewerToggle), Wait.until(AdvancedSettingsPage.viewers.count(), equals(1)),
  Ensure.that(TelemetryFifteenMinutesIsSelected(), equals(true)), Ensure.that(TelemetryHistoryOnly(), equals('unchecked')),
  Click.on(AdvancedSettingsPage.allTime), Ensure.that(TelemetryAllTimeIsSelected(), equals(true)),
  Click.on(AdvancedSettingsPage.fiveMinutes), Ensure.that(TelemetryFiveMinutesIsSelected(), equals(true)),
  Click.on(AdvancedSettingsPage.sixtyMinutes), Ensure.that(TelemetrySixtyMinutesIsSelected(), equals(true)),
  Click.on(AdvancedSettingsPage.fifteenMinutes), Ensure.that(TelemetryFifteenMinutesIsSelected(), equals(true)),
  Click.on(AdvancedSettingsPage.historyOnly), Ensure.that(TelemetryHistoryOnly(), equals('checked')),
  Click.on(AdvancedSettingsPage.historyOnly), Ensure.that(TelemetryHistoryOnly(), equals('unchecked')),
  NormalizeTelemetrySample('0', '5'), NormalizeTelemetrySample('1000', '999'), NormalizeTelemetrySample('', '5'),
  Click.on(AdvancedSettingsPage.sortP95), Ensure.that(TelemetryP95IsSelected(), equals(true)),
  Click.on(AdvancedSettingsPage.sortP99), Ensure.that(TelemetryP99IsSelected(), equals(true)),
  Click.on(AdvancedSettingsPage.sortAverage), Ensure.that(TelemetryAverageIsSelected(), equals(true)),
  Click.on(AdvancedSettingsPage.direction), Ensure.that(TelemetryDirectionIsAscending(), equals(true)),
  Click.on(AdvancedSettingsPage.direction), Ensure.that(TelemetryDirectionIsAscending(), equals(false)),
  Click.on(AdvancedSettingsPage.sortCount), Ensure.that(TelemetryCountIsSelected(), equals(true)),
  Click.on(AdvancedSettingsPage.viewerToggle), Wait.until(AdvancedSettingsPage.viewers.count(), equals(0)),
  Click.on(AdvancedSettingsPage.viewerToggle), Wait.until(AdvancedSettingsPage.viewers.count(), equals(1)),
  Ensure.that(TelemetrySample(), equals('5')), Ensure.that(TelemetryCountIsSelected(), equals(true)),
  Click.on(AdvancedSettingsPage.viewerToggle), Wait.until(AdvancedSettingsPage.viewers.count(), equals(0)),
  ConfirmAdvancedRuntimeSettings(),
);
export const DisableAndReloadDeveloperMode = () => Task.where('#actor disables developer mode and verifies it remains disabled after Renderer reload',
  SetDeveloperMode(false), Navigate.reloadPage(), EnterAdvancedSettings(),
  Ensure.that(DeveloperMode(), equals('unchecked')), Ensure.that(AdvancedSettingsPage.developerTitles.count(), equals(0)),
  ConfirmAdvancedRuntimeSettings(),
);
export const RestoreAdvancedSettings = () => Task.where('#actor restores the original developer mode and discards temporary viewer state by leaving the page',
  Check.whether(AdvancedSettingsBaselineWasSaved(), equals(true)).andIfSo(
    EnterAdvancedSettings(),
    Check.whether(AdvancedSettingsOriginalMode(), equals('checked')).andIfSo(SetDeveloperMode(true)).otherwise(SetDeveloperMode(false)),
    Ensure.that(DeveloperMode(), equals(AdvancedSettingsOriginalMode())), ConfirmAdvancedRuntimeSettings(),
  ),
);

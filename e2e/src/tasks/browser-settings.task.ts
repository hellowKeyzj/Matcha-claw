import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait } from '@serenity-js/core';
import { Click, Navigate, isEnabled, isVisible } from '@serenity-js/web';
import { ArmBrowserModeSave, ConfirmBrowserModeSave, PlanBrowserSettingsCleanup, ReadBrowserSettings, RememberBrowserSettings } from '../interactions/browser-settings.interaction.js';
import { BrowserSettingsPage } from '../pages/browser-settings.page.js';
import { BrowserModeExplanationMatches, BrowserModeIsSelected, BrowserModeName, BrowserSettingsBaseline, BrowserSettingsCleanup } from '../questions/browser-settings.question.js';
import { EnterChat } from './chat.task.js';

type BrowserMode = 'iab' | 'native' | 'relay' | 'off';
export const OpenBrowserSettings = () => Task.where('#actor opens Browser settings from local Chat through normal controls',
  EnterChat(), Click.on(BrowserSettingsPage.openSettings),
  Wait.until(BrowserSettingsPage.settings, isVisible()), Click.on(BrowserSettingsPage.navigation),
  Wait.until(BrowserSettingsPage.title, isVisible()),
  Ensure.that(BrowserSettingsPage.modes.count(), equals(4)),
);
export const RememberBrowserMode = () => Task.where('#actor verifies the current UI against its exact canonical browser-mode baseline',
  RememberBrowserSettings(), VerifyBrowserBaseline(),
);
const VerifyBrowserMode = (mode: BrowserMode) => Task.where(`#actor sees only the selected ${mode} browser mode and its real explanation`,
  Wait.until(BrowserSettingsPage.mode(BrowserModeName(mode)), isEnabled()),
  Wait.until(BrowserModeIsSelected(BrowserModeName(mode)), equals(true)),
  Ensure.that(BrowserSettingsPage.selectedModes.count(), equals(1)),
  Ensure.that(BrowserSettingsPage.current(BrowserModeName(mode)), isVisible()),
  Ensure.that(BrowserModeExplanationMatches(mode), equals(true)),
  Ensure.that(BrowserSettingsPage.extensionActions.count(), equals(mode === 'relay' ? 1 : 0)),
  Ensure.that(BrowserSettingsPage.extensionSteps.count(), equals(mode === 'relay' ? 3 : 0)),
  ReadBrowserSettings(),
);
const VerifyBrowserBaseline = () => Task.where('#actor sees the original selected browser mode and its explanation',
  Check.whether(BrowserSettingsBaseline().browserMode, equals('iab')).andIfSo(VerifyBrowserMode('iab')),
  Check.whether(BrowserSettingsBaseline().browserMode, equals('native')).andIfSo(VerifyBrowserMode('native')),
  Check.whether(BrowserSettingsBaseline().browserMode, equals('relay')).andIfSo(VerifyBrowserMode('relay')),
  Check.whether(BrowserSettingsBaseline().browserMode, equals('off')).andIfSo(VerifyBrowserMode('off')),
);
const SelectBrowserMode = (mode: BrowserMode) => Task.where(`#actor saves ${mode} browser mode once and observes its confirmed result`,
  Check.whether(BrowserModeIsSelected(BrowserModeName(mode)), equals(true)).andIfSo().otherwise(
    Wait.until(BrowserSettingsPage.mode(BrowserModeName(mode)), isEnabled()),
    ArmBrowserModeSave(mode), Click.on(BrowserSettingsPage.mode(BrowserModeName(mode))), ConfirmBrowserModeSave(),
  ),
  VerifyBrowserMode(mode),
);
const ReloadBrowserMode = (mode: BrowserMode) => Task.where(`#actor reloads the same Renderer and verifies persisted ${mode} mode`,
  Navigate.reloadPage(), OpenBrowserSettings(), VerifyBrowserMode(mode),
);
export const ExerciseBrowserModes = () => Task.where('#actor switches all four browser modes and verifies each survives Renderer reload',
  SelectBrowserMode('iab'), ReloadBrowserMode('iab'),
  SelectBrowserMode('native'), ReloadBrowserMode('native'),
  SelectBrowserMode('off'), ReloadBrowserMode('off'),
  SelectBrowserMode('relay'), ReloadBrowserMode('relay'),
);
export const RestoreBrowserSettings = () => Task.where('#actor restores only the original browser mode without overwriting unknown or foreign settings',
  PlanBrowserSettingsCleanup(),
  Check.whether(BrowserSettingsCleanup(), equals('none')).andIfSo().otherwise(
    OpenBrowserSettings(),
    Check.whether(BrowserSettingsCleanup(), equals('restore')).andIfSo(
      Check.whether(BrowserSettingsBaseline().browserMode, equals('iab')).andIfSo(SelectBrowserMode('iab')),
      Check.whether(BrowserSettingsBaseline().browserMode, equals('native')).andIfSo(SelectBrowserMode('native')),
      Check.whether(BrowserSettingsBaseline().browserMode, equals('relay')).andIfSo(SelectBrowserMode('relay')),
      Check.whether(BrowserSettingsBaseline().browserMode, equals('off')).andIfSo(SelectBrowserMode('off')),
    ),
    Navigate.reloadPage(), OpenBrowserSettings(), VerifyBrowserBaseline(),
  ),
);

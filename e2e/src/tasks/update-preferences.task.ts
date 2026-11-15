import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait } from '@serenity-js/core';
import { Click, Navigate, isVisible } from '@serenity-js/web';
import { ObserveUpdatePreference, RememberUpdatePreferences } from '../interactions/update-preferences.interaction.js';
import { UpdatePreferencesPage } from '../pages/update-preferences.page.js';
import { UpdateAutoCheckState, UpdateDisplayedVersion, UpdateExpectedVersion, UpdatePreferencesBaseline, UpdatePreferencesBaselineWasSaved } from '../questions/update-preferences.question.js';
import { EnterChat } from './chat.task.js';

const EnterUpdatePreferences = () => Task.where('#actor opens Updates through the visible local application navigation',
  EnterChat(), Click.on(UpdatePreferencesPage.openSettings), Wait.until(UpdatePreferencesPage.settings, isVisible()),
  Click.on(UpdatePreferencesPage.navigation), Wait.until(UpdatePreferencesPage.title, isVisible()),
  Wait.until(UpdatePreferencesPage.toggle, isVisible()),
);
export const OpenUpdatePreferences = () => Task.where('#actor verifies the displayed version against the built application manifest and remembers the auto-check baseline',
  EnterUpdatePreferences(), RememberUpdatePreferences(), Wait.until(UpdateDisplayedVersion(), equals(UpdateExpectedVersion())),
  Check.whether(UpdatePreferencesBaseline().enabled, equals(true)).andIfSo(
    Ensure.that(UpdateAutoCheckState(), equals('checked')), ObserveUpdatePreference(true),
  ).otherwise(Ensure.that(UpdateAutoCheckState(), equals('unchecked')), ObserveUpdatePreference(false)),
);
const SetUpdateAutoCheck = (enabled: boolean) => Task.where(`#actor ${enabled ? 'enables' : 'disables'} automatic update checking through its normal switch`,
  Check.whether(UpdateAutoCheckState(), equals(enabled ? 'checked' : 'unchecked')).andIfSo().otherwise(Click.on(UpdatePreferencesPage.toggle)),
  Wait.until(UpdateAutoCheckState(), equals(enabled ? 'checked' : 'unchecked')), ObserveUpdatePreference(enabled),
);
const ReloadUpdateAutoCheck = (enabled: boolean) => Task.where(`#actor reloads the same Renderer and sees auto-check=${enabled} still selected`,
  Navigate.reloadPage(), EnterUpdatePreferences(),
  Ensure.that(UpdateAutoCheckState(), equals(enabled ? 'checked' : 'unchecked')),
  Ensure.that(UpdateDisplayedVersion(), equals(UpdateExpectedVersion())), ObserveUpdatePreference(enabled),
);
export const ExerciseUpdatePreferences = () => Task.where('#actor verifies both update-check preferences persist without submitting a manual check, download or installation',
  SetUpdateAutoCheck(false), ReloadUpdateAutoCheck(false), SetUpdateAutoCheck(true), ReloadUpdateAutoCheck(true),
);
export const RestoreUpdatePreferences = () => Task.where('#actor restores the original auto-check preference and verifies it after reload',
  Check.whether(UpdatePreferencesBaselineWasSaved(), equals(true)).andIfSo(
    EnterUpdatePreferences(),
    Check.whether(UpdatePreferencesBaseline().enabled, equals(true)).andIfSo(SetUpdateAutoCheck(true), ReloadUpdateAutoCheck(true))
      .otherwise(SetUpdateAutoCheck(false), ReloadUpdateAutoCheck(false)),
  ),
);

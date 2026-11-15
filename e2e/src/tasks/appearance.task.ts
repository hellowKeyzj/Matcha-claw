import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait } from '@serenity-js/core';
import { Click, Navigate, isVisible } from '@serenity-js/web';
import { ConfirmAppearanceRestored, ObserveAppearance, RememberAppearance } from '../interactions/appearance.interaction.js';
import { AppearancePage } from '../pages/appearance.page.js';
import { AppearanceBaseline, AppearanceLanguageIsSelected, AppearanceLanguageLabel, AppearanceTitle, AppearanceWasSaved } from '../questions/appearance.question.js';
import { EnterChat } from './chat.task.js';

const OpenAppearanceSection = () => Task.where('#actor enters General settings through the visible navigation',
  Wait.until(AppearancePage.settings, isVisible()),
  Click.on(AppearancePage.general),
  Wait.until(AppearancePage.appearance, isVisible()),
);
export const OpenAppearance = () => Task.where('#actor opens appearance settings and saves the original preferences',
  EnterChat(), Click.on(AppearancePage.openSettings), OpenAppearanceSection(), RememberAppearance(),
);
export const ExerciseAppearanceThemes = () => Task.where('#actor sees real dark, light and system themes without changing unrelated settings',
  Click.on(AppearancePage.dark), ObserveAppearance('dark'),
  Click.on(AppearancePage.light), ObserveAppearance('light'),
  Click.on(AppearancePage.system), ObserveAppearance('system'),
);
const SelectAppearanceLanguage = (language: 'en' | 'zh' | 'ja' | 'ru', label: string, title: string) => Task.where(`#actor switches the actual interface to ${label}`,
  Click.on(AppearancePage.language(label)),
  Wait.until(AppearanceTitle(), equals(title)),
  Ensure.that(AppearanceLanguageIsSelected(label), equals(true)),
  ObserveAppearance('system', language),
);
export const ExerciseAppearanceLanguages = () => Task.where('#actor uses all four interface languages and verifies rendered and stored settings',
  SelectAppearanceLanguage('en', 'English', 'Settings'),
  SelectAppearanceLanguage('ja', '日本語', '設定'),
  SelectAppearanceLanguage('ru', 'Русский', 'Настройки'),
  SelectAppearanceLanguage('zh', '中文', '设置'),
);
export const ReloadAppearance = () => Task.where('#actor reloads the same Renderer and verifies the theme and language remain selected',
  Navigate.reloadPage(),
  Wait.until(AppearancePage.continueLocally, isVisible()), Click.on(AppearancePage.continueLocally),
  Click.on(AppearancePage.openSettings), OpenAppearanceSection(),
  Ensure.that(AppearanceTitle(), equals('设置')),
  Ensure.that(AppearanceLanguageIsSelected('中文'), equals(true)),
  ObserveAppearance('system', 'zh'),
);
export const RestoreAppearancePreferences = () => Task.where('#actor restores only their original language and theme through the normal controls',
  Check.whether(AppearanceWasSaved(), equals(true)).andIfSo(
    Check.whether(AppearancePage.continueLocally, isVisible()).andIfSo(Click.on(AppearancePage.continueLocally)),
    Check.whether(AppearancePage.settings, isVisible()).andIfSo().otherwise(Click.on(AppearancePage.openSettings)),
    OpenAppearanceSection(),
    Click.on(AppearancePage.language(AppearanceLanguageLabel())),
    Check.whether(AppearanceBaseline().theme, equals('dark')).andIfSo(Click.on(AppearancePage.dark)),
    Check.whether(AppearanceBaseline().theme, equals('light')).andIfSo(Click.on(AppearancePage.light)),
    Check.whether(AppearanceBaseline().theme, equals('system')).andIfSo(Click.on(AppearancePage.system)),
    ConfirmAppearanceRestored(),
  ),
);
export const LeaveAppearance = () => Task.where('#actor leaves settings through the normal Chat navigation',
  Click.on(AppearancePage.newChat),
);

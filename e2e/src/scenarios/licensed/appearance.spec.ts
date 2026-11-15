import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { AppearanceMatches, AppearanceRestored } from '../../questions/appearance.question.js';
import { ExerciseAppearanceLanguages, ExerciseAppearanceThemes, LeaveAppearance, OpenAppearance, ReloadAppearance, RestoreAppearancePreferences } from '../../tasks/appearance.task.js';

test('外观设置真实切换三种主题和四种语言，重载后保留并恢复原偏好，不改变其他设置', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenAppearance(), ExerciseAppearanceThemes(), ExerciseAppearanceLanguages(), ReloadAppearance(),
      Ensure.that(AppearanceMatches(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreAppearancePreferences(), LeaveAppearance()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 0) await actor.attemptsTo(Ensure.that(AppearanceRestored(), equals(true)));
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Appearance settings failed; original and restoration errors are retained');
});

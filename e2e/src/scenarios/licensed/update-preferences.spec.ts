import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { UpdatePreferencesMatch } from '../../questions/update-preferences.question.js';
import { ExerciseUpdatePreferences, OpenUpdatePreferences, RestoreUpdatePreferences } from '../../tasks/update-preferences.task.js';
import { EnterChat } from '../../tasks/chat.task.js';

test('更新页显示真实应用版本，自动检查偏好开关经重载保留并恢复原值，不下载或安装更新', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenUpdatePreferences(), ExerciseUpdatePreferences(), Ensure.that(UpdatePreferencesMatch(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreUpdatePreferences(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Update preferences failed; original and restoration errors are retained');
});

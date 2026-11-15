import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { AdvancedSettingsUnchanged } from '../../questions/advanced-settings.question.js';
import { DisableAndReloadDeveloperMode, EnableAndReloadDeveloperMode, ExerciseTelemetryControls, OpenAdvancedSettings, RestoreAdvancedSettings } from '../../tasks/advanced-settings.task.js';
import { EnterChat } from '../../tasks/chat.task.js';

test('开发模式开关经重载保留，诊断面板支持筛选排序及样本边界，最后恢复原偏好', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenAdvancedSettings(), EnableAndReloadDeveloperMode(), ExerciseTelemetryControls(), DisableAndReloadDeveloperMode(),
      Ensure.that(AdvancedSettingsUnchanged(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreAdvancedSettings(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Advanced settings failed; original and restoration errors are retained');
});

import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { BrowserSettingsMatch } from '../../questions/browser-settings.question.js';
import { ExerciseBrowserModes, OpenBrowserSettings, RememberBrowserMode, RestoreBrowserSettings } from '../../tasks/browser-settings.task.js';
import { EnterChat } from '../../tasks/chat.task.js';

test('浏览器四种模式经真实控件保存、逐项重载保留并恢复原模式，其余设置不变', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenBrowserSettings(), RememberBrowserMode(), ExerciseBrowserModes(),
      Ensure.that(BrowserSettingsMatch(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreBrowserSettings(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Browser settings failed; original and restoration errors are retained');
});

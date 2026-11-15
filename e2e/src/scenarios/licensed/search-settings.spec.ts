import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { SearchSettingsUnchanged } from '../../questions/search-settings.question.js';
import { ExerciseSearchSettingsValidation, ExerciseSearchSourceDraft, OpenSearchSettings, ReloadSearchSettings, RememberSearchSettingsBaseline, RestoreSearchSettingsUi } from '../../tasks/search-settings.task.js';
import { EnterChat } from '../../tasks/chat.task.js';

test('网络搜索设置支持搜索源草稿、详情取消和数值代理校验，撤销及重载不改配置或版本', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenSearchSettings(), RememberSearchSettingsBaseline(), ExerciseSearchSourceDraft(), ExerciseSearchSettingsValidation(), ReloadSearchSettings(),
      Ensure.that(SearchSettingsUnchanged(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreSearchSettingsUi(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Search settings draft checks failed; original and restoration errors are retained');
});

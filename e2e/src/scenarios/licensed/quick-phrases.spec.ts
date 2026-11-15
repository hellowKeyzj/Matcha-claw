import { test } from '../../fixtures/serenity.js';
import { OpenQuickPhrasesJourney, ReloadAndApplyQuickPhrase, RestoreQuickPhrases, SaveAndReorderQuickPhrases } from '../../tasks/quick-phrases.task.js';

test('快捷短语拒绝空白、取消不保存，新增自动去首尾空格，双向排序重载保留，替换选中文本且删除后恢复原空列表', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenQuickPhrasesJourney(), SaveAndReorderQuickPhrases(), ReloadAndApplyQuickPhrase(), RestoreQuickPhrases());
  } catch (error) { failures.push(error); }
  finally {
    try { await actor.attemptsTo(RestoreQuickPhrases()); } catch (error) { failures.push(error); }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Quick phrases failed; original and cleanup errors are retained');
});

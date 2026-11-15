import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { SkillsDirectoryUnchanged } from '../../questions/skills-directory.question.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { BrowseMatchaSkillsDirectory, BrowseSkillsDirectory, CloseSkillsDirectoryDetail, ConfirmSkillsUnchanged, OpenSkillsDirectory, ReloadSkillsDirectory, RestoreSkillsDirectoryUi } from '../../tasks/skills-directory.task.js';

test('双运行时技能目录精确展示搜索、来源与可用性筛选、列表详情和重载，Matcha保持原生Agent范围且不修改配置', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenSkillsDirectory(), BrowseSkillsDirectory('openclaw'), BrowseMatchaSkillsDirectory(), ReloadSkillsDirectory(),
      Ensure.that(SkillsDirectoryUnchanged(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseSkillsDirectoryDetail(), RestoreSkillsDirectoryUi(), ConfirmSkillsUnchanged(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Skills directory browsing failed; original and cleanup failures are retained');
});

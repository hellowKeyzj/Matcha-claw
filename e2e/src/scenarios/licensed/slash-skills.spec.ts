import { test } from '../../fixtures/serenity.js';
import {
  ClearOwnedSlashSkills, OpenSlashSkillsJourney, RestoreSlashSkillsJourney, RestoreSlashSkillsSidebar, SearchSlashSkills, SelectAndRemoveSlashSkill,
} from '../../tasks/slash-skills.task.js';

test('斜杠技能搜索支持大小写与无结果，Tab和点击只选择不发送，已选项不重复且移除后可重选', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenSlashSkillsJourney(), SearchSlashSkills(), SelectAndRemoveSlashSkill());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ClearOwnedSlashSkills(), RestoreSlashSkillsJourney(), RestoreSlashSkillsSidebar()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Slash skill selection failed; original and each cleanup error are retained');
});

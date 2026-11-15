import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { LocalSkillIsEnabled, LocalSkillReadback, LocalSkillRejectionIsConfirmed, LocalSkillRemovalIsConfirmed } from '../../questions/local-skills.question.js';
import { EnterChat } from '../../tasks/chat.task.js';
import {
  ChooseLocalSkill, CloseLocalSkillUpload, DeleteOwnedLocalSkill, InstallLocalSkill, OpenLocalSkills,
  PrepareLocalSkill, RejectOversizedLocalSkill, ReleaseLocalSkill, ReloadLocalSkill,
} from '../../tasks/local-skills.task.js';

for (const files of [82, 1024]) {
  test(`本地 ${files} 文件技能经真实目录选择导入、启用、重载后保留正文并精确卸载`, async ({ actor }) => {
    const failures: unknown[] = [];
    try {
      await actor.attemptsTo(
        OpenLocalSkills(), PrepareLocalSkill(files), ChooseLocalSkill(), InstallLocalSkill(),
        Ensure.that(LocalSkillIsEnabled(), equals('true')),
        Ensure.that(LocalSkillReadback(), equals({ enabled: true, sameManifest: true, uninstallable: true })),
        ReloadLocalSkill(),
        Ensure.that(LocalSkillIsEnabled(), equals('true')),
        Ensure.that(LocalSkillReadback(), equals({ enabled: true, sameManifest: true, uninstallable: true })),
        DeleteOwnedLocalSkill(), Ensure.that(LocalSkillRemovalIsConfirmed(), equals(true)),
      );
    } catch (error) { failures.push(error); }
    finally {
      for (const cleanup of [DeleteOwnedLocalSkill(), CloseLocalSkillUpload(), EnterChat(), ReleaseLocalSkill()]) {
        try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
      }
    }
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, 'Local skill import failed; original and cleanup failures are retained');
  });
}

test('本地 1025 文件技能显示导入失败，不提交安装且关闭后列表无残留', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenLocalSkills(), PrepareLocalSkill(1025), ChooseLocalSkill(), RejectOversizedLocalSkill(),
      Ensure.that(LocalSkillRejectionIsConfirmed(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DeleteOwnedLocalSkill(), CloseLocalSkillUpload(), EnterChat(), ReleaseLocalSkill()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Local skill rejection failed; original and cleanup failures are retained');
});

import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { LocalSkillIsEnabled, LocalSkillJourneyIsRestored, LocalSkillReadback, LocalSkillRemovalIsConfirmed } from '../../questions/local-skills.question.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { ChooseLocalSkill, CloseLocalSkillUpload, ConfirmOwnedLocalSkillRestored, DeleteOwnedLocalSkill, DisableOwnedLocalSkill, EnableOwnedLocalSkillFromDetail, InstallLocalSkill, OpenOwnedLocalSkillState, PrepareLocalSkill, RecordLocalSkillState, ReleaseLocalSkill, ReloadLocalSkill } from '../../tasks/local-skills.task.js';
import { CloseSkillsDirectoryDetail, RestoreSkillsDirectoryUi } from '../../tasks/skills-directory.task.js';

test('本次自有技能经卡片禁用与详情重启用，同次原生回执及重载保留完整正文，不改既有技能并精确卸载', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenOwnedLocalSkillState(), PrepareLocalSkill(2), ChooseLocalSkill(), InstallLocalSkill(),
      Ensure.that(LocalSkillIsEnabled(), equals('true')), RecordLocalSkillState('imported'),
      DisableOwnedLocalSkill(), ReloadLocalSkill(), Ensure.that(LocalSkillIsEnabled(), equals('false')),
      Ensure.that(LocalSkillReadback(), equals({ enabled: false, sameManifest: true, uninstallable: true })),
      RecordLocalSkillState('disabled-reloaded'), EnableOwnedLocalSkillFromDetail(), ReloadLocalSkill(),
      Ensure.that(LocalSkillIsEnabled(), equals('true')),
      Ensure.that(LocalSkillReadback(), equals({ enabled: true, sameManifest: true, uninstallable: true })),
      RecordLocalSkillState('enabled-reloaded'), DeleteOwnedLocalSkill(),
      Ensure.that(LocalSkillRemovalIsConfirmed(), equals(true)), ConfirmOwnedLocalSkillRestored(),
      Ensure.that(LocalSkillJourneyIsRestored(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseSkillsDirectoryDetail(), DeleteOwnedLocalSkill(), CloseLocalSkillUpload(), RestoreSkillsDirectoryUi(), ConfirmOwnedLocalSkillRestored(), EnterChat(), ReleaseLocalSkill()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Owned skill state journey failed; original and cleanup failures are retained');
});

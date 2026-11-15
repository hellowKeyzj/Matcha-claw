import { Question, notes } from '@serenity-js/core';
import { Attribute, Text } from '@serenity-js/web';
import { LocalSkillsPage } from '../pages/local-skills.page.js';
import { SkillsDirectoryPage } from '../pages/skills-directory.page.js';

type LocalSkillNotes = {
  localSkill: { name: string; sourceName: string };
  localSkillReadback: { enabled: boolean; sameManifest: boolean; uninstallable: boolean };
  localSkillRejected: boolean;
  localSkillCleanup: boolean;
  localSkillRemoved: boolean;
  localSkillJourneyRestored: boolean;
};
export const LocalSkillName = () => notes<LocalSkillNotes>().get('localSkill').name;
export const LocalSkillSourceName = () => notes<LocalSkillNotes>().get('localSkill').sourceName;
export const LocalSkillReadback = () => notes<LocalSkillNotes>().get('localSkillReadback');
export const LocalSkillIsEnabled = () => Attribute.called('aria-checked').of(LocalSkillsPage.enabled(LocalSkillName()));
export const LocalSkillRejectionIsConfirmed = () => notes<LocalSkillNotes>().get('localSkillRejected');
export const LocalSkillCleanupIsRequired = () => notes<LocalSkillNotes>().get('localSkillCleanup');
export const LocalSkillRemovalIsConfirmed = () => notes<LocalSkillNotes>().get('localSkillRemoved');
export const LocalSkillJourneyIsRestored = () => notes<LocalSkillNotes>().get('localSkillJourneyRestored');
export const LocalSkillStateObservation = (detail = false) => Question.about('the exact owned skill card and optional detail switch', async actor => ({
  card: await actor.answer(LocalSkillIsEnabled()),
  availability: await actor.answer(Text.of(LocalSkillsPage.availability(LocalSkillName()))),
  detail: detail ? await actor.answer(Attribute.called('aria-checked').of(SkillsDirectoryPage.detailSwitches.first())) : null,
  title: detail ? await actor.answer(Text.of(SkillsDirectoryPage.detailTitle)) : null,
  detailAvailability: detail ? await actor.answer(Text.of(LocalSkillsPage.detailAvailability)) : null,
  detailState: detail ? await actor.answer(Text.of(LocalSkillsPage.detailState)) : null,
}));

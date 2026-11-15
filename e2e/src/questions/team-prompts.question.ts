import { Question, notes } from '@serenity-js/core';
import { Attribute, Text, Value } from '@serenity-js/web';
import { TeamPromptsPage } from '../pages/team-prompts.page.js';

export type TeamPromptDraft = { original: string; draft: string; invalidDraft: string; design: { original: string; defaultBody: string };
  introduction: { original: string; edited: string; missingRole: string; duplicateRole: string };
};
export const TeamPromptBaseline = () => notes<{ teamPromptBaseline: TeamPromptDraft }>().get('teamPromptBaseline');
export const TeamPromptDraftWasEdited = () => notes().has('teamPromptEditing');
export const TeamPromptBody = () => Value.of(TeamPromptsPage.editor);
export const TeamPromptEditor = (editor = TeamPromptsPage.editor) => Question.about('the prompt body, validation and save controls', async actor => ({
  body: await actor.answer(Value.of(editor)),
  invalid: await actor.answer(Attribute.called('aria-invalid').of(editor)),
  saveEnabled: await actor.answer(TeamPromptsPage.save.isEnabled()),
  discards: await actor.answer(TeamPromptsPage.discards.count()),
  alerts: await actor.answer(Text.ofAll(TeamPromptsPage.alerts)),
}));
export const OwnTeamDesignDraft = () => Question.about('the pending workflow design body belongs to this scenario', async actor => {
  const { draft, design } = await actor.answer(TeamPromptBaseline());
  const body = await actor.answer(Value.of(TeamPromptsPage.designEditor));
  return body === draft || body === design.defaultBody;
});
export const OwnTeamIntroductionDraft = () => Question.about('the pending member introduction input belongs to this scenario', async actor => {
  const { introduction: { edited, missingRole, duplicateRole } } = await actor.answer(TeamPromptBaseline());
  return [edited, missingRole, duplicateRole].includes(await actor.answer(Value.of(TeamPromptsPage.introductionEditor)));
});
export const OwnTeamPromptDraft = () => Question.about('the only pending prompt text belongs to this scenario', async actor => {
  const { draft, invalidDraft } = await actor.answer(TeamPromptBaseline());
  return [draft, '', invalidDraft].includes(await actor.answer(TeamPromptBody()));
});

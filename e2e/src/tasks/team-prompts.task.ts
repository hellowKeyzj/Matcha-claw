import { Ensure, equals, matches } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import type { Answerable } from '@serenity-js/core';
import { Clear, Click, Enter, Navigate, Select, Selected, Text, isActive, isEnabled, isVisible } from '@serenity-js/web';
import { BeginTeamPromptRestore, BeginTeamPromptSave, ConfirmTeamPromptGateRestored, ConfirmTeamPromptSaved, ConfirmTeamPromptsUnchanged, ConfirmTeamPromptSaveRestored as ConfirmSavedTeamPromptRestoration, ObserveDesignEditor, ObserveDesignPreview, ObserveExecutionExample, ObserveIntroductionEditor, ObserveIntroductionPreview, ObserveRepairExample, ObserveTeamPromptEditor, ObserveTeamPromptPreview, PrepareTeamPromptDraft } from '../interactions/team-prompts.interaction.js';
import { AdvancedSettingsPage } from '../pages/advanced-settings.page.js';
import { TeamPromptsPage } from '../pages/team-prompts.page.js';
import { AdvancedSettingsBaselineWasSaved } from '../questions/advanced-settings.question.js';
import { OwnTeamDesignDraft, OwnTeamIntroductionDraft, OwnTeamPromptDraft, TeamPromptBaseline, TeamPromptBody, TeamPromptDraftWasEdited, TeamPromptEditor } from '../questions/team-prompts.question.js';
import { OpenAdvancedSettings, RestoreAdvancedSettings, SetDeveloperMode } from './advanced-settings.task.js';
import { EnterChat } from './chat.task.js';

const OpenTeamPromptSettings = () => Task.where('#actor opens the prompt settings through its visible entry',
  Wait.until(TeamPromptsPage.navigationEntries.count(), equals(1)), Click.on(TeamPromptsPage.navigation),
  Wait.upTo(Duration.ofSeconds(45)).until(TeamPromptsPage.discussion, isVisible()),
);
const SelectDiscussion = () => Task.where('#actor selects the Discussion prompt',
  Click.on(TeamPromptsPage.discussion), Wait.until(TeamPromptsPage.editor, isVisible()),
);
const OpenTeamPrompts = () => Task.where('#actor reaches the prompt settings through the normal developer settings switch',
  OpenAdvancedSettings(), PrepareTeamPromptDraft(), SetDeveloperMode(true), OpenTeamPromptSettings(),
);
export const OpenTeamPromptDraft = () => Task.where('#actor opens the original Discussion prompt',
  OpenTeamPrompts(), SelectDiscussion(), ObserveTeamPromptEditor('original', TeamPromptEditor()),
);
const OpenExamples = (tab: typeof TeamPromptsPage.execution) => Task.where('#actor remembers the current rule and example before browsing alternatives',
  OpenTeamPrompts(), Click.on(tab), Wait.until(TeamPromptsPage.rule, isVisible()),
  notes().set('teamPreviewRule', Selected.valueOf(TeamPromptsPage.rule)),
  Click.on(TeamPromptsPage.preview), Wait.until(TeamPromptsPage.example, isVisible()),
  notes().set('teamPreviewVariant', Selected.valueOf(TeamPromptsPage.example)),
);
const CheckExample = (variant: string, rule: string) => Task.where(`#actor sees ${variant} preview with ${rule} still selected as the edit rule`,
  Wait.until(Selected.valueOf(TeamPromptsPage.example), equals(variant)),
  Ensure.that(Selected.valueOf(TeamPromptsPage.rule), equals(rule)),
  Wait.upTo(Duration.ofSeconds(45)).until(TeamPromptsPage.previewOutput, isVisible()),
);
const CheckNoPromptDraft = () => Task.where('#actor has no pending prompt changes to save',
  Ensure.that(TeamPromptsPage.discards.count(), equals(0)), Ensure.that(TeamPromptsPage.save.isEnabled(), equals(false)),
);
export const BrowseTeamRepairExamples = () => Task.where('#actor changes the repair example and edit rule independently without editing or saving',
  OpenExamples(TeamPromptsPage.repair),
  CheckExample('declared', 'declared'), ObserveRepairExample('initial-declared', 'declared'),
  Select.value('unreadable').from(TeamPromptsPage.example), CheckExample('unreadable', 'declared'), ObserveRepairExample('preview-unreadable', 'unreadable'),
  Select.value('missing').from(TeamPromptsPage.rule), CheckExample('missing', 'missing'), ObserveRepairExample('rule-missing', 'missing'),
  Select.value('declared').from(TeamPromptsPage.example), CheckExample('declared', 'missing'), ObserveRepairExample('preview-declared', 'declared'),
  CheckNoPromptDraft(),
);
export const BrowseTeamExecutionExamples = () => Task.where('#actor compares work, review and both node continuation examples without running a team',
  OpenExamples(TeamPromptsPage.execution),
  CheckExample('work', 'rules'), ObserveExecutionExample('initial-work', 'work'),
  Select.value('workContinuation').from(TeamPromptsPage.example), CheckExample('workContinuation', 'rules'), ObserveExecutionExample('preview-work-continuation', 'workContinuation'),
  Select.value('reviewRework').from(TeamPromptsPage.rule), CheckExample('review', 'reviewRework'), ObserveExecutionExample('rule-review', 'review'),
  Select.value('reviewContinuation').from(TeamPromptsPage.example), CheckExample('reviewContinuation', 'reviewRework'), ObserveExecutionExample('preview-review-continuation', 'reviewContinuation'),
  CheckNoPromptDraft(),
);
const RestorePromptExamples = () => Task.where('#actor restores the original rule, example and editor mode',
  Check.whether(notes().has('teamPreviewRule'), equals(true)).andIfSo(
    Select.value(notes<{ teamPreviewRule: string }>().get('teamPreviewRule')).from(TeamPromptsPage.rule),
    Check.whether(notes().has('teamPreviewVariant'), equals(true)).andIfSo(
      Select.value(notes<{ teamPreviewVariant: string }>().get('teamPreviewVariant')).from(TeamPromptsPage.example),
      Ensure.that(Selected.valueOf(TeamPromptsPage.example), equals(notes<{ teamPreviewVariant: string }>().get('teamPreviewVariant'))),
    ),
    Click.on(TeamPromptsPage.edit), Ensure.that(Selected.valueOf(TeamPromptsPage.rule), equals(notes<{ teamPreviewRule: string }>().get('teamPreviewRule'))),
  ),
);
export const RestoreTeamRepairExamples = RestorePromptExamples;
export const RestoreTeamExecutionExamples = RestorePromptExamples;
const ShowPreview = (phase: 'original' | 'edited') => Task.where(`#actor opens the ${phase} Discussion assembly example`,
  Click.on(TeamPromptsPage.preview), Wait.upTo(Duration.ofSeconds(45)).until(TeamPromptsPage.previewOutput, isVisible()),
  ObserveTeamPromptPreview(phase),
);
export const CloseTeamPromptEditor = () => Task.where('#actor closes the expanded editor and returns focus to its expand button',
  Check.whether(TeamPromptsPage.dialogs.count(), equals(1)).andIfSo(
    Click.on(TeamPromptsPage.collapse), Wait.until(TeamPromptsPage.dialogs.count(), equals(0)), Wait.until(TeamPromptsPage.expand, isActive()),
  ),
  Ensure.that(TeamPromptsPage.dialogs.count(), equals(0)),
);
const EditTeamPrompt = () => Task.where('#actor types only a synthetic Discussion prompt draft',
  notes().set('teamPromptEditing', true), Enter.theValue(TeamPromptBaseline().draft).into(TeamPromptsPage.editor),
  ObserveTeamPromptEditor('edited', TeamPromptEditor()),
);
export const ExerciseTeamPromptFullscreen = () => Task.where('#actor edits in fullscreen, collapses it and checks focus and continuity',
  Click.on(TeamPromptsPage.expand), Wait.until(TeamPromptsPage.dialogs.count(), equals(1)), Wait.until(TeamPromptsPage.editor, isActive()),
  EditTeamPrompt(), CloseTeamPromptEditor(), Ensure.that(TeamPromptBody(), equals(TeamPromptBaseline().draft)),
);
export const ExerciseTeamPromptDraft = () => Task.where('#actor verifies the original and edited examples and checks invalid drafts without submitting',
  ShowPreview('original'), Click.on(TeamPromptsPage.edit), EditTeamPrompt(), ShowPreview('edited'),
  Click.on(TeamPromptsPage.edit), Clear.theValueOf(TeamPromptsPage.editor), ObserveTeamPromptEditor('empty', TeamPromptEditor()),
  Enter.theValue(TeamPromptBaseline().invalidDraft).into(TeamPromptsPage.editor), ObserveTeamPromptEditor('invalid-slot', TeamPromptEditor()),
);
export const DiscardTeamPromptDraft = () => Task.where('#actor discards only their prompt draft and sees the original native body and disabled save',
  Check.whether(TeamPromptDraftWasEdited(), equals(true)).andIfSo(
    Click.on(TeamPromptsPage.edit), Wait.until(TeamPromptsPage.editor, isVisible()),
    Check.whether(TeamPromptsPage.discards.count(), equals(1)).andIfSo(
      Ensure.that(OwnTeamPromptDraft(), equals(true)), Click.on(TeamPromptsPage.discard),
    ),
    Wait.until(TeamPromptsPage.discards.count(), equals(0)), ObserveTeamPromptEditor('discarded', TeamPromptEditor()),
  ),
);
const ShowDesignPreview = (phase: 'original' | 'edited' | 'default') => Task.where(`#actor reads the ${phase} workflow design assembly example`,
  Click.on(TeamPromptsPage.preview), Wait.upTo(Duration.ofSeconds(45)).until(TeamPromptsPage.previewOutput, isVisible()),
  ObserveDesignPreview(phase), Click.on(TeamPromptsPage.edit), Wait.until(TeamPromptsPage.designEditor, isVisible()),
);
export const ExerciseTeamDesignDefault = () => Task.where('#actor previews a workflow design draft and restores only its default without saving',
  OpenTeamPrompts(), Click.on(TeamPromptsPage.design), Wait.until(TeamPromptsPage.designEditor, isVisible()),
  ObserveDesignEditor('original', TeamPromptEditor(TeamPromptsPage.designEditor)), ShowDesignPreview('original'),
  notes().set('teamDesignEditing', true), Enter.theValue(TeamPromptBaseline().draft).into(TeamPromptsPage.designEditor),
  ObserveDesignEditor('edited', TeamPromptEditor(TeamPromptsPage.designEditor)), ShowDesignPreview('edited'),
  Click.on(TeamPromptsPage.restoreDefault), ObserveDesignEditor('default', TeamPromptEditor(TeamPromptsPage.designEditor)), ShowDesignPreview('default'),
);
export const DiscardTeamDesignDraft = () => Task.where('#actor only discards their workflow design draft and verifies the original body',
  Check.whether(notes().has('teamDesignEditing'), equals(true)).andIfSo(
    Click.on(TeamPromptsPage.edit), Wait.until(TeamPromptsPage.designEditor, isVisible()),
    Check.whether(TeamPromptsPage.discards.count(), equals(1)).andIfSo(
      Ensure.that(OwnTeamDesignDraft(), equals(true)), Click.on(TeamPromptsPage.discard),
    ),
    ObserveDesignEditor('discarded', TeamPromptEditor(TeamPromptsPage.designEditor)),
  ),
);
const CheckIntroductionEditor = (phase: Parameters<typeof ObserveIntroductionEditor>[0]) =>
  ObserveIntroductionEditor(phase, TeamPromptEditor(TeamPromptsPage.introductionEditor));
const ShowIntroductionPreview = (phase: 'original' | 'edited' | 'discarded') => Task.where(`#actor reads the ${phase} member introduction preview`,
  Click.on(TeamPromptsPage.preview), Wait.upTo(Duration.ofSeconds(45)).until(TeamPromptsPage.previewOutput, isVisible()),
  ObserveIntroductionPreview(phase), Click.on(TeamPromptsPage.edit), Wait.until(TeamPromptsPage.introductionEditor, isVisible()),
);
export const ExerciseTeamIntroductionDraft = () => Task.where('#actor separates introduction rules from member input and validates the required slot count',
  OpenTeamPrompts(), Click.on(TeamPromptsPage.introduction), Wait.until(TeamPromptsPage.introductionEditor, isVisible()),
  CheckIntroductionEditor('system'), ShowIntroductionPreview('original'),
  Select.value('input').from(TeamPromptsPage.rule), CheckIntroductionEditor('original'),
  notes().set('teamIntroductionEditing', true),
  Enter.theValue(TeamPromptBaseline().introduction.missingRole).into(TeamPromptsPage.introductionEditor), CheckIntroductionEditor('missingRole'),
  Enter.theValue(TeamPromptBaseline().introduction.duplicateRole).into(TeamPromptsPage.introductionEditor), CheckIntroductionEditor('duplicateRole'),
  Enter.theValue(TeamPromptBaseline().introduction.edited).into(TeamPromptsPage.introductionEditor), CheckIntroductionEditor('edited'),
  ShowIntroductionPreview('edited'), Ensure.that(OwnTeamIntroductionDraft(), equals(true)), Click.on(TeamPromptsPage.discard),
  CheckIntroductionEditor('discarded'), ShowIntroductionPreview('discarded'),
);
export const DiscardTeamIntroductionDraft = () => Task.where('#actor discards only their introduction input and resets the rule and mode',
  Check.whether(notes().has('teamIntroductionEditing'), equals(true)).andIfSo(
    Click.on(TeamPromptsPage.edit), Select.value('input').from(TeamPromptsPage.rule), Wait.until(TeamPromptsPage.introductionEditor, isVisible()),
    Check.whether(TeamPromptsPage.discards.count(), equals(1)).andIfSo(
      Ensure.that(OwnTeamIntroductionDraft(), equals(true)), Click.on(TeamPromptsPage.discard),
    ),
    Ensure.that(TeamPromptsPage.discards.count(), equals(0)),
    Select.value('system').from(TeamPromptsPage.rule), CheckIntroductionEditor('system'),
  ),
);
const EnterDiscussion = () => Task.where('#actor enters the current Discussion editor without replacing the saved baseline',
  EnterChat(), Click.on(AdvancedSettingsPage.openSettings), Wait.until(AdvancedSettingsPage.settings, isVisible()),
  OpenTeamPromptSettings(), SelectDiscussion(),
);
const CheckSavedEditor = (body: Answerable<string>) => Task.where('#actor sees the exact saved body with no pending changes',
  Wait.until(Text.of(TeamPromptsPage.saveStatus), matches(/^(已保存|Saved|保存済み|Сохранено)$/u)),
  Ensure.that(TeamPromptBody(), equals(body)), Ensure.that(TeamPromptsPage.save.isEnabled(), equals(false)),
  Ensure.that(TeamPromptsPage.discards.count(), equals(0)), Ensure.that(TeamPromptsPage.alerts.count(), equals(0)),
);
export const SaveAndReopenTeamPrompt = () => Task.where('#actor saves the Discussion body and verifies it after a Renderer reload',
  EditTeamPrompt(), BeginTeamPromptSave(), Click.on(TeamPromptsPage.save),
  CheckSavedEditor(TeamPromptBaseline().draft), ConfirmTeamPromptSaved(false, TeamPromptEditor()),
  Navigate.reloadPage(), EnterDiscussion(), CheckSavedEditor(TeamPromptBaseline().draft), ConfirmTeamPromptSaved(true, TeamPromptEditor()),
);
export const RestoreOwnedTeamPrompt = () => Task.where('#actor restores the original Discussion body only after confirming the owned save',
  BeginTeamPromptRestore(),
  Check.whether(notes().get('teamPromptRestoreAdmitted'), equals(true)).andIfSo(
    EnterDiscussion(), CheckSavedEditor(TeamPromptBaseline().draft),
    Enter.theValue(TeamPromptBaseline().original).into(TeamPromptsPage.editor), Wait.until(TeamPromptsPage.save, isEnabled()),
    Click.on(TeamPromptsPage.save), CheckSavedEditor(TeamPromptBaseline().original),
  ),
);
export const ConfirmTeamPromptSaveRestored = () => Task.where('#actor independently confirms the exact native prompt restoration', ConfirmSavedTeamPromptRestoration());

export const RestoreTeamPromptDeveloperMode = () => Task.where('#actor restores the original developer settings gate',
  RestoreAdvancedSettings(), Check.whether(AdvancedSettingsBaselineWasSaved(), equals(true)).andIfSo(ConfirmTeamPromptGateRestored()),
);
export const ConfirmTeamPromptDraftRestored = () => Task.where('#actor independently verifies the original native prompt configuration', ConfirmTeamPromptsUnchanged());

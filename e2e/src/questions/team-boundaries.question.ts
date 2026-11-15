import { Question, notes, type AnswersQuestions } from '@serenity-js/core';
import { Attribute, Text, Value } from '@serenity-js/web';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';

type TeamBoundaryReceipt = {
  ipcOk: boolean;
  status: number | null;
  httpOk: boolean;
  exactBody: boolean;
  privatePathExposed: boolean;
  privateContentExposed: boolean;
};
type TeamBoundaryNotes = {
  invalidTeamSkillReceipt: TeamBoundaryReceipt;
  electronTeamBoundaryReceipt: TeamBoundaryReceipt;
  rustTeamBoundaryReceipt: TeamBoundaryReceipt;
  originalTeamsUnchanged: boolean;
  teamBoundarySidebarWasVisible: boolean;
  teamBoundaryWasAgents: boolean;
};

export const TeamCanvasIsInteractive = () => Question.about('the unique real Team graph surface is visible and no longer inert', async actor =>
  await actor.answer(TeamBoundariesPage.canvases.count()) === 1 && await actor.answer(TeamBoundariesPage.canvas.isVisible())
  && !await actor.answer(Attribute.called('inert').of(TeamBoundariesPage.canvas).isPresent()));
export const TeamNodeDetailIsReady = () => Question.about('the active node detail panel is visible with no pending read or error', async actor =>
  await actor.answer(TeamBoundariesPage.nodeActivePanel.isVisible()) && await actor.answer(TeamBoundariesPage.nodeDetailLoading.count()) === 0
  && await actor.answer(TeamBoundariesPage.nodeDetailErrors.count()) === 0);
export const TeamArrangementRuns = () => notes<{ teamArrangementRuns: { older: string; current: string; olderHeading: string; currentHeading: string } }>().get('teamArrangementRuns');
export const TeamControlRun = () => notes<{ teamControlRun: { completed: string; cancelled: string } }>().get('teamControlRun');
export const TeamHumanNode = () => notes<{ teamHumanNode: { title: string; prompt: string; note: string; selector: string; waiting: string } }>().get('teamHumanNode');
export const TeamJoinNode = () => notes<{ teamJoinNode: { title: string; selector: string } }>().get('teamJoinNode');
export const TeamAssignmentNode = () => notes<{ teamAssignmentNode: { title: string; prompt: string; editedTitle: string; editedPrompt: string; artifact: string; selector: string } }>().get('teamAssignmentNode');
export const TeamRuleNode = () => notes<{ teamRuleNode: { title: string; selector: string } }>().get('teamRuleNode');
export const TeamEndNode = () => notes<{ teamEndNode: { title: string; selector: string } }>().get('teamEndNode');
export const TeamCanvasEdge = () => notes<{ teamCanvasEdge: { name: string } }>().get('teamCanvasEdge');
export const TeamNodeSave = () => notes<{ teamNodeSave: { original: string; saved: string; selector: string } }>().get('teamNodeSave');
export const TeamNodeDraft = () => notes<{ teamNodeDraft: { original: string; draft: string; selector: string } }>().get('teamNodeDraft');
export const TeamCanvasToolIsSelected = (tool: 'select' | 'pan') => Attribute.called('aria-pressed').of(tool === 'select' ? TeamBoundariesPage.selectCanvas : TeamBoundariesPage.panCanvas);
export const TeamRunDelete = () => notes<{ teamRunDelete: { selector: string; heading: string } }>().get('teamRunDelete');
export const TeamRunSearch = () => notes<{ teamRunSearch: { name: string; leader: { id: string; name: string; choice: string; remove: string } } }>().get('teamRunSearch');
export const TeamRunSearchWasPrepared = () => notes().has('teamRunSearch');
export const TeamRunQueries = () => notes<{ teamRunQueries: { broad: string; exact: string; runId: string; selector: string } }>().get('teamRunQueries');
export const TeamRunDraftSource = () => notes<{ teamRunDraftSource: string }>().get('teamRunDraftSource');
export const TeamRunDraftRuntime = () => notes<{ teamRunDraftRuntime: string }>().get('teamRunDraftRuntime');
export const TeamRunDraftWasOpened = () => notes().has('teamRunDraftSource');
export const TeamSearchControls = () => notes<{ teamSearchControls: { noMatch: string } }>().get('teamSearchControls');
export const TeamSearchControlsWereSaved = () => notes().has('teamSearchControls');
export const TeamBoundarySidebarWasSaved = () => notes<TeamBoundaryNotes>().has('teamBoundarySidebarWasVisible');
export const TeamBoundarySidebarWasVisible = () => notes<TeamBoundaryNotes>().get('teamBoundarySidebarWasVisible');
export const TeamBoundaryWasAgents = () => notes<TeamBoundaryNotes>().get('teamBoundaryWasAgents');
export const TeamBoundaryAgentsAreSelected = () => Attribute.called('data-state').of(TeamBoundariesPage.agentsTab).as(state => state === 'active');
export const TeamBoundaryTeamsAreSelected = () => Attribute.called('data-state').of(TeamBoundariesPage.teamsTab).as(state => state === 'active');
export const TeamMemberDraft = () => notes<{ teamMemberDraft: {
  openclaw: { choice: string; leader: string; remove: string }; matcha: { choice: string; leader: string; remove: string };
  draftName: string; noMatch: string; exactSearch: string; openClawChoices: string[]; matchaChoices: string[];
} }>().get('teamMemberDraft');
export const TeamMemberDraftWasPrepared = () => notes().has('teamMemberDraft');
export const TeamMemberDraftDialogWasOpened = () => notes().has('teamMemberDraftOriginalSource');
export const TeamMemberDraftOriginalSource = () => notes<{ teamMemberDraftOriginalSource: string }>().get('teamMemberDraftOriginalSource');
export const TeamMemberDraftSource = () => Text.of(TeamBoundariesPage.selectedSource);
export const TeamMemberDraftOriginalRuntime = () => notes<{ teamMemberDraftOriginalRuntime: string }>().get('teamMemberDraftOriginalRuntime');
async function optionLabels(actor: AnswersQuestions, choices: typeof TeamBoundariesPage.memberOptions) {
  return Promise.all((await actor.answer(choices)).map(choice => actor.answer(Attribute.called('aria-label').of(choice))));
}
export const TeamMemberChoiceLabels = () => Question.about('the ordered available native Agent choices', actor => optionLabels(actor, TeamBoundariesPage.memberOptions));
export const TeamMemberDraftView = () => Question.about('the current member picker, sole leader and Team name without changing them', async actor => {
  const selected = await optionLabels(actor, TeamBoundariesPage.selectedLeader);
  if (selected.length > 1) throw new Error('The manual Team draft must have at most one selected leader');
  return {
    runtime: await actor.answer(Text.of(TeamBoundariesPage.runtime)), search: await actor.answer(Value.of(TeamBoundariesPage.memberSearch)),
    name: await actor.answer(Value.of(TeamBoundariesPage.draftName)), choices: await actor.answer(TeamMemberChoiceLabels()),
    selected: await optionLabels(actor, TeamBoundariesPage.checkedOptions), leaders: await optionLabels(actor, TeamBoundariesPage.leaderOptions), chosenLeader: selected[0] ?? null,
    createEnabled: await actor.answer(TeamBoundariesPage.create.isEnabled()), alerts: await actor.answer(TeamBoundariesPage.manualAlerts.count()),
    status: await actor.answer(Text.ofAll(TeamBoundariesPage.manualStatuses)),
  };
});
export const TeamBoundaryListIsReady = () => Question.about('the current Team sidebar shows its actual collection or empty state without a pending sync or error', async actor =>
  await actor.answer(TeamBoundariesPage.teamList.isVisible())
  && await actor.answer(TeamBoundariesPage.loading.count()) === 0
  && await actor.answer(TeamBoundariesPage.errors.count()) === 0
  && (await actor.answer(TeamBoundariesPage.teamNames.count()) > 0 || await actor.answer(TeamBoundariesPage.emptyTeamList.isVisible())),
);
export const InvalidTeamSkillAlert = () => Text.of(TeamBoundariesPage.alert);
export const InvalidTeamSkillCreateIsEnabled = () => TeamBoundariesPage.create.isEnabled();
export const OriginalTeamsAreUnchanged = () => notes<TeamBoundaryNotes>().get('originalTeamsUnchanged');
export const InvalidTeamSkillReceipt = () => notes<TeamBoundaryNotes>().get('invalidTeamSkillReceipt');
export const ElectronTeamBoundaryReceipt = () => notes<TeamBoundaryNotes>().get('electronTeamBoundaryReceipt');
export const RustTeamBoundaryReceipt = () => notes<TeamBoundaryNotes>().get('rustTeamBoundaryReceipt');

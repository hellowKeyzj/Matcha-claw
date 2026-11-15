import { Ensure, equals, includes } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Clear, Click, Enter, Hover, Press, Text, Value, isActive, isEnabled, isVisible } from '@serenity-js/web';
import {
  ArmTeamRunSearch, ConfirmTeamDeleteCancelled, ConfirmTeamRunDeleted, ConfirmTeamRunOpen, MarkTeamRunOpen, ObserveTeamDeleteFocus, ObserveTeamRunDelete, ObserveTeamRunDraft, ObserveTeamRunSearch, OpenTeamBoundaryDialog,
  PrepareTeamCanvas, PrepareTeamRunDelete, PrepareTeamRunQueries, PrepareTeamRunSearch, ReconcileTeamRunSearch, RememberTeamDeleteCancellation, RestoreTeamRunChat,
} from '../interactions/team-boundaries.interaction.js';
import { SessionSearchPage } from '../pages/session-search.page.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamBoundaryListIsReady, TeamBoundaryTeamsAreSelected, TeamCanvasIsInteractive, TeamMemberDraftSource, TeamMemberDraftView, TeamRunDelete, TeamRunDraftRuntime, TeamRunDraftSource, TeamRunDraftWasOpened, TeamRunQueries, TeamRunSearch, TeamRunSearchWasPrepared } from '../questions/team-boundaries.question.js';
import { RememberUnfilteredSessionList, RestoreSessionSearchUi } from './session-search.task.js';

const ChooseSearchRuntime = (runtime: Parameters<typeof TeamBoundariesPage.runtimeChoice>[0]) => Task.where('#actor restores the exact Team member directory through its runtime menu',
  Check.whether(Text.of(TeamBoundariesPage.runtime), equals(runtime)).andIfSo().otherwise(
    Click.on(TeamBoundariesPage.runtime), Click.on(TeamBoundariesPage.runtimeChoice(runtime)), Wait.until(TeamBoundariesPage.runtimes.count(), equals(0)),
  ),
  Wait.until(Text.of(TeamBoundariesPage.runtime), equals(runtime)),
);
export const CreateSearchTeamAndRuns = (evidence: 'team-run-search' | 'team-delete-cancel' | 'team-canvas-controls' | 'team-canvas-pan' | 'team-node-draft' | 'team-node-save' | 'team-start-cron-draft' | 'team-start-webhook-draft' | 'team-node-details' | 'team-rule-draft' | 'team-end-lifecycle' | 'team-edge-lifecycle' | 'team-edge-edit' | 'team-control-run' | 'team-rule-lifecycle' | 'team-node-position' | 'team-canvas-direction' | 'team-canvas-arrange' | 'team-rule-run' | 'team-rule-no-artifact' | 'team-start-cron-save' | 'team-start-cron-run' | 'team-human-approve' | 'team-human-deny' | 'team-human-abort' | 'team-human-dismiss' | 'team-human-details' | 'team-human-node-approval' | 'team-join-run' | 'team-join-details' | 'team-join-input-review' | 'team-human-stop' | 'team-run-delete' | 'team-graph-yaml-export' | 'team-graph-yaml-import' | 'team-graph-yaml-rejection' | 'team-assignment-draft' | 'team-assignment-lifecycle' | 'team-assignment-details' | 'team-role-session' | 'team-role-session-selection' = 'team-run-search') => Task.where('#actor prepares two real task labels through a single-leader manual Team and its normal new-task entry',
  RememberUnfilteredSessionList(), PrepareTeamRunSearch(evidence), Click.on(TeamBoundariesPage.teamsTab),
  Wait.until(TeamBoundaryTeamsAreSelected(), equals(true)), Wait.upTo(Duration.ofSeconds(45)).until(TeamBoundaryListIsReady(), equals(true)),
  OpenTeamBoundaryDialog(), Wait.until(TeamBoundariesPage.createDialogs.count(), equals(1)),
  notes().set('teamRunDraftSource', TeamMemberDraftSource()), Ensure.that(Value.of(TeamBoundariesPage.draftName), equals('')),
  Click.on(TeamBoundariesPage.manual), Wait.until(TeamBoundariesPage.memberSearch, isVisible()),
  Wait.until(Text.of(TeamBoundariesPage.runtime).as(name => name === 'OpenClaw' || name === 'Matcha Agent'), equals(true)),
  notes().set('teamRunDraftRuntime', Text.of(TeamBoundariesPage.runtime)),
  Ensure.that(TeamBoundariesPage.leaderOptions.count(), equals(0)), Ensure.that(Value.of(TeamBoundariesPage.memberSearch), equals('')),
  Wait.upTo(Duration.ofSeconds(45)).until(TeamBoundariesPage.refreshMembers, isEnabled()),
  notes().set('teamRunDraftView', TeamMemberDraftView()), ObserveTeamRunDraft('before'),
  ChooseSearchRuntime('Matcha Agent'), Wait.upTo(Duration.ofSeconds(45)).until(TeamBoundariesPage.refreshMembers, isEnabled()),
  Enter.theValue(TeamRunSearch().name).into(TeamBoundariesPage.draftName), Click.on(TeamBoundariesPage.memberOption(TeamRunSearch().leader.choice)),
  Wait.until(TeamBoundariesPage.selectedLeader.count(), equals(1)), Ensure.that(TeamBoundariesPage.create, isEnabled()),
  ArmTeamRunSearch('create-team'), notes().set('teamRunCreateArmed', true), Click.on(TeamBoundariesPage.create), ReconcileTeamRunSearch(),
  Wait.until(TeamBoundariesPage.progressDialogs.count(), equals(0)), Wait.until(TeamBoundariesPage.teamSessionHeader, isVisible()),
  Wait.until(TeamBoundaryListIsReady(), equals(true)), Hover.over(TeamBoundariesPage.teamHeader(TeamRunSearch().name)),
  Wait.until(TeamBoundariesPage.newRun(TeamRunSearch().name), isEnabled()), ArmTeamRunSearch('create-run'),
  Click.on(TeamBoundariesPage.newRun(TeamRunSearch().name)), ReconcileTeamRunSearch(), PrepareTeamRunQueries(),
  Wait.until(TeamBoundariesPage.teamSessionHeader, isVisible()),
);
export const ExerciseOwnedTeamRunDeletion = () => Task.where('#actor deletes only its exact owned Run once and reopens the untouched same-Team survivor with its original native session',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamRunDelete(),
  Click.on(TeamBoundariesPage.runActions), Wait.until(TeamBoundariesPage.teamMenus.count(), equals(1)), Click.on(TeamBoundariesPage.deleteRun),
  notes().set('teamRunDeleteDialogOwned', true), Wait.until(TeamBoundariesPage.deleteDialogs.count(), equals(1)), ObserveTeamRunDelete('confirmation'),
  ArmTeamRunSearch('delete-run'), Click.on(TeamBoundariesPage.confirmDelete), ReconcileTeamRunSearch(), Wait.until(TeamBoundariesPage.deleteDialogs.count(), equals(0)),
  Click.on(TeamBoundariesPage.teamsTab), Wait.until(TeamBoundaryListIsReady(), equals(true)),
  Check.whether(Attribute.called('aria-expanded').of(TeamBoundariesPage.teamHeader(TeamRunSearch().name)), equals('true')).andIfSo().otherwise(Click.on(TeamBoundariesPage.teamHeader(TeamRunSearch().name))),
  MarkTeamRunOpen(), Click.on(TeamBoundariesPage.run(TeamRunDelete().selector)), ConfirmTeamRunOpen(), Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)),
  Wait.until(Text.of(TeamBoundariesPage.canvasHeading), equals(TeamRunDelete().heading)), ObserveTeamRunDelete('survivor'),
);
export const DismissOwnedRunDeletion = () => Task.where('#actor confirms its original Run deletion Call and dismisses only its own unsubmitted Run confirmation before Team cleanup',
  ReconcileTeamRunSearch(),
  Check.whether(notes().has('teamRunDeleteDialogOwned'), equals(true)).andIfSo(
    Check.whether(TeamBoundariesPage.deleteDialogs.count(), equals(1)).andIfSo(Click.on(TeamBoundariesPage.cancelDelete)),
  ),
  Wait.until(TeamBoundariesPage.deleteDialogs.count(), equals(0)),
);

export const ExerciseTeamRunSearch = () => Task.where('#actor searches real task labels rather than Team names or Run ids and opens its exact older task',
  Ensure.that(Attribute.called('aria-expanded').of(TeamBoundariesPage.teamHeader(TeamRunSearch().name)), equals('false')),
  Click.on(SessionSearchPage.searchButton), Wait.until(SessionSearchPage.searches.count(), equals(1)),
  Enter.theValue(TeamRunQueries().broad).into(SessionSearchPage.search),
  ObserveTeamRunSearch('sorted', TeamRunQueries().broad, true),
  Enter.theValue(TeamRunQueries().exact).into(SessionSearchPage.search), ObserveTeamRunSearch('exact-label', TeamRunQueries().exact, true),
  Enter.theValue(TeamRunSearch().name).into(SessionSearchPage.search), ObserveTeamRunSearch('name-not-label', TeamRunSearch().name, true),
  Enter.theValue(TeamRunQueries().runId).into(SessionSearchPage.search), ObserveTeamRunSearch('id-not-label', TeamRunQueries().runId, true),
  Clear.theValueOf(SessionSearchPage.search), ObserveTeamRunSearch('clear-collapsed', '', false),
  Click.on(TeamBoundariesPage.teamHeader(TeamRunSearch().name)), ObserveTeamRunSearch('expanded-unfiltered', '', true),
  Enter.theValue(TeamRunQueries().exact).into(SessionSearchPage.search), ObserveTeamRunSearch('exact-expanded', TeamRunQueries().exact, true),
  Clear.theValueOf(SessionSearchPage.search), ObserveTeamRunSearch('clear-expanded', '', true),
  Enter.theValue(TeamRunQueries().exact).into(SessionSearchPage.search), MarkTeamRunOpen(),
  Click.on(TeamBoundariesPage.run(TeamRunQueries().selector)), ConfirmTeamRunOpen(),
  ObserveTeamRunSearch('opened-match', TeamRunQueries().exact, true),
);
const OpenOwnedTeamDeleteDialog = () => Task.where('#actor opens deletion only for its exact owned Team and sees safe initial Cancel focus',
  Hover.over(TeamBoundariesPage.teamHeader(TeamRunSearch().name)), Click.on(TeamBoundariesPage.actions(TeamRunSearch().name)),
  Wait.until(TeamBoundariesPage.teamMenus.count(), equals(1)), Click.on(TeamBoundariesPage.deleteTeam),
  Wait.until(TeamBoundariesPage.deleteDialogs.count(), equals(1)), Ensure.that(Text.of(TeamBoundariesPage.deleteDescription), includes(TeamRunSearch().name)),
  ObserveTeamDeleteFocus('before-assertion'), Wait.until(TeamBoundariesPage.cancelDelete, isActive()), Ensure.that(TeamBoundariesPage.confirmDelete, isEnabled()),
);
export const CancelOwnedTeamDeletion = () => Task.where('#actor cancels Team deletion using both Cancel and Escape without altering native facts',
  RememberTeamDeleteCancellation(), notes().set('teamDeleteCancelDialogOwned', true), OpenOwnedTeamDeleteDialog(),
  Click.on(TeamBoundariesPage.cancelDelete), Wait.until(TeamBoundariesPage.deleteDialogs.count(), equals(0)),
  Wait.until(TeamBoundariesPage.teamMenus.count(), equals(0)), ConfirmTeamDeleteCancelled('cancel-button'),
  OpenOwnedTeamDeleteDialog(), Press.the('Escape'), Wait.until(TeamBoundariesPage.deleteDialogs.count(), equals(0)),
  Wait.until(TeamBoundariesPage.teamMenus.count(), equals(0)), ConfirmTeamDeleteCancelled('cancel-escape'),
);
export const DismissOwnedTeamDeleteCancellation = () => Task.where('#actor dismisses only its owned deletion confirmation before independent lifecycle cleanup',
  Check.whether(notes().has('teamDeleteCancelDialogOwned'), equals(true)).andIfSo(
    Check.whether(TeamBoundariesPage.deleteDialogs.count(), equals(1)).andIfSo(
      ObserveTeamDeleteFocus('before-dismissal'), Click.on(TeamBoundariesPage.cancelDelete),
    ),
    Wait.until(TeamBoundariesPage.deleteDialogs.count(), equals(0)),
  ),
);

export const DeleteSearchTeam = () => Task.where('#actor reconciles prior mutations and deletes only its confirmed owned Team through the normal confirmation dialog',
  Check.whether(notes().has('teamRunCreateArmed'), equals(true)).andIfSo(
    ReconcileTeamRunSearch(),
    Check.whether(SessionSearchPage.searches.count(), equals(1)).andIfSo(Click.on(SessionSearchPage.search), Press.the('Escape')),
    Click.on(TeamBoundariesPage.teamsTab), Wait.until(SessionSearchPage.searches.count(), equals(0)), ArmTeamRunSearch('delete-team'),
    Hover.over(TeamBoundariesPage.teamHeader(TeamRunSearch().name)), Click.on(TeamBoundariesPage.actions(TeamRunSearch().name)),
    Click.on(TeamBoundariesPage.deleteTeam), Wait.until(TeamBoundariesPage.deleteDialogs.count(), equals(1)),
    Click.on(TeamBoundariesPage.confirmDelete), ReconcileTeamRunSearch(),
    Wait.until(TeamBoundariesPage.deleteDialogs.count(), equals(0)), Wait.until(TeamBoundaryListIsReady(), equals(true)), ConfirmTeamRunDeleted(),
  ),
);
export const RestoreSearchTeamDraft = () => Task.where('#actor clears only its own Team draft and restores the original creation source and runtime',
  Check.whether(TeamRunDraftWasOpened(), equals(true)).andIfSo(
    Click.on(TeamBoundariesPage.teamsTab),
    Check.whether(TeamBoundariesPage.progressDialogs.count(), equals(0)).andIfSo(OpenTeamBoundaryDialog()),
    Wait.until(TeamBoundariesPage.createDialogs.count(), equals(1)), Click.on(TeamBoundariesPage.manual),
    Check.whether(TeamBoundariesPage.removeMember(TeamRunSearch().leader.remove).isPresent(), equals(true))
      .andIfSo(Click.on(TeamBoundariesPage.removeMember(TeamRunSearch().leader.remove))),
    Ensure.that(TeamBoundariesPage.leaderOptions.count(), equals(0)),
    Check.whether(Value.of(TeamBoundariesPage.draftName), equals('')).andIfSo().otherwise(
      Ensure.that(Value.of(TeamBoundariesPage.draftName), equals(TeamRunSearch().name)), Clear.theValueOf(TeamBoundariesPage.draftName),
    ),
    Ensure.that(Value.of(TeamBoundariesPage.memberSearch), equals('')), ChooseSearchRuntime(TeamRunDraftRuntime()),
    Wait.upTo(Duration.ofSeconds(45)).until(TeamBoundariesPage.refreshMembers, isEnabled()),
    notes().set('teamRunDraftView', TeamMemberDraftView()), ObserveTeamRunDraft('restored'),
    Check.whether(TeamMemberDraftSource(), equals(TeamRunDraftSource())).andIfSo().otherwise(Click.on(TeamBoundariesPage.teamSkillTab)),
    Ensure.that(TeamMemberDraftSource(), equals(TeamRunDraftSource())), Click.on(TeamBoundariesPage.cancel),
    Wait.until(TeamBoundariesPage.progressDialogs.count(), equals(0)),
  ),
);
export const ReturnFromTeamRunSearch = () => Task.where('#actor restores its original empty Agent Chat, disclosures, selection and sidebar independently of deletion',
  Check.whether(TeamRunSearchWasPrepared(), equals(true)).andIfSo(
    Click.on(SessionSearchPage.agentTab), RestoreTeamRunChat(),
  ),
  RestoreSessionSearchUi(),
);

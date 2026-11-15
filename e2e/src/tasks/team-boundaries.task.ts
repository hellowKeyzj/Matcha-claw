import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Ensure, equals } from '@serenity-js/assertions';
import { Clear, Click, Enter, Press, Text, Value, isEnabled, isVisible } from '@serenity-js/web';
import {
  CompareOriginalTeams, CompleteInvalidTeamSkillPicker, ConfirmTeamMemberDraftUnchanged, DismissTeamBoundaryDialog, ObserveTeamMemberDraft, OpenTeamBoundaryDialog,
  PrepareInvalidTeamSkill, PrepareTeamMemberDraft, RememberOriginalTeams, RemoveInvalidTeamSkill,
  SubmitAdditionalTeamSkillInput, SubmitMismatchedTeamSkillTarget, ValidateInvalidTeamSkill,
} from '../interactions/team-boundaries.interaction.js';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import {
  TeamBoundaryAgentsAreSelected, TeamBoundaryListIsReady, TeamBoundarySidebarWasSaved, TeamBoundarySidebarWasVisible,
  TeamBoundaryTeamsAreSelected, TeamBoundaryWasAgents, TeamMemberChoiceLabels, TeamMemberDraft, TeamMemberDraftDialogWasOpened,
  TeamMemberDraftOriginalRuntime, TeamMemberDraftOriginalSource, TeamMemberDraftSource, TeamMemberDraftView, TeamMemberDraftWasPrepared,
} from '../questions/team-boundaries.question.js';
import { EnterChat } from './chat.task.js';

const OpenTeamsSidebar = () => Task.where('#actor opens the settled Team sidebar and remembers the prior tab and visibility',
  notes().set('teamBoundarySidebarWasVisible', ChatLayoutPage.sessions.isVisible()),
  notes().set('teamBoundaryWasAgents', TeamBoundaryAgentsAreSelected()),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
  Click.on(TeamBoundariesPage.teamsTab), Wait.until(TeamBoundaryTeamsAreSelected(), equals(true)),
  Wait.upTo(Duration.ofSeconds(45)).until(TeamBoundaryListIsReady(), equals(true)),
);

export const CheckInvalidTeamSkillPackage = () => Task.where('#actor checks the exact public invalid receipt for its own temporary TeamSkill',
  PrepareInvalidTeamSkill(),
  ValidateInvalidTeamSkill(),
);

export const ReviewInvalidTeamSkillThroughUI = () => Task.where('#actor submits its invalid TeamSkill through the real Team creation UI and native picker',
  OpenTeamsSidebar(), RememberOriginalTeams(),
  OpenTeamBoundaryDialog(),
  Wait.until(TeamBoundariesPage.createDialog, isVisible()),
  Click.on(TeamBoundariesPage.teamSkillTab),
  Wait.upTo(Duration.ofSeconds(45)).until(TeamBoundariesPage.choosePackage, isEnabled()),
  Click.on(TeamBoundariesPage.choosePackage),
  Click.on(TeamBoundariesPage.chooseDirectory),
  CompleteInvalidTeamSkillPicker(),
  Wait.upTo(Duration.ofSeconds(45)).until(TeamBoundariesPage.alert, isVisible()),
);

export const CancelInvalidTeamSkillReview = () => Task.where('#actor cancels the rejected Team creation and compares the original collection',
  Click.on(TeamBoundariesPage.cancel),
  Wait.until(TeamBoundariesPage.createDialogs.count(), equals(0)),
  Wait.until(TeamBoundaryListIsReady(), equals(true)),
  CompareOriginalTeams(),
);

const ChooseTeamDraftRuntime = (runtime: Parameters<typeof TeamBoundariesPage.runtimeChoice>[0]) => Task.where('#actor chooses the exact member directory from the runtime menu',
  Check.whether(Text.of(TeamBoundariesPage.runtime), equals(runtime)).andIfSo().otherwise(
    Click.on(TeamBoundariesPage.runtime), Wait.until(TeamBoundariesPage.runtimes.count(), equals(2)),
    Click.on(TeamBoundariesPage.runtimeChoice(runtime)), Wait.until(TeamBoundariesPage.runtimes.count(), equals(0)),
  ),
  Wait.until(Text.of(TeamBoundariesPage.runtime), equals(runtime)),
);
const SelectTeamDraftRuntime = (runtime: 'OpenClaw' | 'Matcha Agent') => Task.where(`#actor verifies the real ${runtime} member directory`,
  ChooseTeamDraftRuntime(runtime), Wait.upTo(Duration.ofSeconds(45)).until(TeamBoundariesPage.refreshMembers, isEnabled()),
  Wait.until(TeamMemberChoiceLabels(), equals(runtime === 'OpenClaw' ? TeamMemberDraft().openClawChoices : TeamMemberDraft().matchaChoices)),
);
const RecordTeamDraft = (phase: string, expected: Parameters<typeof ObserveTeamMemberDraft>[1]) => Task.where(`#actor samples the ${phase} Team member draft`,
  notes().set('teamMemberDraftView', TeamMemberDraftView()), ObserveTeamMemberDraft(phase, expected),
);

export const OpenTeamMemberDraft = () => Task.where('#actor opens the normal Team creation dialog and chooses manual members without submitting',
  EnterChat(), Ensure.that(TeamBoundariesPage.sidebarSearch.count(), equals(0)), OpenTeamsSidebar(),
  Ensure.that(TeamBoundariesPage.createDialogs.count(), equals(0)), PrepareTeamMemberDraft(),
  OpenTeamBoundaryDialog(), Wait.until(TeamBoundariesPage.createDialogs.count(), equals(1)),
  notes().set('teamMemberDraftOriginalSource', TeamMemberDraftSource()),
  Ensure.that(Value.of(TeamBoundariesPage.draftName), equals('')),
  Click.on(TeamBoundariesPage.manual), Wait.until(TeamBoundariesPage.memberSearch, isVisible()),
  Wait.upTo(Duration.ofSeconds(45)).until(Text.of(TeamBoundariesPage.runtime).as(name => name === 'OpenClaw' || name === 'Matcha Agent'), equals(true)),
  notes().set('teamMemberDraftOriginalRuntime', Text.of(TeamBoundariesPage.runtime)),
  Ensure.that(Value.of(TeamBoundariesPage.memberSearch), equals('')), Ensure.that(TeamBoundariesPage.leaderOptions.count(), equals(0)),
  notes().set('teamMemberDraftOwnsFields', true),
  SelectTeamDraftRuntime('OpenClaw'), RecordTeamDraft('openclaw-empty', { runtime: 'OpenClaw', members: [], leader: null }),
);
export const ExerciseTeamMemberDraft = () => Task.where('#actor searches, combines two peer Agents, switches the only leader and observes succession after removal',
  Enter.theValue(TeamMemberDraft().draftName).into(TeamBoundariesPage.draftName),
  Enter.theValue(TeamMemberDraft().noMatch).into(TeamBoundariesPage.memberSearch),
  Wait.until(TeamBoundariesPage.memberOptions.count(), equals(0)), Wait.until(TeamBoundariesPage.manualStatuses.count(), equals(1)),
  RecordTeamDraft('no-match', { runtime: 'OpenClaw', members: [], leader: null, search: 'absent', named: true }),
  Clear.theValueOf(TeamBoundariesPage.memberSearch),
  Enter.theValue(TeamMemberDraft().exactSearch).into(TeamBoundariesPage.memberSearch),
  Wait.until(TeamBoundariesPage.memberOptions.count(), equals(1)), Click.on(TeamBoundariesPage.memberOption(TeamMemberDraft().openclaw.choice)),
  Wait.until(TeamBoundariesPage.selectedLeader.count(), equals(1)),
  RecordTeamDraft('first-leader', { runtime: 'OpenClaw', members: ['openclaw'], leader: 'openclaw', search: 'match', named: true }),
  Clear.theValueOf(TeamBoundariesPage.memberSearch), SelectTeamDraftRuntime('Matcha Agent'),
  RecordTeamDraft('peer-switched', { runtime: 'Matcha Agent', members: ['openclaw'], leader: 'openclaw', named: true }),
  Click.on(TeamBoundariesPage.memberOption(TeamMemberDraft().matcha.choice)), Wait.until(TeamBoundariesPage.leaderOptions.count(), equals(2)),
  RecordTeamDraft('mixed-members', { runtime: 'Matcha Agent', members: ['openclaw', 'matcha'], leader: 'openclaw', named: true }),
  Click.on(TeamBoundariesPage.leaderLabel(TeamMemberDraft().matcha.leader)),
  RecordTeamDraft('mixed-leader', { runtime: 'Matcha Agent', members: ['openclaw', 'matcha'], leader: 'matcha', named: true }),
  Click.on(TeamBoundariesPage.removeMember(TeamMemberDraft().matcha.remove)), Wait.until(TeamBoundariesPage.leaderOptions.count(), equals(1)),
  RecordTeamDraft('leader-reassigned', { runtime: 'Matcha Agent', members: ['openclaw'], leader: 'openclaw', named: true }),
  SelectTeamDraftRuntime('OpenClaw'),
  RecordTeamDraft('peer-return', { runtime: 'OpenClaw', members: ['openclaw'], leader: 'openclaw', named: true }),
  Click.on(TeamBoundariesPage.memberOption(TeamMemberDraft().openclaw.choice)),
  Wait.until(TeamBoundariesPage.leaderOptions.count(), equals(0)),
  RecordTeamDraft('empty-again', { runtime: 'OpenClaw', members: [], leader: null, named: true }),
);

export const RestoreTeamMemberDraftFields = () => Task.where('#actor clears only the owned Team name and selected members before cancelling',
  Check.whether(notes().has('teamMemberDraftOwnsFields'), equals(true)).andIfSo(
    Check.whether(TeamBoundariesPage.createDialogs.count(), equals(1)).andIfSo(
      Check.whether(TeamBoundariesPage.removeMember(TeamMemberDraft().matcha.remove).isPresent(), equals(true)).andIfSo(
        Click.on(TeamBoundariesPage.removeMember(TeamMemberDraft().matcha.remove)),
      ),
      Check.whether(TeamBoundariesPage.removeMember(TeamMemberDraft().openclaw.remove).isPresent(), equals(true)).andIfSo(
        Click.on(TeamBoundariesPage.removeMember(TeamMemberDraft().openclaw.remove)),
      ),
      Ensure.that(TeamBoundariesPage.leaderOptions.count(), equals(0)),
      Check.whether(Value.of(TeamBoundariesPage.memberSearch), equals('')).andIfSo().otherwise(
        Check.whether(Value.of(TeamBoundariesPage.memberSearch), equals(TeamMemberDraft().noMatch)).andIfSo().otherwise(
          Ensure.that(Value.of(TeamBoundariesPage.memberSearch), equals(TeamMemberDraft().exactSearch)),
        ),
        Clear.theValueOf(TeamBoundariesPage.memberSearch), Wait.until(Value.of(TeamBoundariesPage.memberSearch), equals('')),
      ),
      Check.whether(Value.of(TeamBoundariesPage.draftName), equals('')).andIfSo().otherwise(
        Ensure.that(Value.of(TeamBoundariesPage.draftName), equals(TeamMemberDraft().draftName)), Clear.theValueOf(TeamBoundariesPage.draftName),
        Wait.until(Value.of(TeamBoundariesPage.draftName), equals('')),
      ),
    ),
  ),
);
export const RestoreTeamMemberDraftDialog = () => Task.where('#actor restores the previous creation source, cancels and verifies focus returned to the entry',
  Check.whether(TeamMemberDraftDialogWasOpened(), equals(true)).andIfSo(
    Check.whether(TeamBoundariesPage.createDialogs.count(), equals(1)).andIfSo(
      Check.whether(TeamBoundariesPage.runtimes.count(), equals(0)).andIfSo().otherwise(
        Press.the('Escape'), Wait.until(TeamBoundariesPage.runtimes.count(), equals(0)),
      ),
      Check.whether(notes().has('teamMemberDraftOwnsFields'), equals(true)).andIfSo(ChooseTeamDraftRuntime(TeamMemberDraftOriginalRuntime())),
      Check.whether(TeamMemberDraftSource(), equals(TeamMemberDraftOriginalSource())).andIfSo().otherwise(Click.on(TeamBoundariesPage.teamSkillTab)),
      Ensure.that(TeamMemberDraftSource(), equals(TeamMemberDraftOriginalSource())),
    ),
    DismissTeamBoundaryDialog(), Wait.until(TeamBoundariesPage.focusedCreate.count(), equals(1)),
  ).otherwise(DismissTeamBoundaryDialog()),
);
export const ConfirmTeamMemberDraftRestored = () => Task.where('#actor checks the untouched Team collection and both peers independently of UI cleanup',
  Check.whether(TeamMemberDraftWasPrepared(), equals(true)).andIfSo(ConfirmTeamMemberDraftUnchanged()),
);

export const RestoreTeamBoundaryDialog = () => Task.where('#actor restores its own Team creation dialog', DismissTeamBoundaryDialog());
export const RestoreTeamBoundarySidebar = () => Task.where('#actor restores the original Agent or Teams tab and session-list visibility after its own dialog is dismissed',
  Check.whether(TeamBoundarySidebarWasSaved(), equals(true)).andIfSo(
    Check.whether(TeamBoundaryWasAgents(), equals(true)).andIfSo(
      Click.on(TeamBoundariesPage.agentsTab), Wait.until(TeamBoundaryAgentsAreSelected(), equals(true)),
    ).otherwise(Click.on(TeamBoundariesPage.teamsTab), Wait.until(TeamBoundaryTeamsAreSelected(), equals(true))),
    Check.whether(TeamBoundarySidebarWasVisible(), equals(false)).andIfSo(
      Check.whether(ChatLayoutPage.collapseSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.collapseSessions)),
      Wait.until(ChatLayoutPage.sessions.isVisible(), equals(false)),
    ),
  ),
);
export const CleanupInvalidTeamSkillPackage = () => Task.where('#actor removes its own temporary TeamSkill even when UI restoration fails', RemoveInvalidTeamSkill());

export const CheckElectronTeamBoundary = () => Task.where('#actor checks the public Electron TeamSkill request boundary',
  SubmitMismatchedTeamSkillTarget(),
);

export const CheckRustTeamBoundary = () => Task.where('#actor checks the public Rust TeamSkill request boundary',
  SubmitAdditionalTeamSkillInput(),
);

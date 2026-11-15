import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Press, Select, isEnabled } from '@serenity-js/web';
import { ObserveTeamAssignmentDraft, PrepareTeamAssignmentDraft, PrepareTeamCanvas } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive } from '../questions/team-boundaries.question.js';

const OpenAssignmentDraft = (kind: 'work' | 'review') => Task.where(`#actor opens a fresh unsaved ${kind} from the real palette`,
  Click.on(TeamBoundariesPage.nodePalette), Wait.until(TeamBoundariesPage.nodePaletteChoices.count(), equals(7)),
  notes().set('teamAssignmentDraftOwned', true), Click.on(kind === 'work' ? TeamBoundariesPage.workNodeChoice : TeamBoundariesPage.reviewNodeChoice),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
);

const ExerciseAssignmentDraft = (kind: 'work' | 'review') => Task.where(`#actor edits and discards the ${kind} assignment, rejects a missing role and retains the original native session`,
  OpenAssignmentDraft(kind), ObserveTeamAssignmentDraft(kind, 'opened'),
  Enter.theValue('E2E 未保存分工 🍵').into(TeamBoundariesPage.nodeTitle),
  Enter.theValue('  请核对茶室清单 🍵\n保留第二行与结尾空格  \n').into(TeamBoundariesPage.assignmentPrompt),
  Check.whether(kind, equals('work')).andIfSo(
    Click.on(TeamBoundariesPage.assignmentOutput), Enter.theValue('  tea-report.md  ').into(TeamBoundariesPage.assignmentArtifact),
  ),
  ObserveTeamAssignmentDraft(kind, 'edited'), Click.on(TeamBoundariesPage.expandAssignmentPrompt), ObserveTeamAssignmentDraft(kind, 'expanded'),
  Click.on(TeamBoundariesPage.collapseAssignmentPrompt), ObserveTeamAssignmentDraft(kind, 'collapsed'),
  Select.value('').from(TeamBoundariesPage.assignmentRole), ObserveTeamAssignmentDraft(kind, 'invalid-role'),
  Ensure.that(TeamBoundariesPage.saveNode, isEnabled()), Click.on(TeamBoundariesPage.saveNode), ObserveTeamAssignmentDraft(kind, 'rejected-save'),
  Select.value('leader').from(TeamBoundariesPage.assignmentRole), ObserveTeamAssignmentDraft(kind, 'role-restored'),
  Click.on(TeamBoundariesPage.cancelNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamAssignmentDraft(kind, 'cancelled'),
  OpenAssignmentDraft(kind), ObserveTeamAssignmentDraft(kind, 'fresh'), Press.the('Escape'),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamAssignmentDraft(kind, 'escaped'),
);

export const ExerciseOwnedTeamAssignmentDraft = () => Task.where('#actor checks unsaved Work and Review instructions, exact role/session defaults, expansion, local rejection and discard without native graph or session writes',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamAssignmentDraft(),
  ExerciseAssignmentDraft('work'), ExerciseAssignmentDraft('review'),
);

export const DismissOwnedTeamAssignmentDraft = () => Task.where('#actor dismisses only its owned unsaved assignment editor before independent Team cleanup',
  Check.whether(notes().has('teamAssignmentDraftOwned'), equals(true)).andIfSo(
    Check.whether(TeamBoundariesPage.nodeDialogs.count(), equals(1)).andIfSo(Click.on(TeamBoundariesPage.cancelNode)),
    Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  ),
);

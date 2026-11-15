import { equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter } from '@serenity-js/web';
import { ObserveTeamNodeDetails, PrepareTeamCanvas, PrepareTeamNodeDraft } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive, TeamNodeDetailIsReady, TeamNodeDraft } from '../questions/team-boundaries.question.js';

const OpenOwnedNodeDetail = (tab: 'output' | 'input' | 'activity' | 'approval', phase: Parameters<typeof ObserveTeamNodeDetails>[0] = tab) => Task.where(`#actor opens the owned Start ${tab} tab and reads its settled native-backed state`,
  Click.on(tab === 'output' ? TeamBoundariesPage.nodeOutputTab : tab === 'input' ? TeamBoundariesPage.nodeInputTab : tab === 'activity' ? TeamBoundariesPage.nodeActivityTab : TeamBoundariesPage.nodeApprovalTab),
  Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)),
  Check.whether(tab === 'activity', equals(true)).andIfSo(Click.on(TeamBoundariesPage.nodeActivityRecord)), ObserveTeamNodeDetails(phase),
);

export const ExerciseOwnedTeamNodeDetails = () => Task.where('#actor inspects all four unstarted Start detail tabs, retains its unsaved title across navigation and discards it without changing native Run facts',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamNodeDraft(),
  notes().set('teamNodeEditorOwned', true), Click.on(TeamBoundariesPage.canvasNode(TeamNodeDraft().selector)),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamNodeDetails('config'),
  Enter.theValue(TeamNodeDraft().draft).into(TeamBoundariesPage.nodeTitle), ObserveTeamNodeDetails('edited'),
  OpenOwnedNodeDetail('output'), OpenOwnedNodeDetail('input'), OpenOwnedNodeDetail('activity'), OpenOwnedNodeDetail('approval'),
  Click.on(TeamBoundariesPage.nodeConfigTab), Wait.until(TeamNodeDetailIsReady(), equals(true)), ObserveTeamNodeDetails('config-restored'),
  Click.on(TeamBoundariesPage.cancelNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  Click.on(TeamBoundariesPage.canvasNode(TeamNodeDraft().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamNodeDetails('reopened'),
  OpenOwnedNodeDetail('output', 'output-close'), Click.on(TeamBoundariesPage.nodeDetailClose), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
);

export const DismissOwnedTeamNodeDetails = () => Task.where('#actor dismisses only its owned node detail sheet through its visible configuration Cancel before independent Team cleanup',
  Check.whether(notes().has('teamNodeEditorOwned'), equals(true)).andIfSo(
    Check.whether(TeamBoundariesPage.nodeDialogs.count(), equals(1)).andIfSo(
      Click.on(TeamBoundariesPage.nodeConfigTab), Click.on(TeamBoundariesPage.cancelNode),
    ),
    Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  ),
);

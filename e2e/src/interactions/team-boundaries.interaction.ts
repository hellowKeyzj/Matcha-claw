import { Interaction, Wait, notes, type Answerable } from '@serenity-js/core';
import { equals } from '@serenity-js/assertions';
import { Click, Text } from '@serenity-js/web';
import { CallLog } from '../abilities/call-log.ability.js';
import { Subagents } from '../abilities/subagents.ability.js';
import { UseTeamBoundaries } from '../abilities/team-boundaries.ability.js';
import { UseChat } from '../abilities/use-chat.ability.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';

export const PrepareTeamCanvas = () => Interaction.where('#actor binds the fitted canvas and exact native graph to its owned active Run', async actor => {
  await actor.abilityTo(UseTeamBoundaries).prepareTeamCanvas(actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const PrepareTeamNodeDraft = () => Interaction.where('#actor binds its unsaved node draft to the exact native owned Start node', async actor => {
  await notes().set('teamNodeDraft', actor.abilityTo(UseTeamBoundaries).prepareTeamNodeDraft()).performAs(actor);
});
export const ObserveTeamNodeDraft = (phase: Parameters<UseTeamBoundaries['observeTeamNodeDraft']>[0]) => Interaction.where(`#actor verifies ${phase} preserves its native Start node and all Team facts`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamNodeDraft(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ObserveTeamStartCron = (phase: Parameters<UseTeamBoundaries['observeTeamStartCron']>[0]) => Interaction.where(`#actor verifies ${phase} Cron draft and validation without native Team mutation`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamStartCron(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ObserveTeamStartCronSave = (phase: Parameters<UseTeamBoundaries['observeTeamStartCronSave']>[0]) => Interaction.where(`#actor verifies ${phase} Cron persistence, exact native attempts and unchanged unstarted Team facts`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamStartCronSave(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ObserveTeamStartWebhook = (phase: Parameters<UseTeamBoundaries['observeTeamStartWebhook']>[0]) => Interaction.where(`#actor verifies ${phase} Webhook preview and rejected saves without reading its token or registering an endpoint`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamStartWebhook(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ObserveTeamNodeDetails = (phase: Parameters<UseTeamBoundaries['observeTeamNodeDetails']>[0]) => Interaction.where(`#actor verifies ${phase} node detail content and preserved draft against exact native Run facts`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamNodeDetails(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ObserveTeamRuleDraft = (phase: Parameters<UseTeamBoundaries['observeTeamRuleDraft']>[0]) => Interaction.where(`#actor verifies ${phase} rule draft, validation and exact unchanged owned graph`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamRuleDraft(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ObserveTeamRuleNode = (phase: Parameters<UseTeamBoundaries['observeTeamRuleNode']>[0]) => Interaction.where(`#actor verifies ${phase} rule node against exact native configuration and unchanged Team facts`, async actor => {
  const node = await actor.abilityTo(UseTeamBoundaries).observeTeamRuleNode(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
  await notes().set('teamRuleNode', node).performAs(actor);
});
export const ObserveTeamEndNode = (phase: Parameters<UseTeamBoundaries['observeTeamEndNode']>[0]) => Interaction.where(`#actor verifies ${phase} End node against the committed native graph and unchanged Team facts`, async actor => {
  const node = await actor.abilityTo(UseTeamBoundaries).observeTeamEndNode(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
  await notes().set('teamEndNode', node).performAs(actor);
});
export const ObserveTeamEdge = (phase: Parameters<UseTeamBoundaries['observeTeamEdge']>[0]) => Interaction.where(`#actor verifies ${phase} connection against its exact native graph and original Team facts`, async actor => {
  const edge = await actor.abilityTo(UseTeamBoundaries).observeTeamEdge(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
  await notes().set('teamCanvasEdge', edge).performAs(actor);
});
export const ObserveTeamRuleConnection = (phase: Parameters<UseTeamBoundaries['observeTeamRuleConnection']>[0]) => Interaction.where(`#actor verifies ${phase} rule activation against its exact original graph Call`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamRuleConnection(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const PrepareTeamHuman = () => Interaction.where('#actor freezes its exact native manual graph before creating a human decision', async actor => {
  await notes().set('teamHumanNode', await actor.abilityTo(UseTeamBoundaries).prepareTeamHuman()).performAs(actor);
});
export const ObserveTeamHuman = (phase: Parameters<UseTeamBoundaries['observeTeamHuman']>[0]) => Interaction.where(`#actor verifies ${phase} against its exact human approval, graph, attempts and original Team facts`, async actor => {
  const node = await actor.abilityTo(UseTeamBoundaries).observeTeamHuman(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
  await notes().set('teamHumanNode', node).performAs(actor);
});
export const ObserveTeamHumanDetails = (tab: 'output' | 'activity' | 'approval') => Interaction.where(`#actor verifies the human ${tab} against the original completed approval and attempt without native mutation`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamCompletedNodeDetails('human', tab, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ObserveTeamJoinDetails = (tab: 'output' | 'input' | 'activity' | 'approval') => Interaction.where(`#actor verifies the Join ${tab} against its exact completed native attempt without mutating the original graph or approval`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamCompletedNodeDetails('join', tab, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ObserveTeamJoin = (phase: Parameters<UseTeamBoundaries['observeTeamJoin']>[0]) => Interaction.where(`#actor verifies ${phase} against both exact native Join inputs and the original human approval`, async actor => {
  const node = await actor.abilityTo(UseTeamBoundaries).observeTeamJoin(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
  await notes().set('teamJoinNode', node).performAs(actor);
});
export const ArmTeamRunStop = () => Interaction.where('#actor anchors its single Stop click to the exact waiting owned native Run', async actor => {
  await actor.abilityTo(UseTeamBoundaries).armTeamRunStop(actor.abilityTo(CallLog));
});
export const ReconcileTeamRunStop = () => Interaction.where('#actor confirms only its original Stop Call without resending cancellation', async actor => {
  await actor.abilityTo(UseTeamBoundaries).reconcileTeamRunStop(actor.abilityTo(CallLog));
});
export const ObserveTeamRunStop = (phase: Parameters<UseTeamBoundaries['observeTeamRunStop']>[0]) => Interaction.where(`#actor verifies ${phase} against the exact cancelled Run and retained non-actionable approval`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamRunStop(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ArmTeamHumanApproval = () => Interaction.where('#actor anchors its single decision click to the exact pending native approval', async actor => {
  await actor.abilityTo(UseTeamBoundaries).armTeamHumanApproval(actor.abilityTo(CallLog));
});
export const ReconcileTeamHumanApproval = () => Interaction.where('#actor confirms only its original native approval Call without submitting again', async actor => {
  await actor.abilityTo(UseTeamBoundaries).reconcileTeamHumanApproval(actor.abilityTo(CallLog));
});
export const ObserveTeamCronRun = (phase: Parameters<UseTeamBoundaries['observeTeamCronRun']>[0]) => Interaction.where(`#actor verifies ${phase} against the real timed Cron batch, native attempts and exact owned Run`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamCronRun(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ObserveTeamRuleExecutionDetails = (tab: Parameters<UseTeamBoundaries['observeTeamRuleExecutionDetails']>[0]) => Interaction.where(`#actor compares the visible rule ${tab} with its exact completed native attempt and output branch`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamRuleExecutionDetails(tab);
});
export const PrepareTeamControlRun = () => Interaction.where('#actor freezes the exact persisted control graph and native attempts before its one Start click', async actor => {
  const labels = await actor.abilityTo(UseTeamBoundaries).prepareTeamControlRun(actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
  await notes().set('teamControlRun', labels).performAs(actor);
});
export const ReconcileTeamControlRun = (purpose: 'execution' | 'cleanup' = 'execution') => Interaction.where('#actor confirms only its original native Run start Call without starting again', async actor => {
  await actor.abilityTo(UseTeamBoundaries).reconcileTeamControlRun(actor.abilityTo(CallLog), purpose);
});
export const ObserveTeamControlRun = () => Interaction.where('#actor verifies all control attempts completed with their exact native identities and no model dispatch', async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamControlRun(actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const PrepareTeamNodeSave = () => Interaction.where('#actor binds its two normal node saves to the exact owned native Start node', async actor => {
  await notes().set('teamNodeSave', actor.abilityTo(UseTeamBoundaries).prepareTeamNodeSave()).performAs(actor);
});
export const ArmTeamNodeSave = (phase: Parameters<UseTeamBoundaries['armTeamNodeSave']>[0]) => Interaction.where(`#actor anchors its one ${phase} click before native graph editing`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).armTeamNodeSave(phase, actor.abilityTo(CallLog));
});
export const ReconcileTeamNodeSave = () => Interaction.where('#actor confirms only its original native graph patch Call without resending', async actor => {
  await actor.abilityTo(UseTeamBoundaries).reconcileTeamNodeSave(actor.abilityTo(CallLog));
});
export const ObserveTeamNodeSave = (phase: Parameters<UseTeamBoundaries['observeTeamNodeSave']>[0]) => Interaction.where(`#actor verifies ${phase} has only its expected owned title change and exact native graph Call`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamNodeSave(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const PrepareTeamNodePosition = () => Interaction.where('#actor freezes its exact persisted End position, direction and native attempts before pointer editing', async actor => {
  await actor.abilityTo(UseTeamBoundaries).prepareTeamNodePosition();
});
export const DragTeamNodePosition = (direction: Parameters<UseTeamBoundaries['dragTeamNodePosition']>[0]) => Interaction.where(`#actor drags only its owned End node ${direction} with a real pointer gesture`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).dragTeamNodePosition(direction);
});
export const ObserveTeamNodePosition = (phase: Parameters<UseTeamBoundaries['observeTeamNodePosition']>[0]) => Interaction.where(`#actor verifies ${phase} persists only its owned node position through the exact original layout Call`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamNodePosition(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ObserveTeamCanvasDirection = (phase: Parameters<UseTeamBoundaries['observeTeamCanvasDirection']>[0]) => Interaction.where(`#actor verifies ${phase} layout direction changes only presentation and preserves the exact native graph and attempts`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamCanvasDirection(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ObserveTeamArrangement = (phase: Parameters<UseTeamBoundaries['observeTeamArrangement']>[0]) => Interaction.where(`#actor verifies ${phase} arrangement against persisted positions, native attempts and its remounted Run canvas`, async actor => {
  const runs = await actor.abilityTo(UseTeamBoundaries).observeTeamArrangement(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
  await notes().set('teamArrangementRuns', runs).performAs(actor);
});
export const ReleaseTeamArrangement = () => Interaction.where('#actor releases only its original detached arrangement canvas observation', async actor => {
  await actor.abilityTo(UseTeamBoundaries).releaseTeamArrangement();
});
export const DragTeamCanvas = (direction: Parameters<UseTeamBoundaries['dragTeamCanvas']>[0]) => Interaction.where(`#actor pans the owned canvas ${direction} using real mouse down, movement and release`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).dragTeamCanvas(direction);
});
export const ObserveTeamCanvas = (phase: Parameters<UseTeamBoundaries['observeTeamCanvas']>[0]) => Interaction.where(`#actor verifies ${phase} changes only its canvas view, not the native graph or Team facts`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamCanvas(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});

export const PrepareTeamRunSearch = (evidence: Parameters<UseTeamBoundaries['prepareRunSearch']>[2]) => Interaction.where('#actor freezes the original Team and native peer facts before its single-leader search fixture', async actor => {
  const prepared = await actor.abilityTo(UseTeamBoundaries).prepareRunSearch(await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftFacts(), evidence);
  await notes().set('teamRunSearch', prepared).performAs(actor);
});
export const PrepareTeamRunDelete = () => Interaction.where('#actor freezes the original owned Run and same-Team survivor before deleting only one Run', async actor => {
  await notes().set('teamRunDelete', await actor.abilityTo(UseTeamBoundaries).prepareTeamRunDelete()).performAs(actor);
});
export const ObserveTeamRunDelete = (phase: Parameters<UseTeamBoundaries['observeTeamRunDelete']>[0]) => Interaction.where(`#actor verifies ${phase} preserves the same Team and exact other native Run and session bindings`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamRunDelete(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const PrepareTeamYamlExport = () => Interaction.where('#actor freezes its exact connected native graph before one normal YAML download', async actor => {
  await actor.abilityTo(UseTeamBoundaries).prepareTeamYamlExport(actor.abilityTo(CallLog));
});
export const ArmTeamYamlDownload = () => Interaction.where('#actor observes its original graph download before the normal menu click', actor => {
  actor.abilityTo(UseTeamBoundaries).armTeamYamlDownload();
});
export const DownloadTeamGraphYaml = () => Interaction.where('#actor downloads its exact owned graph YAML once through the real Run menu', async actor => {
  await actor.abilityTo(UseTeamBoundaries).completeTeamYamlDownload();
});
export const ObserveTeamYamlExport = () => Interaction.where('#actor verifies the original YAML download preserves the complete native graph, other Run and Team facts', async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamYamlExport(actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const PrepareTeamYamlImport = () => Interaction.where('#actor freezes its original Start graph and two exact UTF-8 YAML input files', async actor => {
  await actor.abilityTo(UseTeamBoundaries).prepareTeamYamlImport();
});
export const ArmTeamYamlImport = (phase: 'import' | 'restore') => Interaction.where(`#actor anchors its one ${phase} file selection before the normal YAML menu click`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).armTeamYamlImport(phase, actor.abilityTo(CallLog));
});
export const CompleteTeamYamlChoice = () => Interaction.where('#actor selects only its original YAML file through the normal menu file chooser', async actor => {
  await actor.abilityTo(UseTeamBoundaries).completeTeamYamlChoice();
});
export const ReconcileTeamYamlImport = () => Interaction.where('#actor confirms only its original YAML import Call without selecting another file', async actor => {
  await actor.abilityTo(UseTeamBoundaries).reconcileTeamYamlImport(actor.abilityTo(CallLog));
});
export const ObserveTeamYamlImport = (phase: 'imported' | 'restored') => Interaction.where(`#actor verifies ${phase} YAML definition, replacement attempts and complete other Run isolation`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamYamlImport(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const PrepareTeamYamlRejection = () => Interaction.where('#actor freezes its complete original Runs and two real rejected YAML inputs', async actor => {
  await actor.abilityTo(UseTeamBoundaries).prepareTeamYamlRejection();
});
export const ArmTeamYamlRejection = (phase: 'unsupported' | 'foreign') => Interaction.where(`#actor anchors its one ${phase} YAML selection before the normal import menu click`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).armTeamYamlRejection(phase, actor.abilityTo(CallLog));
});
export const ReconcileTeamYamlRejection = () => Interaction.where('#actor confirms only its original native YAML decode rejection without selecting another file', async actor => {
  await actor.abilityTo(UseTeamBoundaries).reconcileTeamYamlRejection(actor.abilityTo(CallLog));
});
export const ObserveTeamYamlRejection = (phase: 'unsupported' | 'foreign' | 'refreshed') => Interaction.where(`#actor verifies ${phase} YAML feedback and complete original Run isolation without native mutation`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamYamlRejection(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const PrepareTeamAssignmentLifecycle = () => Interaction.where('#actor freezes both complete native Runs before saving its existing leader assignment', async actor => {
  await actor.abilityTo(UseTeamBoundaries).prepareTeamAssignmentLifecycle();
});
export const ObserveTeamAssignmentNode = (kind: 'work' | 'review', phase: Parameters<UseTeamBoundaries['observeTeamAssignmentNode']>[1]) => Interaction.where(`#actor verifies ${kind} ${phase} against complete native graph, unchanged attempts and exact original Calls`, async actor => {
  await notes().set('teamAssignmentNode', await actor.abilityTo(UseTeamBoundaries).observeTeamAssignmentNode(kind, phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView())).performAs(actor);
});
export const ArmTeamRoleSession = () => Interaction.where('#actor anchors one new-session click to its original owned Work draft', async actor => {
  await actor.abilityTo(UseTeamBoundaries).armTeamRoleSession(actor.abilityTo(CallLog));
});
export const ReconcileTeamRoleSession = () => Interaction.where('#actor confirms only the original role-session Call without retrying creation', async actor => {
  await actor.abilityTo(UseTeamBoundaries).reconcileTeamRoleSession(actor.abilityTo(CallLog));
});
export const ObserveTeamRoleSession = () => Interaction.where('#actor independently reads back its exact derived native session, ownership and unchanged complete graph before Save', async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamRoleSession(actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const PrepareTeamAssignmentDetails = (kind: 'work' | 'review') => Interaction.where(`#actor freezes the exact saved ${kind} and its original read-only detail Call anchor`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).prepareTeamAssignmentDetails(kind, actor.abilityTo(CallLog));
});
export const ObserveTeamAssignmentDetails = (kind: 'work' | 'review', tab: Parameters<UseTeamBoundaries['observeTeamAssignmentDetails']>[1]) => Interaction.where(`#actor verifies ${kind} ${tab} against its exact pending attempt, native detail payload and unchanged complete Run facts`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamAssignmentDetails(kind, tab, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const PrepareTeamAssignmentDraft = () => Interaction.where('#actor freezes its exact native default role session before unsaved Work and Review configuration', async actor => {
  await actor.abilityTo(UseTeamBoundaries).prepareTeamAssignmentDraft();
});
export const ObserveTeamAssignmentDraft = (kind: 'work' | 'review', phase: Parameters<UseTeamBoundaries['observeTeamAssignmentDraft']>[1]) => Interaction.where(`#actor verifies ${kind} ${phase} assignment fields without changing either native Run`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamAssignmentDraft(kind, phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const RememberTeamDeleteCancellation = () => Interaction.where('#actor records its settled owned Team, two Runs, Chat and public Call anchor before cancelling deletion', async actor => {
  await actor.abilityTo(UseTeamBoundaries).rememberTeamDeleteCancellation(actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});
export const ObserveTeamDeleteFocus = (phase: Parameters<UseTeamBoundaries['observeTeamDeleteFocus']>[0]) => Interaction.where(`#actor records the real deletion confirmation focus ${phase} without changing it`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamDeleteFocus(phase);
});
export const ConfirmTeamDeleteCancelled = (phase: string) => Interaction.where(`#actor verifies ${phase} admitted no Team mutation and preserved native Runs, sessions and Chat`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).confirmTeamDeleteCancelled(phase, actor.abilityTo(CallLog), await actor.abilityTo(Subagents).draftFacts(), await actor.abilityTo(UseChat).applicationDraftView());
});

export const ObserveTeamRunDraft = (phase: 'before' | 'restored') => Interaction.where(`#actor verifies its ${phase} Team creation draft`, async actor => {
  const view = await actor.answer(notes<{ teamRunDraftView: Parameters<UseTeamBoundaries['observeRunSearchDraft']>[1] }>().get('teamRunDraftView'));
  await actor.abilityTo(UseTeamBoundaries).observeRunSearchDraft(phase, view);
});
export const ArmTeamRunSearch = (operation: Parameters<UseTeamBoundaries['armRunSearch']>[0]) => Interaction.where(`#actor arms its one ${operation} click before any native mutation`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).armRunSearch(operation, actor.abilityTo(CallLog));
});
export const ReconcileTeamRunSearch = () => Interaction.where('#actor reconciles only the armed Team Calls through the public native audit without resending', async actor => {
  await actor.abilityTo(UseTeamBoundaries).reconcileRunSearch(actor.abilityTo(CallLog));
});
export const PrepareTeamRunQueries = () => Interaction.where('#actor derives its search cases from two real native task numbers and Run identities', async actor => {
  await notes().set('teamRunQueries', actor.abilityTo(UseTeamBoundaries).runSearchCases()).performAs(actor);
});
export const ObserveTeamRunSearch = (phase: string, query: Answerable<string>, expanded: boolean) => Interaction.where(`#actor verifies ${phase} against exact native task numbers and Run identities`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeRunSearch(phase, await actor.answer(query), expanded, await actor.abilityTo(UseChat).applicationDraftView());
});
export const MarkTeamRunOpen = () => Interaction.where('#actor marks the user click that opens its matching Run', async actor => {
  await actor.abilityTo(UseTeamBoundaries).markRunSearchOpen();
});
export const ConfirmTeamRunOpen = () => Interaction.where('#actor verifies the matching Run presents its exact native session and endpoint identity', async actor => {
  await actor.abilityTo(UseTeamBoundaries).confirmRunSearchOpen();
});
export const ConfirmTeamRunDeleted = () => Interaction.where('#actor verifies its two owned Run sessions disappeared and unrelated native facts were preserved', async actor => {
  await actor.abilityTo(UseTeamBoundaries).confirmRunSearchDeleted(await actor.abilityTo(Subagents).draftFacts());
});
export const RestoreTeamRunChat = () => Interaction.where('#actor restores the original empty Agent Chat through normal controls', async actor => {
  await actor.abilityTo(UseTeamBoundaries).restoreRunSearchChat(actor.abilityTo(UseChat));
});

export const PrepareTeamSearchControls = () => Interaction.where('#actor records the settled Team collection, public Run lists and original Chat', async actor => {
  const cases = await actor.abilityTo(UseTeamBoundaries).prepareTeamSearchControls(await actor.abilityTo(UseChat).applicationDraftFacts());
  await notes().set('teamSearchControls', cases).performAs(actor);
});
export const ObserveTeamSearchControls = (phase: string, query: string | null) => Interaction.where(`#actor verifies ${phase} preserves Team facts and the original Chat`, async actor => {
  await actor.abilityTo(UseTeamBoundaries).observeTeamSearchControls(phase, query, await actor.abilityTo(UseChat).applicationDraftFacts());
});

export const PrepareTeamMemberDraft = () => Interaction.where('#actor binds the eligible choices to both real peer rosters and the original Team collection', async actor => {
  const facts = await actor.abilityTo(Subagents).draftFacts();
  const teams = await actor.answer(Text.ofAll(TeamBoundariesPage.teamNames));
  const draft = await actor.abilityTo(UseTeamBoundaries).prepareTeamDraft(facts, teams);
  await notes().set('teamMemberDraft', draft).performAs(actor);
});
export const ObserveTeamMemberDraft = (phase: string, expected: Parameters<UseTeamBoundaries['observeTeamDraft']>[2]) => Interaction.where(`#actor verifies the exact ${phase} peer list, members and leader`, async actor => {
  const view = await actor.answer(notes<{ teamMemberDraftView: Parameters<UseTeamBoundaries['observeTeamDraft']>[1] }>().get('teamMemberDraftView'));
  await actor.abilityTo(UseTeamBoundaries).observeTeamDraft(phase, view, expected);
});
export const ConfirmTeamMemberDraftUnchanged = () => Interaction.where('#actor verifies that the native peer rosters, sessions, routing and creation audit stayed unchanged', async actor => {
  const facts = await actor.abilityTo(Subagents).draftFacts();
  const teams = await actor.answer(Text.ofAll(TeamBoundariesPage.teamNames));
  await actor.abilityTo(UseTeamBoundaries).confirmTeamDraftUnchanged(facts, teams);
});

export const PrepareInvalidTeamSkill = () => Interaction.where('#actor prepares its own non-executable invalid TeamSkill', async actor => {
  await actor.abilityTo(UseTeamBoundaries).prepareInvalidPackage();
});

export const ValidateInvalidTeamSkill = () => Interaction.where('#actor validates a temporary invalid TeamSkill through the public Renderer IPC', async actor => {
  const receipt = await actor.abilityTo(UseTeamBoundaries).validateInvalidPackage();
  await notes<{ invalidTeamSkillReceipt: typeof receipt }>().set('invalidTeamSkillReceipt', receipt).performAs(actor);
});

export const RememberOriginalTeams = () => Interaction.where('#actor remembers the existing Team collection without recording its contents', async actor => {
  actor.abilityTo(UseTeamBoundaries).rememberTeamList(await actor.answer(Text.ofAll(TeamBoundariesPage.teamNames)));
});

export const OpenTeamBoundaryDialog = () => Interaction.where('#actor opens its own Team creation dialog', async actor => {
  actor.abilityTo(UseTeamBoundaries).createDialogOpeningAttempted = true;
  await Click.on(TeamBoundariesPage.openCreate).performAs(actor);
});

export const CompleteInvalidTeamSkillPicker = () => Interaction.where('#actor selects its own invalid TeamSkill in the real native directory picker', async actor => {
  await actor.abilityTo(UseTeamBoundaries).completeInvalidPackagePicker();
});

export const CompareOriginalTeams = () => Interaction.where('#actor compares the original Team collection without recording its contents', async actor => {
  const unchanged = actor.abilityTo(UseTeamBoundaries).isTeamListUnchanged(await actor.answer(Text.ofAll(TeamBoundariesPage.teamNames)));
  await notes<{ originalTeamsUnchanged: boolean }>().set('originalTeamsUnchanged', unchanged).performAs(actor);
});

export const DismissTeamBoundaryDialog = () => Interaction.where('#actor restores only its own Team creation dialog if it remains open', async actor => {
  const ability = actor.abilityTo(UseTeamBoundaries);
  if (!ability.createDialogOpeningAttempted) return;
  if (await actor.answer(TeamBoundariesPage.createDialogs.count()) > 0) {
    await Click.on(TeamBoundariesPage.cancel).performAs(actor);
    await Wait.until(TeamBoundariesPage.createDialogs.count(), equals(0)).performAs(actor);
  }
  ability.createDialogOpeningAttempted = false;
});

export const RemoveInvalidTeamSkill = () => Interaction.where('#actor removes only its own temporary invalid TeamSkill directory', async actor => {
  await actor.abilityTo(UseTeamBoundaries).removeInvalidPackage();
});

export const SubmitMismatchedTeamSkillTarget = () => Interaction.where('#actor submits a mismatched TeamSkill target to the Electron boundary', async actor => {
  const receipt = await actor.abilityTo(UseTeamBoundaries).rejectMismatchedPackageTarget();
  await notes<{ electronTeamBoundaryReceipt: typeof receipt }>().set('electronTeamBoundaryReceipt', receipt).performAs(actor);
});

export const SubmitAdditionalTeamSkillInput = () => Interaction.where('#actor submits an extra TeamSkill input field to the Rust boundary', async actor => {
  const receipt = await actor.abilityTo(UseTeamBoundaries).rejectAdditionalPackageInput();
  await notes<{ rustTeamBoundaryReceipt: typeof receipt }>().set('rustTeamBoundaryReceipt', receipt).performAs(actor);
});

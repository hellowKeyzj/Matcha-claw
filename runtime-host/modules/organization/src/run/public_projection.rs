use std::collections::BTreeMap;

use serde::Serialize;

use crate::{
    DeliveryPhase, GraphRunId, GraphState, NodeId, OrganizationFacts, RunStartGate, TeamId,
    run::{
        approval::{ApprovalDecision, ApprovalResolutionCause, ApprovalStatus},
        continuation::{is_running_continuation, node_continuation_activities, waiting_reason},
        decision::TeamDecisionType,
        delivery::{
            AuthorizedGraphOutcome, DeliveryFailure, TerminalObservationResolution,
        },
        event::TeamEventType,
        graph::{
            self, AttemptReason, AttemptStatus, EdgeAction, GraphStatus, NodeKind, StartTrigger,
        },
        lifecycle::GraphRunLifecycleState,
        query::runtime_is_unknown,
    },
};

#[path = "public_evidence_projection.rs"]
mod public_evidence_projection;
#[path = "public_message_projection.rs"]
mod public_message_projection;
#[path = "public_review_projection.rs"]
mod public_review_projection;

pub(crate) use public_review_projection::{is_public_review_attempt, query_team_node_review_history};
pub use public_review_projection::{
    TeamNodeReviewHistoryCursor, TeamNodeReviewHistoryEntry, TeamNodeReviewHistoryPage,
    TeamNodeReviewHistoryQuery, TeamNodeReviewHistoryResult,
};

pub(crate) use public_message_projection::TeamRunMessageProjectionCache;
pub use public_message_projection::{
    TeamRunMessageCursor, TeamRunMessagePage, TeamRunMessagePageStatus, TeamRunPublicMessage,
};

pub use public_evidence_projection::{
    PublicEvidenceProjection, PublicEvidenceType, project_public_evidence,
};

/// The fixed, renderer-safe TeamRun view. It is deliberately derived only from Organization
/// durable facts. Runtime bindings, workspace references, session identities, prompts, payloads,
/// receipts, and native errors have no representation here.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamPublicProjection {
    team_id: String,
    run_id: String,
    team_revision: u64,
    runtime: TeamRuntimeState,
    start_gate: TeamRunPublicStartGate,
    graph: TeamPublicGraph,
}

impl TeamPublicProjection {
    pub fn team_id(&self) -> &str {
        &self.team_id
    }

    pub fn run_id(&self) -> &str {
        &self.run_id
    }

    pub const fn team_revision(&self) -> u64 {
        self.team_revision
    }

    pub const fn runtime(&self) -> TeamRuntimeState {
        self.runtime
    }

    pub const fn start_gate(&self) -> TeamRunPublicStartGate {
        self.start_gate
    }

    pub fn graph(&self) -> &TeamPublicGraph {
        &self.graph
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamRuntimeState {
    Confirmed,
    Unknown,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamPublicGraph {
    graph_id: String,
    workflow_plan_id: String,
    title: String,
    status: TeamPublicGraphStatus,
    layout: TeamPublicGraphLayout,
    nodes: Vec<TeamPublicNode>,
    edges: Vec<TeamPublicEdge>,
    rework: TeamPublicRework,
}

impl TeamPublicGraph {
    pub fn graph_id(&self) -> &str {
        &self.graph_id
    }

    pub fn workflow_plan_id(&self) -> &str {
        &self.workflow_plan_id
    }

    pub fn title(&self) -> &str {
        &self.title
    }

    pub const fn status(&self) -> TeamPublicGraphStatus {
        self.status
    }

    pub const fn layout(&self) -> &TeamPublicGraphLayout {
        &self.layout
    }

    pub fn nodes(&self) -> &[TeamPublicNode] {
        &self.nodes
    }

    pub fn edges(&self) -> &[TeamPublicEdge] {
        &self.edges
    }

    pub fn rework(&self) -> &TeamPublicRework {
        &self.rework
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamPublicRework {
    counters: Vec<TeamPublicReworkCounter>,
    blocked: Vec<TeamPublicBlockedRework>,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamPublicReworkCounter {
    batch_id: u64,
    source_node_id: String,
    source_port: String,
    used: u32,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamPublicBlockedRework {
    batch_id: u64,
    source_node_id: String,
    source_port: String,
    source_node_execution_id: String,
    used: u32,
    max_reworks: u32,
    blocked_at: u64,
    scope_node_ids: Vec<String>,
    edge_ids: Vec<String>,
}

#[derive(Clone, Debug, Default, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamPublicGraphLayout {
    node_positions: BTreeMap<String, TeamPublicNodePosition>,
}

impl TeamPublicGraphLayout {
    pub fn node_positions(&self) -> &BTreeMap<String, TeamPublicNodePosition> {
        &self.node_positions
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamPublicNodePosition {
    x: i64,
    y: i64,
}

impl TeamPublicNodePosition {
    pub const fn x(&self) -> i64 {
        self.x
    }

    pub const fn y(&self) -> i64 {
        self.y
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicGraphStatus {
    Pending,
    Ready,
    Running,
    Waiting,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamPublicNode {
    node_id: String,
    kind: TeamPublicNodeKind,
    source_ports: &'static [crate::NodeOutputPort],
    target_ports: &'static [&'static str],
    source_port_actions: BTreeMap<&'static str, Vec<TeamPublicEdgeAction>>,
    title: String,
    role_id: Option<String>,
    task_id: Option<String>,
    rework_limits: BTreeMap<String, u32>,
    trigger: Option<TeamPublicStartTrigger>,
    script_review_rule: Option<crate::ScriptReviewRule>,
    #[serde(skip_serializing_if = "Option::is_none")]
    status_reason: Option<&'static str>,
    attempt: TeamPublicAttempt,
}

impl TeamPublicNode {
    pub fn script_review_rule(&self) -> Option<crate::ScriptReviewRule> {
        self.script_review_rule
    }

    pub fn node_id(&self) -> &str {
        &self.node_id
    }

    pub const fn kind(&self) -> TeamPublicNodeKind {
        self.kind
    }

    pub fn source_ports(&self) -> &'static [crate::NodeOutputPort] {
        self.source_ports
    }

    pub fn target_ports(&self) -> &'static [&'static str] {
        self.target_ports
    }

    pub fn source_port_actions(&self) -> &BTreeMap<&'static str, Vec<TeamPublicEdgeAction>> {
        &self.source_port_actions
    }

    pub fn title(&self) -> &str {
        &self.title
    }

    pub fn role_id(&self) -> Option<&str> {
        self.role_id.as_deref()
    }

    pub fn task_id(&self) -> Option<&str> {
        self.task_id.as_deref()
    }

    pub fn rework_limits(&self) -> &BTreeMap<String, u32> {
        &self.rework_limits
    }

    pub fn trigger(&self) -> Option<&TeamPublicStartTrigger> {
        self.trigger.as_ref()
    }

    pub const fn status_reason(&self) -> Option<&'static str> {
        self.status_reason
    }

    pub fn attempt(&self) -> &TeamPublicAttempt {
        &self.attempt
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicNodeKind {
    Start,
    Work,
    Review,
    HumanDecision,
    ScriptReview,
    Join,
    End,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum TeamPublicStartTrigger {
    Webhook,
    Cron { expression: String },
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamPublicAttempt {
    number: u32,
    batch_id: u64,
    status: TeamPublicAttemptStatus,
    updated_at: u64,
}

impl TeamPublicAttempt {
    pub const fn number(&self) -> u32 {
        self.number
    }

    pub const fn batch_id(&self) -> u64 {
        self.batch_id
    }

    pub const fn status(&self) -> TeamPublicAttemptStatus {
        self.status
    }

    pub const fn updated_at(&self) -> u64 {
        self.updated_at
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicAttemptStatus {
    Pending,
    Ready,
    Running,
    Waiting,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamPublicEdge {
    edge_id: String,
    source_node_id: String,
    source_port: String,
    target_node_id: String,
    target_port: String,
    action: TeamPublicEdgeAction,
    status: TeamPublicEdgeStatus,
}

impl TeamPublicEdge {
    pub fn edge_id(&self) -> &str {
        &self.edge_id
    }

    pub fn source_node_id(&self) -> &str {
        &self.source_node_id
    }

    pub fn source_port(&self) -> &str {
        &self.source_port
    }

    pub fn target_node_id(&self) -> &str {
        &self.target_node_id
    }

    pub fn target_port(&self) -> &str {
        &self.target_port
    }

    pub const fn action(&self) -> TeamPublicEdgeAction {
        self.action
    }

    pub const fn status(&self) -> TeamPublicEdgeStatus {
        self.status
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicEdgeAction {
    Activate,
    Rework,
    Gate,
    Finish,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicEdgeStatus {
    Waiting,
    Satisfied,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum TeamPublicQueryOutcome {
    Available(TeamPublicProjection),
    Unavailable,
}

/// Organization-owned TeamRun facts and bounded business-result message pages. Runtime
/// bindings, prompts, transport receipts, and idempotency material remain private.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamRunPublicSnapshot {
    run: TeamRunPublicRun,
    graph: TeamPublicGraph,
    attempts: Vec<TeamRunPublicAttempt>,
    deliveries: Vec<TeamRunPublicDelivery>,
    node_continuations: Vec<TeamRunPublicNodeContinuation>,
    approvals: Vec<TeamRunPublicApproval>,
    decisions: Vec<TeamRunPublicDecision>,
    evidence: Vec<PublicEvidenceProjection>,
    artifacts: Vec<TeamRunPublicArtifact>,
    messages: Vec<TeamRunPublicMessage>,
    message_page: Option<TeamRunMessagePage>,
    events: Vec<TeamRunPublicEvent>,
    next_event_cursor: u64,
    unavailable_sections: Vec<TeamRunPublicUnavailableSection>,
    diagnostics: TeamRunPublicDiagnostics,
}

impl TeamRunPublicSnapshot {
    pub fn run(&self) -> &TeamRunPublicRun {
        &self.run
    }

    pub fn graph(&self) -> &TeamPublicGraph {
        &self.graph
    }

    pub fn attempts(&self) -> &[TeamRunPublicAttempt] {
        &self.attempts
    }

    pub fn deliveries(&self) -> &[TeamRunPublicDelivery] {
        &self.deliveries
    }

    pub fn node_continuations(&self) -> &[TeamRunPublicNodeContinuation] {
        &self.node_continuations
    }

    pub fn approvals(&self) -> &[TeamRunPublicApproval] {
        &self.approvals
    }

    pub fn decisions(&self) -> &[TeamRunPublicDecision] {
        &self.decisions
    }

    pub fn evidence(&self) -> &[PublicEvidenceProjection] {
        &self.evidence
    }

    pub fn artifacts(&self) -> &[TeamRunPublicArtifact] {
        &self.artifacts
    }

    pub fn messages(&self) -> &[TeamRunPublicMessage] {
        &self.messages
    }

    pub fn message_page(&self) -> Option<&TeamRunMessagePage> {
        self.message_page.as_ref()
    }

    pub fn events(&self) -> &[TeamRunPublicEvent] {
        &self.events
    }

    pub fn next_event_cursor(&self) -> u64 {
        self.next_event_cursor
    }

    pub fn unavailable_sections(&self) -> &[TeamRunPublicUnavailableSection] {
        &self.unavailable_sections
    }

    pub fn diagnostics(&self) -> &TeamRunPublicDiagnostics {
        &self.diagnostics
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamRunPublicRun {
    team_id: String,
    run_id: String,
    task_number: std::num::NonZeroU32,
    team_revision: u64,
    runtime: TeamRuntimeState,
    lifecycle: TeamRunPublicLifecycle,
    #[serde(skip_serializing_if = "Option::is_none")]
    design_epoch: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    graph_version: Option<String>,
    start_gate: TeamRunPublicStartGate,
    workspace: TeamRunPublicWorkspace,
}

impl TeamRunPublicRun {
    pub fn team_id(&self) -> &str {
        &self.team_id
    }

    pub fn run_id(&self) -> &str {
        &self.run_id
    }

    pub const fn task_number(&self) -> std::num::NonZeroU32 {
        self.task_number
    }

    pub const fn team_revision(&self) -> u64 {
        self.team_revision
    }

    pub const fn runtime(&self) -> TeamRuntimeState {
        self.runtime
    }

    pub const fn lifecycle(&self) -> TeamRunPublicLifecycle {
        self.lifecycle
    }

    pub fn design_epoch(&self) -> Option<&str> {
        self.design_epoch.as_deref()
    }

    pub fn graph_version(&self) -> Option<&str> {
        self.graph_version.as_deref()
    }

    pub const fn start_gate(&self) -> TeamRunPublicStartGate {
        self.start_gate
    }

    pub const fn workspace(&self) -> TeamRunPublicWorkspace {
        self.workspace
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TeamRunCreationProjection {
    pub(crate) task_number: std::num::NonZeroU32,
    pub(crate) workspace: TeamRunPublicWorkspace,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
pub struct TeamRunPublicWorkspace {
    status: TeamRunPublicWorkspaceStatus,
}

impl TeamRunPublicWorkspace {
    pub const fn status(&self) -> TeamRunPublicWorkspaceStatus {
        self.status
    }

    pub(crate) fn from_run(run: &crate::GraphRunFacts) -> Self {
        Self {
            status: if run.workspace().is_none() {
                TeamRunPublicWorkspaceStatus::Legacy
            } else if run.workspace_ready() {
                TeamRunPublicWorkspaceStatus::Ready
            } else {
                TeamRunPublicWorkspaceStatus::Preparing
            },
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamRunPublicWorkspaceStatus {
    Ready,
    Preparing,
    Legacy,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamRunPublicStartGate {
    Intake,
    Designing,
    Started,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamRunPublicLifecycle {
    Active,
    Cancelling,
    Cancelled,
    OutcomeUnknown,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamRunPublicAttempt {
    node_id: String,
    attempt_id: String,
    node_execution_id: String,
    current_attempt: bool,
    number: u32,
    batch_id: u64,
    status: TeamPublicAttemptStatus,
    reason: TeamPublicAttemptReason,
    output_port: Option<String>,
    created_at: u64,
    updated_at: u64,
}

impl TeamRunPublicAttempt {
    pub const fn current_attempt(&self) -> bool { self.current_attempt }

    pub fn node_id(&self) -> &str {
        &self.node_id
    }

    pub fn attempt_id(&self) -> &str {
        &self.attempt_id
    }

    pub fn node_execution_id(&self) -> &str {
        &self.node_execution_id
    }

    pub const fn number(&self) -> u32 {
        self.number
    }

    pub const fn batch_id(&self) -> u64 {
        self.batch_id
    }

    pub const fn status(&self) -> TeamPublicAttemptStatus {
        self.status
    }

    pub fn reason(&self) -> &TeamPublicAttemptReason {
        &self.reason
    }

    pub fn output_port(&self) -> Option<&str> {
        self.output_port.as_deref()
    }

    pub const fn created_at(&self) -> u64 {
        self.created_at
    }

    pub const fn updated_at(&self) -> u64 {
        self.updated_at
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum TeamPublicAttemptReason {
    Initial,
    Trigger,
    Edge { edge_id: String },
    Rework,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamRunPublicNodeContinuation {
    node_id: String,
    node_execution_id: String,
    delivery_id: String,
    role_id: String,
    session_ref: String,
    status: TeamPublicNodeContinuationStatus,
    reason: Option<String>,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicNodeContinuationStatus {
    Waiting,
    Running,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamRunPublicDelivery {
    delivery_id: String,
    run_id: String,
    node_id: String,
    node_execution_id: String,
    task_id: String,
    role_id: String,
    requested_at: u64,
    max_attempts: u32,
    phase: TeamRunPublicDeliveryPhase,
}

impl TeamRunPublicDelivery {
    pub fn delivery_id(&self) -> &str {
        &self.delivery_id
    }

    pub fn run_id(&self) -> &str {
        &self.run_id
    }

    pub fn node_id(&self) -> &str {
        &self.node_id
    }

    pub fn node_execution_id(&self) -> &str {
        &self.node_execution_id
    }

    pub fn task_id(&self) -> &str {
        &self.task_id
    }

    pub fn role_id(&self) -> &str {
        &self.role_id
    }

    pub const fn requested_at(&self) -> u64 {
        self.requested_at
    }

    pub const fn max_attempts(&self) -> u32 {
        self.max_attempts
    }

    pub fn phase(&self) -> &TeamRunPublicDeliveryPhase {
        &self.phase
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum TeamRunPublicDeliveryPhase {
    Pending,
    Delivering {
        attempt: u32,
        claimed_at: u64,
    },
    RetryScheduled {
        retry_at: u64,
        failure: TeamPublicDeliveryFailure,
    },
    Delivered {
        accepted_at: u64,
    },
    TerminalObserved {
        resolution: TeamPublicTerminalResolution,
    },
    Failed {
        failed_at: u64,
        failure: TeamPublicDeliveryFailure,
    },
    OutcomeUnknown {
        observed_at: u64,
    },
    Cancelled {
        cancelled_at: u64,
    },
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicDeliveryFailure {
    ReceiverRejected,
    PolicyRejected,
    Unavailable,
    TimedOut,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicTerminalResolution {
    AwaitingAuthorizedGraphResolution,
    NeedsHuman,
    GraphCompleted,
    GraphFailed,
    NodeCancelled,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamRunPublicApproval {
    #[serde(serialize_with = "serialize_approval_subject")]
    subject: crate::ApprovalSubject,
    node_id: Option<String>,
    approval_id: String,
    run_id: String,
    stage_id: String,
    role_id: String,
    reason: String,
    requested_action: String,
    content: Option<crate::run::approval::ApprovalContent>,
    risk: String,
    note: Option<String>,
    status: TeamPublicApprovalStatus,
    decision: Option<TeamPublicApprovalDecision>,
    created_at: u64,
    resolved_at: Option<u64>,
    cause: Option<TeamPublicApprovalResolutionCause>,
}

fn serialize_approval_subject<S: serde::Serializer>(subject: &crate::ApprovalSubject, serializer: S) -> Result<S::Ok, S::Error> {
    serializer.serialize_str(match subject {
        crate::ApprovalSubject::Stage { .. } => "stage",
        crate::ApprovalSubject::WorkNode { .. } => "work_node",
        crate::ApprovalSubject::HumanDecision { .. } => "human_decision",
    })
}

impl TeamRunPublicApproval {
    pub fn subject(&self) -> &crate::ApprovalSubject {
        &self.subject
    }

    pub fn node_id(&self) -> Option<&str> {
        self.node_id.as_deref()
    }

    pub fn approval_id(&self) -> &str {
        &self.approval_id
    }

    pub fn run_id(&self) -> &str {
        &self.run_id
    }

    pub fn stage_id(&self) -> &str {
        &self.stage_id
    }

    pub fn role_id(&self) -> &str {
        &self.role_id
    }

    pub fn reason(&self) -> &str {
        &self.reason
    }

    pub fn requested_action(&self) -> &str {
        &self.requested_action
    }

    pub fn content(&self) -> Option<&crate::run::approval::ApprovalContent> { self.content.as_ref() }

    pub fn risk(&self) -> &str { &self.risk }

    pub fn note(&self) -> Option<&str> { self.note.as_deref() }

    pub const fn status(&self) -> TeamPublicApprovalStatus {
        self.status
    }

    pub const fn decision(&self) -> Option<TeamPublicApprovalDecision> {
        self.decision
    }

    pub const fn created_at(&self) -> u64 {
        self.created_at
    }

    pub const fn resolved_at(&self) -> Option<u64> {
        self.resolved_at
    }

    pub const fn cause(&self) -> Option<TeamPublicApprovalResolutionCause> {
        self.cause
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicApprovalStatus {
    Pending,
    Approved,
    Denied,
    Aborted,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicApprovalDecision {
    Approve,
    Deny,
    Abort,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicApprovalResolutionCause {
    HumanDecision,
    RunCancelled,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamRunPublicDecision {
    sequence: u64,
    decision_id: String,
    run_id: String,
    stage_id: String,
    decision: TeamPublicDecisionType,
    created_at: u64,
}

impl TeamRunPublicDecision {
    pub const fn sequence(&self) -> u64 {
        self.sequence
    }

    pub fn decision_id(&self) -> &str {
        &self.decision_id
    }

    pub fn run_id(&self) -> &str {
        &self.run_id
    }

    pub fn stage_id(&self) -> &str {
        &self.stage_id
    }

    pub const fn decision(&self) -> TeamPublicDecisionType {
        self.decision
    }

    pub const fn created_at(&self) -> u64 {
        self.created_at
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicDecisionType {
    Retry,
    ProceedDegraded,
    Abort,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamRunPublicArtifact {
    artifact_id: String,
    run_id: String,
    node_id: String,
    node_execution_id: String,
    role_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    session_ref: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    agent_identity: Option<TeamRunPublicAgentIdentity>,
    files: Vec<String>,
    kind: String,
    title: String,
    content_ref: String,
    evidence_refs: Vec<TeamRunArtifactEvidenceRef>,
    attempt_id: String,
    current_attempt: bool,
    summary: Option<String>,
    evidence_count: usize,
    created_at: u64,
    updated_at: u64,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamRunPublicAgentIdentity {
    agent_id: String,
    endpoint_ref: String,
}

impl TeamRunPublicAgentIdentity {
    pub fn agent_id(&self) -> &str {
        &self.agent_id
    }

    pub fn endpoint_ref(&self) -> &str {
        &self.endpoint_ref
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum TeamRunArtifactEvidenceRef {
    Artifact { #[serde(rename = "artifactId")] artifact_id: String },
}

impl TeamRunPublicArtifact {
    pub fn session_ref(&self) -> Option<&str> { self.session_ref.as_deref() }

    pub fn agent_identity(&self) -> Option<&TeamRunPublicAgentIdentity> { self.agent_identity.as_ref() }

    pub fn files(&self) -> &[String] { &self.files }

    pub fn content_ref(&self) -> &str { &self.content_ref }

    pub fn evidence_refs(&self) -> &[TeamRunArtifactEvidenceRef] { &self.evidence_refs }

    pub fn attempt_id(&self) -> &str { &self.attempt_id }

    pub const fn current_attempt(&self) -> bool { self.current_attempt }

    pub fn artifact_id(&self) -> &str {
        &self.artifact_id
    }

    pub fn run_id(&self) -> &str {
        &self.run_id
    }

    pub fn node_id(&self) -> &str {
        &self.node_id
    }

    pub fn node_execution_id(&self) -> &str {
        &self.node_execution_id
    }

    pub fn role_id(&self) -> &str {
        &self.role_id
    }

    pub fn kind(&self) -> &str {
        &self.kind
    }

    pub fn title(&self) -> &str {
        &self.title
    }

    pub fn summary(&self) -> Option<&str> {
        self.summary.as_deref()
    }

    pub const fn evidence_count(&self) -> usize {
        self.evidence_count
    }

    pub const fn created_at(&self) -> u64 {
        self.created_at
    }

    pub const fn updated_at(&self) -> u64 {
        self.updated_at
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamRunPublicEvent {
    event_id: String,
    run_id: String,
    sequence: u64,
    event_type: TeamPublicEventType,
    created_at: u64,
    approval_id: Option<String>,
    node_execution_id: Option<String>,
    role_id: Option<String>,
    action: Option<TeamPublicEventAction>,
    decision: Option<TeamPublicApprovalDecision>,
    status: Option<TeamPublicApprovalStatus>,
    operation_count: Option<u64>,
    graph_id: Option<String>,
    workflow_plan_id: Option<String>,
}

impl TeamRunPublicEvent {
    pub fn event_id(&self) -> &str {
        &self.event_id
    }

    pub fn run_id(&self) -> &str {
        &self.run_id
    }

    pub const fn sequence(&self) -> u64 {
        self.sequence
    }

    pub const fn event_type(&self) -> TeamPublicEventType {
        self.event_type
    }

    pub const fn created_at(&self) -> u64 {
        self.created_at
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicEventType {
    GraphPatchAccepted,
    GraphReplaced,
    ReworkContinued,
    NodeProgressed,
    ApprovalRequested,
    ApprovalResolved,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamPublicEventAction {
    ContinueNode,
    ExecuteTool,
    PublishResult,
    ExternalAction,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamRunPublicDiagnostics {
    run_id: String,
    runtime: TeamRuntimeState,
    counts: TeamRunPublicCounts,
    unavailable_sections: Vec<TeamRunPublicUnavailableSection>,
}

impl TeamRunPublicDiagnostics {
    pub fn run_id(&self) -> &str {
        &self.run_id
    }

    pub const fn runtime(&self) -> TeamRuntimeState {
        self.runtime
    }

    pub const fn counts(&self) -> &TeamRunPublicCounts {
        &self.counts
    }

    pub fn unavailable_sections(&self) -> &[TeamRunPublicUnavailableSection] {
        &self.unavailable_sections
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamRunPublicCounts {
    attempts: usize,
    deliveries: usize,
    approvals: usize,
    decisions: usize,
    evidence: usize,
    artifacts: usize,
    events: usize,
}

impl TeamRunPublicCounts {
    pub const fn attempts(&self) -> usize {
        self.attempts
    }

    pub const fn deliveries(&self) -> usize {
        self.deliveries
    }

    pub const fn approvals(&self) -> usize {
        self.approvals
    }

    pub const fn decisions(&self) -> usize {
        self.decisions
    }

    pub const fn evidence(&self) -> usize {
        self.evidence
    }

    pub const fn artifacts(&self) -> usize {
        self.artifacts
    }

    pub const fn events(&self) -> usize {
        self.events
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamRunPublicUnavailableSection {
    NodeInputStates,
    Roles,
    Stages,
    WorkflowPlan,
    DispatchGroups,
    DispatchTasks,
    Dispatches,
    DispatchExecutions,
    Messages,
    NodePromptDeliveries,
    Gates,
    Kickbacks,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TeamRunPublicSnapshotUnavailable {
    MissingTeam,
    TombstonedTeam,
    MissingRun,
    ForeignRun,
    TombstonedRun,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum TeamRunPublicSnapshotQueryOutcome {
    Available(TeamRunPublicSnapshot),
    Unavailable(TeamRunPublicSnapshotUnavailable),
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum TeamRunPublicDiagnosticsQueryOutcome {
    Available(TeamRunPublicDiagnostics),
    Unavailable(TeamRunPublicSnapshotUnavailable),
}

pub type TeamRunSnapshotProjection = TeamRunPublicSnapshot;
pub type TeamRunDiagnosticsProjection = TeamRunPublicDiagnostics;

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TeamRunPublicSnapshotRequest {
    team_id: TeamId,
    run_id: GraphRunId,
    event_cursor: u64,
    event_limit: Option<usize>,
    include_messages: bool,
    message_cursor: Option<TeamRunMessageCursor>,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum TeamRunPublicSnapshotRequestError {
    EventLimitOutOfRange,
}

impl TeamRunPublicSnapshotRequest {
    pub fn try_new(
        team_id: TeamId,
        run_id: GraphRunId,
        event_cursor: u64,
        event_limit: Option<u64>,
    ) -> Result<Self, TeamRunPublicSnapshotRequestError> {
        let event_limit = event_limit
            .map(usize::try_from)
            .transpose()
            .map_err(|_| TeamRunPublicSnapshotRequestError::EventLimitOutOfRange)?;
        Ok(Self {
            team_id,
            run_id,
            event_cursor,
            event_limit,
            include_messages: true,
            message_cursor: None,
        })
    }

    pub(crate) fn with_messages(mut self, include_messages: bool, cursor: Option<TeamRunMessageCursor>) -> Self {
        self.include_messages = include_messages;
        self.message_cursor = cursor;
        self
    }

    fn unbounded(team_id: TeamId, run_id: GraphRunId) -> Self {
        Self {
            team_id,
            run_id,
            event_cursor: 0,
            event_limit: None,
            include_messages: true,
            message_cursor: None,
        }
    }

    pub fn team_id(&self) -> &TeamId {
        &self.team_id
    }

    pub fn run_id(&self) -> &GraphRunId {
        &self.run_id
    }

    pub const fn event_cursor(&self) -> u64 {
        self.event_cursor
    }

    pub const fn event_limit(&self) -> Option<usize> {
        self.event_limit
    }
}

pub(crate) fn produce_team_run_public_snapshot(
    facts: &OrganizationFacts,
    request: &TeamRunPublicSnapshotRequest,
    message_projection: &mut TeamRunMessageProjectionCache,
) -> TeamRunPublicSnapshotQueryOutcome {
    match validated_public_run(facts, request.team_id(), request.run_id()) {
        Ok(run) => TeamRunPublicSnapshotQueryOutcome::Available(build_public_snapshot(
            facts,
            request.team_id(),
            request.run_id(),
            run,
            request,
            message_projection,
        )),
        Err(reason) => {
            message_projection.clear();
            TeamRunPublicSnapshotQueryOutcome::Unavailable(reason)
        }
    }
}

/// Queries the complete safe TeamRun snapshot from Organization durable facts. This is separate
/// from `query_team_public_projection`: the compact graph view must never stand in for this API.
pub(crate) fn query_team_run_public_snapshot(
    facts: &OrganizationFacts,
    team_id: &TeamId,
    run_id: &GraphRunId,
) -> TeamRunPublicSnapshotQueryOutcome {
    let request = TeamRunPublicSnapshotRequest::unbounded(team_id.clone(), run_id.clone());
    produce_team_run_public_snapshot(facts, &request, &mut TeamRunMessageProjectionCache::default())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamNodeOutput {
    run_id: String,
    node_id: String,
    messages: Vec<TeamRunPublicMessage>,
    message_page: TeamRunMessagePage,
}

impl TeamNodeOutput {
    pub fn run_id(&self) -> &str {
        &self.run_id
    }
}

pub(crate) fn query_team_node_output(
    facts: &OrganizationFacts,
    team_id: &TeamId,
    run_id: &GraphRunId,
    node_id: &NodeId,
    cursor: Option<&TeamRunMessageCursor>,
    cache: &mut TeamRunMessageProjectionCache,
) -> Option<TeamNodeOutput> {
    let run = validated_public_run(facts, team_id, run_id).ok()?;
    run.graph().definition().node(node_id)?;
    let (messages, message_page, _) = public_message_projection::project_messages(
        facts,
        run,
        public_message_projection::MessageScope::Node(node_id, run.graph().current_attempt(node_id)),
        cursor,
        cache,
    );
    Some(TeamNodeOutput {
        run_id: run_id.as_str().to_owned(),
        node_id: node_id.as_str().to_owned(),
        messages,
        message_page,
    })
}

pub(crate) fn query_team_run_public_diagnostics(
    facts: &OrganizationFacts,
    team_id: &TeamId,
    run_id: &GraphRunId,
) -> TeamRunPublicDiagnosticsQueryOutcome {
    let run = match validated_public_run(facts, team_id, run_id) {
        Ok(run) => run,
        Err(reason) => return TeamRunPublicDiagnosticsQueryOutcome::Unavailable(reason),
    };
    let counts = TeamRunPublicCounts {
        attempts: run
            .graph()
            .executions()
            .values()
            .map(|history| history.attempts().len())
            .sum(),
        deliveries: facts.deliveries_for_run(run_id.as_str()).count(),
        approvals: facts.approvals_for_run(run_id.as_str()).count(),
        decisions: facts.decision_ledger().decisions_for_run(run_id.as_str()).count(),
        evidence: facts.evidence().records_for_run(run_id.as_str()).count(),
        artifacts: facts.artifacts_for_run(run_id.as_str()).count(),
        events: facts.events().events_for_run(run_id.as_str()).count(),
    };
    TeamRunPublicDiagnosticsQueryOutcome::Available(diagnostics_projection(
        run_id,
        runtime_state(facts, run),
        counts,
    ))
}

pub(crate) fn validated_public_run<'a>(
    facts: &'a OrganizationFacts,
    team_id: &TeamId,
    run_id: &GraphRunId,
) -> Result<&'a crate::GraphRunFacts, TeamRunPublicSnapshotUnavailable> {
    let Some(team) = facts.team(team_id) else {
        return Err(TeamRunPublicSnapshotUnavailable::MissingTeam);
    };
    if team.tombstoned() {
        return Err(TeamRunPublicSnapshotUnavailable::TombstonedTeam);
    }
    let Some(run) = facts.run(run_id) else {
        return Err(TeamRunPublicSnapshotUnavailable::MissingRun);
    };
    if run.team() != team_id {
        return Err(TeamRunPublicSnapshotUnavailable::ForeignRun);
    }
    if matches!(
        run.lifecycle().state(),
        GraphRunLifecycleState::Tombstoned { .. }
    ) {
        return Err(TeamRunPublicSnapshotUnavailable::TombstonedRun);
    }
    Ok(run)
}

fn build_public_snapshot(
    facts: &OrganizationFacts,
    team_id: &TeamId,
    run_id: &GraphRunId,
    run: &crate::GraphRunFacts,
    request: &TeamRunPublicSnapshotRequest,
    message_projection: &mut TeamRunMessageProjectionCache,
) -> TeamRunPublicSnapshot {
    let runtime = runtime_state(facts, run);
    let graph = graph_projection(run.graph());
    let attempts = run
        .graph()
        .executions()
        .values()
        .flat_map(|history| history.attempts().iter().map(|attempt| public_attempt(attempt, run)))
        .collect::<Vec<_>>();
    let deliveries = facts
        .deliveries_for_run(run_id.as_str())
        .map(public_delivery)
        .collect::<Vec<_>>();
    let node_continuations = node_continuation_activities(facts, run).into_iter()
        .map(|(activity, delivery)| {
            let request = delivery.facts();
            TeamRunPublicNodeContinuation {
                node_id: request.node_id.clone(),
                node_execution_id: request.node_execution_id.clone(),
                delivery_id: request.delivery_id.as_str().to_owned(),
                role_id: request.role_id.clone(),
                session_ref: request.session_ref.clone(),
                status: if is_running_continuation(activity, delivery) {
                    TeamPublicNodeContinuationStatus::Running
                } else {
                    TeamPublicNodeContinuationStatus::Waiting
                },
                reason: waiting_reason(delivery),
            }
        }).collect();
    let approvals = facts
        .approvals_for_run(run_id.as_str())
        .map(public_approval)
        .collect::<Vec<_>>();
    let decisions = facts
        .decision_ledger()
        .decisions_for_run(run_id.as_str())
        .map(public_decision)
        .collect::<Vec<_>>();
    let evidence = facts
        .evidence()
        .records_for_run(run_id.as_str())
        .map(project_public_evidence)
        .collect::<Vec<_>>();
    let artifacts = facts
        .artifacts_for_run(run_id.as_str())
        .map(|record| public_artifact(record, run))
        .collect::<Vec<_>>();
    let (messages, message_page, messages_missing) = if request.include_messages {
        let (messages, page, missing) = public_message_projection::project_messages(
            facts,
            run,
            public_message_projection::MessageScope::Run(&artifacts),
            request.message_cursor.as_ref(),
            message_projection,
        );
        (messages, Some(page), missing)
    } else {
        (Vec::new(), None, true)
    };
    let counts = TeamRunPublicCounts {
        attempts: attempts.len(),
        deliveries: deliveries.len(),
        approvals: approvals.len(),
        decisions: decisions.len(),
        evidence: evidence.len(),
        artifacts: artifacts.len(),
        events: facts.events().events_for_run(run_id.as_str()).count(),
    };
    let events = facts
        .events()
        .events_for_run(run_id.as_str())
        .filter(|event| event.sequence() >= request.event_cursor())
        .take(request.event_limit().unwrap_or(usize::MAX))
        .map(project_team_run_public_event)
        .collect::<Vec<_>>();
    let next_event_cursor = events.last().map_or(request.event_cursor(), |event| {
        event.sequence().saturating_add(1)
    });
    let mut diagnostics = diagnostics_projection(run_id, runtime, counts);
    if !messages_missing {
        diagnostics.unavailable_sections.retain(|section| *section != TeamRunPublicUnavailableSection::Messages);
    }
    let unavailable_sections = diagnostics.unavailable_sections.clone();
    TeamRunPublicSnapshot {
        run: TeamRunPublicRun {
            team_id: team_id.as_str().to_owned(),
            run_id: run_id.as_str().to_owned(),
            task_number: run.task_number().expect("persisted run has a task number"),
            team_revision: run.frozen_team_revision().get(),
            runtime,
            lifecycle: lifecycle_status(run.lifecycle().state()),
            design_epoch: match run.start_gate() {
                RunStartGate::Designing { design_epoch, .. } => {
                    Some(design_epoch.clone())
                }
                _ => None,
            },
            graph_version: match run.start_gate() {
                RunStartGate::Designing { .. } => {
                    crate::store::codec::graph_version(run.graph().definition()).ok()
                }
                _ => None,
            },
            start_gate: start_gate_status(run.start_gate()),
            workspace: TeamRunPublicWorkspace::from_run(run),
        },
        graph,
        attempts,
        deliveries,
        node_continuations,
        approvals,
        decisions,
        evidence,
        artifacts,
        messages,
        message_page,
        next_event_cursor,
        events,
        unavailable_sections,
        diagnostics,
    }
}

fn diagnostics_projection(
    run_id: &GraphRunId,
    runtime: TeamRuntimeState,
    counts: TeamRunPublicCounts,
) -> TeamRunPublicDiagnostics {
    TeamRunPublicDiagnostics {
        run_id: run_id.as_str().to_owned(),
        runtime,
        counts,
        unavailable_sections: unavailable_sections(),
    }
}

fn unavailable_sections() -> Vec<TeamRunPublicUnavailableSection> {
    vec![
        TeamRunPublicUnavailableSection::NodeInputStates,
        TeamRunPublicUnavailableSection::Roles,
        TeamRunPublicUnavailableSection::Stages,
        TeamRunPublicUnavailableSection::WorkflowPlan,
        TeamRunPublicUnavailableSection::DispatchGroups,
        TeamRunPublicUnavailableSection::DispatchTasks,
        TeamRunPublicUnavailableSection::Dispatches,
        TeamRunPublicUnavailableSection::DispatchExecutions,
        TeamRunPublicUnavailableSection::Messages,
        TeamRunPublicUnavailableSection::NodePromptDeliveries,
        TeamRunPublicUnavailableSection::Gates,
        TeamRunPublicUnavailableSection::Kickbacks,
    ]
}

fn public_attempt(attempt: &crate::run::graph::NodeAttempt, run: &crate::GraphRunFacts) -> TeamRunPublicAttempt {
    TeamRunPublicAttempt {
        current_attempt: !run.execution_is_retired(attempt.node_id(), attempt.fence())
            && run.graph().current_attempt(attempt.node_id()).is_some_and(|current| current.fence() == attempt.fence()),
        node_id: attempt.node_id().as_str().to_owned(),
        attempt_id: attempt.fence().attempt_id().as_str().to_owned(),
        node_execution_id: attempt.fence().node_execution_id().as_str().to_owned(),
        number: attempt.number().get(),
        batch_id: attempt.batch_id().get(),
        status: attempt_status(attempt.status()),
        reason: attempt_reason(attempt.reason()),
        output_port: attempt.output_port().map(ToOwned::to_owned),
        created_at: attempt.created_at(),
        updated_at: attempt.updated_at(),
    }
}

fn public_delivery(delivery: &crate::run::delivery::Delivery) -> TeamRunPublicDelivery {
    let facts = delivery.facts();
    TeamRunPublicDelivery {
        delivery_id: facts.delivery_id.as_str().to_owned(),
        run_id: facts.run_id.clone(),
        node_id: facts.node_id.clone(),
        node_execution_id: facts.node_execution_id.clone(),
        task_id: facts.task_id.clone(),
        role_id: facts.role_id.clone(),
        requested_at: facts.requested_at,
        max_attempts: facts.max_attempts,
        phase: delivery_phase(delivery.phase()),
    }
}

fn public_approval(approval: &crate::run::approval::Approval) -> TeamRunPublicApproval {
    let facts = approval.facts();
    let resolution = approval.resolution();
    TeamRunPublicApproval {
        subject: facts.subject.clone(),
        node_id: match &facts.subject {
            crate::ApprovalSubject::Stage { .. } => None,
            crate::ApprovalSubject::WorkNode { node_id } | crate::ApprovalSubject::HumanDecision { node_id } => Some(node_id.clone()),
        },
        approval_id: facts.approval_id.clone(),
        run_id: facts.run_id.clone(),
        stage_id: facts.stage_id.clone(),
        role_id: facts.role_id.clone(),
        reason: facts.reason.clone(),
        requested_action: facts.requested_action.clone(),
        content: facts.content.clone(),
        risk: facts.risk_summary.clone(),
        note: resolution.and_then(|item| item.note.clone()),
        status: approval_status(approval.status()),
        decision: resolution.map(|item| approval_decision(item.decision)),
        created_at: facts.requested_at,
        resolved_at: resolution.map(|item| item.resolved_at),
        cause: resolution.map(|item| approval_cause(item.cause)),
    }
}

fn public_decision(decision: &crate::TeamDecision) -> TeamRunPublicDecision {
    TeamRunPublicDecision {
        sequence: decision.sequence(),
        decision_id: decision.decision_id().to_owned(),
        run_id: decision.run_id().to_owned(),
        stage_id: decision.stage_id().to_owned(),
        decision: decision_type(decision.decision()),
        created_at: decision.created_at(),
    }
}

fn public_artifact(
    record: &crate::run::artifact::ArtifactRecord,
    run: &crate::GraphRunFacts,
) -> TeamRunPublicArtifact {
    let public = crate::run::artifact::project_public_artifact(record);
    let node = crate::NodeId::new(record.node_id());
    let agent_identity = record.producer_session_ref().and_then(|session_ref| {
        run.runtime()?.bindings().iter().find(|binding| {
            binding.team_run().as_str() == record.run_id()
                && binding.role().as_str() == record.role_id()
                && binding.session_ref() == session_ref
        })
    }).map(|binding| TeamRunPublicAgentIdentity {
        agent_id: binding.agent().as_str().to_owned(),
        endpoint_ref: binding.endpoint().as_str().to_owned(),
    });
    // Completion stores the native artifact reference, not the EvidenceRecord identity.
    let evidence_refs = record.evidence().iter().filter_map(|provenance| {
        (provenance.reference_kind() == "artifact").then(|| TeamRunArtifactEvidenceRef::Artifact {
            artifact_id: provenance.evidence_id().to_owned(),
        })
    }).collect();
    TeamRunPublicArtifact {
        artifact_id: public.artifact_id.as_str().to_owned(),
        run_id: public.run_id,
        node_id: public.node_id,
        node_execution_id: public.node_execution_id,
        role_id: public.role_id,
        session_ref: public.producer_session_ref.map(|session| session.as_str().to_owned()),
        agent_identity,
        files: public.files,
        kind: public.kind,
        title: public.title,
        content_ref: record.content_ref().to_owned(),
        evidence_refs,
        attempt_id: record.fence().attempt_id().as_str().to_owned(),
        current_attempt: !run.execution_is_retired(&node, record.fence())
            && run.graph().current_attempt(&node).is_some_and(|attempt| attempt.fence() == record.fence()),
        summary: public.summary,
        evidence_count: public.evidence_count,
        created_at: record.created_at(),
        updated_at: record.updated_at(),
    }
}

pub fn project_team_run_public_event(event: &crate::run::event::TeamEvent) -> TeamRunPublicEvent {
    let mut projection = TeamRunPublicEvent {
        event_id: event.event_id().to_owned(),
        run_id: event.run_id().to_owned(),
        sequence: event.sequence(),
        event_type: event_type(event.event_type()),
        created_at: event.created_at(),
        approval_id: None,
        node_execution_id: None,
        role_id: None,
        action: None,
        decision: None,
        status: None,
        operation_count: None,
        graph_id: None,
        workflow_plan_id: None,
    };
    match event.payload() {
        crate::run::event::TeamEventPayload::GraphPatchAccepted {
            base_graph_id,
            base_workflow_plan_id,
            operation_count,
        } => {
            projection.graph_id = Some(base_graph_id.clone());
            projection.workflow_plan_id = Some(base_workflow_plan_id.clone());
            projection.operation_count = Some(operation_count.get());
        }
        crate::run::event::TeamEventPayload::GraphReplaced {
            graph_id,
            workflow_plan_id,
        } => {
            projection.graph_id = Some(graph_id.clone());
            projection.workflow_plan_id = Some(workflow_plan_id.clone());
        }
        crate::run::event::TeamEventPayload::ReworkContinued { source_node_execution_id, .. } => {
            projection.node_execution_id = Some(source_node_execution_id.clone());
        }
        crate::run::event::TeamEventPayload::NodeProgressed { node_execution_id } => {
            projection.node_execution_id = Some(node_execution_id.as_str().to_owned());
        }
        crate::run::event::TeamEventPayload::ApprovalRequested {
            approval_id,
            node_execution_id,
            role_id,
            action,
        } => {
            projection.approval_id = Some(approval_id.as_str().to_owned());
            projection.node_execution_id = Some(node_execution_id.as_str().to_owned());
            projection.role_id = Some(role_id.as_str().to_owned());
            projection.action = Some(event_action(*action));
        }
        crate::run::event::TeamEventPayload::ApprovalResolved {
            approval_id,
            decision,
            status,
        } => {
            projection.approval_id = Some(approval_id.as_str().to_owned());
            projection.decision = Some(approval_decision(*decision));
            projection.status = Some(approval_status(*status));
        }
    }
    projection
}

fn start_gate_status(start_gate: &RunStartGate) -> TeamRunPublicStartGate {
    match start_gate {
        RunStartGate::Intake => TeamRunPublicStartGate::Intake,
        RunStartGate::Started => TeamRunPublicStartGate::Started,
        RunStartGate::Designing { .. } => TeamRunPublicStartGate::Designing,
    }
}

fn lifecycle_status(state: &GraphRunLifecycleState) -> TeamRunPublicLifecycle {
    match state {
        GraphRunLifecycleState::Active => TeamRunPublicLifecycle::Active,
        GraphRunLifecycleState::Cancelling { .. } => TeamRunPublicLifecycle::Cancelling,
        GraphRunLifecycleState::Cancelled { .. } => TeamRunPublicLifecycle::Cancelled,
        GraphRunLifecycleState::OutcomeUnknown { .. } => TeamRunPublicLifecycle::OutcomeUnknown,
        GraphRunLifecycleState::Tombstoned { .. } => {
            unreachable!("tombstoned runs are rejected before projection")
        }
    }
}

fn attempt_reason(reason: &AttemptReason) -> TeamPublicAttemptReason {
    match reason {
        AttemptReason::Initial => TeamPublicAttemptReason::Initial,
        AttemptReason::Trigger => TeamPublicAttemptReason::Trigger,
        AttemptReason::Edge(edge_id) => TeamPublicAttemptReason::Edge {
            edge_id: edge_id.as_str().to_owned(),
        },
        AttemptReason::Rework => TeamPublicAttemptReason::Rework,
    }
}

fn delivery_phase(phase: &DeliveryPhase) -> TeamRunPublicDeliveryPhase {
    match phase {
        DeliveryPhase::Pending => TeamRunPublicDeliveryPhase::Pending,
        DeliveryPhase::Delivering(claim) => TeamRunPublicDeliveryPhase::Delivering {
            attempt: claim.attempt(),
            claimed_at: claim.claimed_at(),
        },
        DeliveryPhase::RetryScheduled { retry_at, failure } => {
            TeamRunPublicDeliveryPhase::RetryScheduled {
                retry_at: *retry_at,
                failure: delivery_failure(*failure),
            }
        }
        DeliveryPhase::Delivered { accepted_at, .. } => TeamRunPublicDeliveryPhase::Delivered {
            accepted_at: *accepted_at,
        },
        DeliveryPhase::TerminalObserved { observation } => {
            TeamRunPublicDeliveryPhase::TerminalObserved {
                resolution: terminal_resolution(observation.resolution()),
            }
        }
        DeliveryPhase::Failed { failed_at, failure } => TeamRunPublicDeliveryPhase::Failed {
            failed_at: *failed_at,
            failure: delivery_failure(*failure),
        },
        DeliveryPhase::OutcomeUnknown { observed_at } => {
            TeamRunPublicDeliveryPhase::OutcomeUnknown {
                observed_at: *observed_at,
            }
        }
        DeliveryPhase::Cancelled { cancelled_at } => TeamRunPublicDeliveryPhase::Cancelled {
            cancelled_at: *cancelled_at,
        },
    }
}

const fn delivery_failure(failure: DeliveryFailure) -> TeamPublicDeliveryFailure {
    match failure {
        DeliveryFailure::ReceiverRejected => TeamPublicDeliveryFailure::ReceiverRejected,
        DeliveryFailure::PolicyRejected => TeamPublicDeliveryFailure::PolicyRejected,
        DeliveryFailure::Unavailable => TeamPublicDeliveryFailure::Unavailable,
        DeliveryFailure::TimedOut => TeamPublicDeliveryFailure::TimedOut,
    }
}

const fn terminal_resolution(
    resolution: &TerminalObservationResolution,
) -> TeamPublicTerminalResolution {
    match resolution {
        TerminalObservationResolution::AwaitingAuthorizedGraphResolution => {
            TeamPublicTerminalResolution::AwaitingAuthorizedGraphResolution
        }
        TerminalObservationResolution::NeedsHuman { .. } => TeamPublicTerminalResolution::NeedsHuman,
        TerminalObservationResolution::GraphResolved(resolution) => match resolution.outcome() {
            AuthorizedGraphOutcome::Completed => TeamPublicTerminalResolution::GraphCompleted,
            AuthorizedGraphOutcome::Failed => TeamPublicTerminalResolution::GraphFailed,
        },
        TerminalObservationResolution::NodeCancelled => TeamPublicTerminalResolution::NodeCancelled,
    }
}

const fn approval_status(status: ApprovalStatus) -> TeamPublicApprovalStatus {
    match status {
        ApprovalStatus::Pending => TeamPublicApprovalStatus::Pending,
        ApprovalStatus::Approved => TeamPublicApprovalStatus::Approved,
        ApprovalStatus::Denied => TeamPublicApprovalStatus::Denied,
        ApprovalStatus::Aborted => TeamPublicApprovalStatus::Aborted,
    }
}

const fn approval_decision(decision: ApprovalDecision) -> TeamPublicApprovalDecision {
    match decision {
        ApprovalDecision::Approve => TeamPublicApprovalDecision::Approve,
        ApprovalDecision::Deny => TeamPublicApprovalDecision::Deny,
        ApprovalDecision::Abort => TeamPublicApprovalDecision::Abort,
    }
}

const fn approval_cause(cause: ApprovalResolutionCause) -> TeamPublicApprovalResolutionCause {
    match cause {
        ApprovalResolutionCause::HumanDecision => TeamPublicApprovalResolutionCause::HumanDecision,
        ApprovalResolutionCause::RunCancelled => TeamPublicApprovalResolutionCause::RunCancelled,
    }
}

const fn decision_type(decision: TeamDecisionType) -> TeamPublicDecisionType {
    match decision {
        TeamDecisionType::Retry => TeamPublicDecisionType::Retry,
        TeamDecisionType::ProceedDegraded => TeamPublicDecisionType::ProceedDegraded,
        TeamDecisionType::Abort => TeamPublicDecisionType::Abort,
    }
}

const fn event_type(event_type: TeamEventType) -> TeamPublicEventType {
    match event_type {
        TeamEventType::GraphPatchAccepted => TeamPublicEventType::GraphPatchAccepted,
        TeamEventType::GraphReplaced => TeamPublicEventType::GraphReplaced,
        TeamEventType::ReworkContinued => TeamPublicEventType::ReworkContinued,
        TeamEventType::NodeProgressed => TeamPublicEventType::NodeProgressed,
        TeamEventType::ApprovalRequested => TeamPublicEventType::ApprovalRequested,
        TeamEventType::ApprovalResolved => TeamPublicEventType::ApprovalResolved,
    }
}

const fn event_action(action: crate::run::event::ApprovalAction) -> TeamPublicEventAction {
    match action {
        crate::run::event::ApprovalAction::ContinueNode => TeamPublicEventAction::ContinueNode,
        crate::run::event::ApprovalAction::ExecuteTool => TeamPublicEventAction::ExecuteTool,
        crate::run::event::ApprovalAction::PublishResult => TeamPublicEventAction::PublishResult,
        crate::run::event::ApprovalAction::ExternalAction => TeamPublicEventAction::ExternalAction,
    }
}

/// Queries the fixed public TeamRun view without making a runtime, delivery, or approval claim.
///
/// A missing/tombstoned Team or a run that belongs to another Team is unavailable. An absent
/// runtime receipt, an indeterminate delivery, or an unresolved terminal observation is retained
/// as the explicit `runtime: unknown` state while durable graph facts stay visible.
pub(crate) fn query_team_public_projection(
    facts: &OrganizationFacts,
    team_id: &TeamId,
    run_id: &GraphRunId,
) -> TeamPublicQueryOutcome {
    let Some(team) = facts.team(team_id) else {
        return TeamPublicQueryOutcome::Unavailable;
    };
    if team.tombstoned() {
        return TeamPublicQueryOutcome::Unavailable;
    }

    let Some(run) = facts.run(run_id) else {
        return TeamPublicQueryOutcome::Unavailable;
    };
    if run.team() != team_id
        || matches!(
            run.lifecycle().state(),
            GraphRunLifecycleState::Tombstoned { .. }
        )
    {
        return TeamPublicQueryOutcome::Unavailable;
    }

    TeamPublicQueryOutcome::Available(TeamPublicProjection {
        team_id: team_id.as_str().to_owned(),
        run_id: run_id.as_str().to_owned(),
        team_revision: team.revision().get(),
        runtime: runtime_state(facts, run),
        start_gate: start_gate_status(run.start_gate()),
        graph: graph_projection(run.graph()),
    })
}

fn runtime_state(
    facts: &OrganizationFacts,
    run: &crate::GraphRunFacts,
) -> TeamRuntimeState {
    if runtime_is_unknown(facts, run) {
        TeamRuntimeState::Unknown
    } else {
        TeamRuntimeState::Confirmed
    }
}

pub(crate) fn graph_projection(graph: &GraphState) -> TeamPublicGraph {
    let definition = graph.definition();
    TeamPublicGraph {
        graph_id: definition.graph_id().to_owned(),
        workflow_plan_id: definition.workflow_plan_id().to_owned(),
        title: definition.title().to_owned(),
        status: graph_status(graph::graph_status(graph)),
        rework: TeamPublicRework {
            counters: graph.rework_counts().iter().map(|(key, used)| TeamPublicReworkCounter {
                batch_id: key.batch_id.get(),
                source_node_id: key.source_node_id.as_str().to_owned(),
                source_port: key.source_port.clone(),
                used: *used,
            }).collect(),
            blocked: graph.blocked_reworks().values().map(|blocked| TeamPublicBlockedRework {
                batch_id: blocked.batch_id.get(),
                source_node_id: blocked.source_node_id.as_str().to_owned(),
                source_port: blocked.source_port.clone(),
                source_node_execution_id: blocked.source_fence.node_execution_id().as_str().to_owned(),
                used: blocked.used,
                max_reworks: blocked.max_reworks,
                blocked_at: blocked.blocked_at,
                scope_node_ids: blocked.scope.iter().map(|id| id.as_str().to_owned()).collect(),
                edge_ids: blocked.edge_ids.iter().map(|id| id.as_str().to_owned()).collect(),
            }).collect(),
        },
        layout: TeamPublicGraphLayout {
            node_positions: graph
                .layout()
                .node_positions()
                .iter()
                .map(|(node_id, position)| {
                    (
                        node_id.as_str().to_owned(),
                        TeamPublicNodePosition {
                            x: position.x(),
                            y: position.y(),
                        },
                    )
                })
                .collect(),
        },
        nodes: definition
            .nodes()
            .iter()
            .map(|definition| {
                let current = graph
                    .current_attempt(definition.id())
                    .expect("definition nodes always have an execution history");
                TeamPublicNode {
                    node_id: definition.id().as_str().to_owned(),
                    kind: node_kind(definition.kind()),
                    source_ports: definition.kind().source_ports(),
                    target_ports: definition.kind().target_ports(),
                    source_port_actions: definition.kind().source_ports().iter().map(|port| {
                        (port.as_str(), definition.kind().source_port_actions(port.as_str())
                            .iter().copied().map(edge_action).collect())
                    }).collect(),
                    title: definition.title().to_owned(),
                    role_id: definition
                        .work_assignment()
                        .map(|assignment| assignment.role_id())
                        .or_else(|| definition.review_assignment().map(|assignment| assignment.role_id()))
                        .map(ToOwned::to_owned),
                    task_id: definition
                        .work_assignment()
                        .map(|assignment| assignment.task_id().to_owned()),
                    rework_limits: definition.rework_limits().clone(),
                    script_review_rule: definition.script_review_rule(),
                    trigger: definition.trigger().map(|trigger| match trigger {
                        StartTrigger::Webhook { .. } => TeamPublicStartTrigger::Webhook,
                        StartTrigger::Cron { expression } => TeamPublicStartTrigger::Cron {
                            expression: expression.clone(),
                        },
                    }),
                    status_reason: graph.blocked_reworks()
                        .contains_key(definition.id())
                        .then_some("rework_limit_exceeded"),
                    attempt: TeamPublicAttempt {
                        number: current.number().get(),
                        batch_id: current.batch_id().get(),
                        status: attempt_status(current.status()),
                        updated_at: current.updated_at(),
                    },
                }
            })
            .collect(),
        edges: definition
            .edges()
            .iter()
            .map(|definition| TeamPublicEdge {
                edge_id: definition.id().as_str().to_owned(),
                source_node_id: definition.source_node_id().as_str().to_owned(),
                source_port: definition.source_port().to_owned(),
                target_node_id: definition.target_node_id().as_str().to_owned(),
                target_port: definition.target_port().to_owned(),
                action: edge_action(definition.action()),
                status: if graph::edge_satisfied(graph, definition) {
                    TeamPublicEdgeStatus::Satisfied
                } else {
                    TeamPublicEdgeStatus::Waiting
                },
            })
            .collect(),
    }
}

pub(crate) const fn graph_status(status: GraphStatus) -> TeamPublicGraphStatus {
    match status {
        GraphStatus::Pending => TeamPublicGraphStatus::Pending,
        GraphStatus::Ready => TeamPublicGraphStatus::Ready,
        GraphStatus::Running => TeamPublicGraphStatus::Running,
        GraphStatus::Waiting => TeamPublicGraphStatus::Waiting,
        GraphStatus::Completed => TeamPublicGraphStatus::Completed,
        GraphStatus::Failed => TeamPublicGraphStatus::Failed,
        GraphStatus::Cancelled => TeamPublicGraphStatus::Cancelled,
    }
}

const fn node_kind(kind: NodeKind) -> TeamPublicNodeKind {
    match kind {
        NodeKind::Start => TeamPublicNodeKind::Start,
        NodeKind::Work => TeamPublicNodeKind::Work,
        NodeKind::Review => TeamPublicNodeKind::Review,
        NodeKind::HumanDecision => TeamPublicNodeKind::HumanDecision,
        NodeKind::ScriptReview => TeamPublicNodeKind::ScriptReview,
        NodeKind::Join => TeamPublicNodeKind::Join,
        NodeKind::End => TeamPublicNodeKind::End,
    }
}

const fn attempt_status(status: AttemptStatus) -> TeamPublicAttemptStatus {
    match status {
        AttemptStatus::Pending => TeamPublicAttemptStatus::Pending,
        AttemptStatus::Ready => TeamPublicAttemptStatus::Ready,
        AttemptStatus::Running => TeamPublicAttemptStatus::Running,
        AttemptStatus::Waiting => TeamPublicAttemptStatus::Waiting,
        AttemptStatus::Completed => TeamPublicAttemptStatus::Completed,
        AttemptStatus::Failed => TeamPublicAttemptStatus::Failed,
        AttemptStatus::Cancelled => TeamPublicAttemptStatus::Cancelled,
    }
}

const fn edge_action(action: EdgeAction) -> TeamPublicEdgeAction {
    match action {
        EdgeAction::Activate => TeamPublicEdgeAction::Activate,
        EdgeAction::Rework => TeamPublicEdgeAction::Rework,
        EdgeAction::Gate => TeamPublicEdgeAction::Gate,
        EdgeAction::Finish => TeamPublicEdgeAction::Finish,
    }
}

#[cfg(test)]
mod tests {
    use std::num::NonZeroU32;

    use crate::{
        BeginCancellationOutcome, Delivery, DeliveryId, DeliveryLedger, DeliveryRequest,
        GraphDefinition, GraphRunFacts, GraphState, MaterializationReceipt, MemberId,
        NodeDefinition, NodeId, OrganizationFacts, RoleAssignment, RoleId, RoleKind,
        RoleMaterializationReceipt, RunRuntimeReceipt, RuntimeEndpointReference, TeamDefinition,
        TeamFacts, TeamMember, TeamRevision, TeamRole, begin_delivery,
    };

    use super::*;

    const PRIVATE_AGENT: &str = "private-agent-token";
    const PRIVATE_ENDPOINT: &str = "private-runtime-endpoint";

    #[test]
    fn durable_graph_projection_exposes_the_renderer_graph_fields_without_private_runtime_data() {
        let projection = available(facts(Some(runtime()), DeliveryLedger::default()));

        assert_eq!(projection.team_id(), "team:one");
        assert_eq!(projection.run_id(), "run:one");
        assert_eq!(projection.team_revision(), 1);
        assert_eq!(projection.runtime(), TeamRuntimeState::Confirmed);
        assert_eq!(projection.graph().graph_id(), "graph:one");
        assert_eq!(projection.graph().workflow_plan_id(), "plan:one");
        assert_eq!(projection.graph().title(), "Public graph title");
        assert_eq!(projection.graph().status(), TeamPublicGraphStatus::Ready);
        assert_eq!(projection.graph().nodes().len(), 2);
        assert_eq!(projection.graph().nodes()[1].role_id(), Some("writer"));
        assert_eq!(projection.graph().nodes()[1].task_id(), Some("draft"));
        assert_eq!(
            projection.graph().nodes()[1].attempt().status(),
            TeamPublicAttemptStatus::Pending
        );
        assert_eq!(
            projection.graph().edges()[0].action(),
            TeamPublicEdgeAction::Activate
        );

        let json = serde_json::to_string(&projection).unwrap();
        let document: serde_json::Value = serde_json::from_str(&json).unwrap();
        for node in document["graph"]["nodes"].as_array().unwrap() {
            assert_eq!(node["sourcePortActions"], serde_json::json!({
                "completed": ["activate", "gate", "finish"],
            }));
        }
        let object = document.as_object().unwrap();
        assert_eq!(object.len(), 6);
        for field in [
            "teamId",
            "runId",
            "teamRevision",
            "runtime",
            "startGate",
            "graph",
        ] {
            assert!(object.contains_key(field));
        }
        for omitted in [
            "diagnostics",
            "storageRoot",
            "budgets",
            "limits",
            "roles",
            "deliveries",
            "receipts",
            "approvals",
            "events",
            "artifacts",
            "messages",
        ] {
            assert!(!object.contains_key(omitted));
        }
        for private in [
            PRIVATE_AGENT,
            PRIVATE_ENDPOINT,
            "private prompt",
            "raw native error",
        ] {
            assert!(!json.contains(private));
        }
        assert!(!json.contains("session"));
        assert!(!json.contains("receipt"));
        assert!(!json.contains("workspace"));
    }

    #[test]
    fn absent_runtime_and_indeterminate_delivery_are_explicitly_unknown_without_hiding_graph_facts()
    {
        let without_runtime = available(facts(None, DeliveryLedger::default()));
        assert_eq!(without_runtime.runtime(), TeamRuntimeState::Unknown);
        assert_eq!(without_runtime.graph().nodes().len(), 2);

        let mut delivery = Delivery::request(DeliveryRequest {
            delivery_id: DeliveryId::new("delivery:one").unwrap(),
            team_id: "team:one".into(),
            run_id: "run:one".into(),
            node_id: "start".into(),
            node_execution_id: "start:attempt:1".into(),
            task_id: "task:one".into(),
            role_id: "writer".into(),
            session_ref: crate::ROLE_SESSION_REF_INITIAL.to_owned(),
            idempotency_key: "delivery:one".into(),
            message: "private prompt".into(),
            requested_at: 1,
            max_attempts: 2,
        })
        .unwrap();
        let _ = begin_delivery(&mut delivery, 2);
        assert!(matches!(
            crate::recover_interrupted_delivery(&mut delivery, 3),
            crate::DeliveryRecovery::OutcomeUnknown
        ));
        let ledger = DeliveryLedger::restore(crate::DeliveryLedgerSnapshot::new(vec![
            delivery.snapshot(),
        ]))
        .unwrap();

        let indeterminate = available(facts(Some(runtime()), ledger));
        assert_eq!(indeterminate.runtime(), TeamRuntimeState::Unknown);
        assert_eq!(indeterminate.graph().status(), TeamPublicGraphStatus::Ready);
    }

    #[test]
    fn lifecycle_tombstone_hides_the_projection_and_cancellation_marks_runtime_unknown() {
        let mut tombstoned = facts(Some(runtime()), DeliveryLedger::default());
        let started = tombstoned
            .begin_graph_run_cancellation(&GraphRunId::new("run:one"), "cancel:one", 2)
            .unwrap();
        assert!(matches!(started, BeginCancellationOutcome::Started(_)));
        tombstoned
            .settle_graph_run_cancellation(
                &GraphRunId::new("run:one"),
                "cancel:one",
                crate::RoleAbortOutcome::Confirmed,
                3,
            )
            .unwrap();
        tombstoned
            .tombstone_graph_run(&GraphRunId::new("run:one"), "delete:one", 4)
            .unwrap();
        assert_eq!(
            query_team_public_projection(&tombstoned, &team(), &GraphRunId::new("run:one")),
            TeamPublicQueryOutcome::Unavailable
        );

        let mut cancelling = facts(Some(runtime()), DeliveryLedger::default());
        let started = cancelling
            .begin_graph_run_cancellation(&GraphRunId::new("run:one"), "cancel:one", 2)
            .unwrap();
        assert!(matches!(started, BeginCancellationOutcome::Started(_)));
        assert_eq!(available(cancelling).runtime(), TeamRuntimeState::Unknown);
    }

    #[test]
    fn query_is_unavailable_for_missing_tombstoned_or_foreign_team_run() {
        let facts = facts(Some(runtime()), DeliveryLedger::default());
        let missing = TeamId::try_new("team:missing").unwrap();
        assert_eq!(
            query_team_public_projection(&facts, &missing, &GraphRunId::new("run:one")),
            TeamPublicQueryOutcome::Unavailable
        );

        let tombstoned = OrganizationFacts::restore(
            vec![TeamFacts::new(
                team_definition(),
                TeamRevision::initial(),
                true,
            )],
            Vec::<MaterializationReceipt>::new(),
            vec![
                GraphRunFacts::new(
                    TeamId::try_new("team:one").unwrap(),
                    TeamRevision::initial(),
                    graph(),
                    None,
                )
                .unwrap(),
            ],
            DeliveryLedger::default().snapshot(),
        )
        .unwrap();
        assert_eq!(
            query_team_public_projection(&tombstoned, &team(), &GraphRunId::new("run:one")),
            TeamPublicQueryOutcome::Unavailable
        );

        let foreign = TeamId::try_new("team:two").unwrap();
        assert_eq!(
            query_team_public_projection(&facts, &foreign, &GraphRunId::new("run:one")),
            TeamPublicQueryOutcome::Unavailable
        );
    }

    fn available(facts: OrganizationFacts) -> TeamPublicProjection {
        match query_team_public_projection(&facts, &team(), &GraphRunId::new("run:one")) {
            TeamPublicQueryOutcome::Available(projection) => projection,
            TeamPublicQueryOutcome::Unavailable => panic!("expected available projection"),
        }
    }

    fn team() -> TeamId {
        TeamId::try_new("team:one").unwrap()
    }

    fn team_definition() -> TeamDefinition {
        let member =
            TeamMember::try_new(MemberId::try_new("member:leader").unwrap(), "Leader").unwrap();
        let role = TeamRole::try_new(
            RoleId::try_new("leader").unwrap(),
            "Leader",
            RoleKind::Leader,
        )
        .unwrap();
        TeamDefinition::try_new(
            team(),
            "Test team",
            vec![member.clone()],
            vec![role.clone()],
            vec![RoleAssignment::new(
                member.member_id().clone(),
                role.role_id().clone(),
            )],
        )
        .unwrap()
    }

    fn facts(runtime: Option<RunRuntimeReceipt>, deliveries: DeliveryLedger) -> OrganizationFacts {
        OrganizationFacts::restore(
            vec![TeamFacts::new(
                team_definition(),
                TeamRevision::initial(),
                false,
            )],
            vec![materialization()],
            vec![GraphRunFacts::new(team(), TeamRevision::initial(), graph(), runtime).unwrap()],
            deliveries.snapshot(),
        )
        .unwrap()
    }

    fn graph() -> GraphState {
        GraphState::initialize(
            GraphDefinition::new(
                "graph:one",
                "plan:one",
                GraphRunId::new("run:one"),
                "Public graph title",
                vec![
                    NodeDefinition::start(
                        NodeId::new("start"),
                        "Start work",
                        NonZeroU32::new(2).unwrap(),
                        None,
                    ),
                    NodeDefinition::work(
                        NodeId::new("draft"),
                        "Draft",
                        NonZeroU32::new(3).unwrap(),
                        crate::WorkAssignment::new("draft", "writer"),
                    ),
                ],
                vec![crate::EdgeDefinition::new(
                    crate::EdgeId::new("start-to-draft"),
                    NodeId::new("start"),
                    "completed",
                    NodeId::new("draft"),
                    "input",
                    EdgeAction::Activate,
                )],
            )
            .unwrap(),
            1,
        )
    }

    fn materialization() -> MaterializationReceipt {
        let endpoint = RuntimeEndpointReference::try_new(PRIVATE_ENDPOINT).unwrap();
        MaterializationReceipt::try_new(
            team(),
            endpoint.clone(),
            vec![RoleMaterializationReceipt::new(
                RoleId::try_new("writer").unwrap(),
                crate::ManagedAgentReference::try_new(PRIVATE_AGENT).unwrap(),
                endpoint,
            )],
        )
        .unwrap()
    }

    fn runtime() -> RunRuntimeReceipt {
        use crate::RoleSessionReceipt;

        let endpoint = RuntimeEndpointReference::try_new(PRIVATE_ENDPOINT).unwrap();
        RunRuntimeReceipt::try_new(
            GraphRunId::new("run:one"),
            vec![RoleSessionReceipt::with_endpoint_session_id(
                team(),
                GraphRunId::new("run:one"),
                RoleId::try_new("writer").unwrap(),
                crate::RoleSessionRef::initial(),
                crate::EndpointSessionId::try_new("tr-one-writer-rs0").unwrap(),
                crate::ManagedAgentReference::try_new(PRIVATE_AGENT).unwrap(),
                endpoint,
            )],
        )
        .unwrap()
    }
}

use std::{
    collections::{BTreeMap, BTreeSet},
    path::PathBuf,
    time::{SystemTime, UNIX_EPOCH},
};

use serde_json::{Value, json};

use organization::{
    BeginCancellationOutcome, CommandPayload, CreateGraphRunOutcome, EdgeAction, GraphDefinition,
    GraphPatch, GraphPatchOperation, GraphRunId, GraphRunPurgeOutcome, IdempotencyKey, NodeKind,
    ResumeOutcome, RunCommand, StoreFault, TeamDecisionReceipt, TeamDecisionType,
    TeamGraphContextResult, TeamGraphContextView, TeamId, TeamNodeEventOutcome,
    TeamRunDiagnosticsQueryOutcome, TeamRunListEntry, TeamTriggerFireOutcome,
    TriggerFireRequest,
    package::{TeamSkillDependencyPlanResult, TeamSkillPackageValidation},
    run::{
        approval::{HumanDecisionCommand, HumanDecisionOutcome},
        event::{
            GraphEdgeAction, GraphNodeKind, GraphPatch as EventGraphPatch,
            GraphPatchOperation as EventGraphPatchOperation, OpaqueId,
        },
        graph::NodePosition,
        public_projection::TeamRunPublicSnapshotQueryOutcome,
        scheduler::NodePromptRetryDueQueryOutcome,
    },
};

use crate::owner::team_run::{
    ArmedTrigger, TeamDeleteOutcome, TeamMaterializationCommandOutcome, TeamNodeTerminalResolution,
    TeamNodeTerminalResult, TeamRunCommandOutcome, TeamRunTriggerOutcome,
};

pub enum TeamRuntimeStatus {
    Rejected,
    Unavailable,
    OutcomeUnknown,
}

pub(crate) fn store_fault_status(error: &StoreFault) -> TeamRuntimeStatus {
    match error {
        StoreFault::CommitOutcomeUnknown(_) | StoreFault::RecoveryRequired => {
            TeamRuntimeStatus::OutcomeUnknown
        }
        StoreFault::InvalidFacts
        | StoreFault::Design(_)
        | StoreFault::GraphPatchInput(_)
        | StoreFault::RuntimeReceipt(_)
        | StoreFault::Evidence(_)
        | StoreFault::ActivityTransition(_)
        | StoreFault::DeliveryRequest(_)
        | StoreFault::DeliveryReceipt(_)
        | StoreFault::TriggerFire(_)
        | StoreFault::TerminalObservation(_)
        | StoreFault::NativeRunOutputResolution(_)
        | StoreFault::AuthorizedGraphResolution(_)
        | StoreFault::AgentNodeEventResolution(_)
        | StoreFault::GraphPatch(_)
        | StoreFault::EventLedger(_)
        | StoreFault::ControlNodeResolution(_) => TeamRuntimeStatus::Rejected,
        _ => TeamRuntimeStatus::Unavailable,
    }
}

pub(crate) enum RoleSessionCreateScope {
    Runtime(organization::RuntimeEndpointReference),
    Design { epoch: String, generation: String },
}

pub(crate) enum RoleSessionCreateError {
    Store(StoreFault),
    Runtime(TeamRuntimeStatus),
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum TeamNodeEventCommandOutcome {
    NonTerminal(TeamNodeEventOutcome),
    Terminal(TeamNodeTerminalResult),
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum TeamRuntimeCreateSource {
    TeamSkill,
    Manual,
}

/// Typed owner ingress for the legacy `team.runtime` operation family.
///
/// This is deliberately an owner request, not a public DTO. Public adapters must construct the
/// domain inputs below before entering the Host actor; unsupported legacy projections remain an
/// explicit status rather than an invented success payload.
pub struct ManualTeamProvision {
    pub team_name: String,
    pub roles: Vec<organization::ManualTeamRoleBinding>,
}

pub(crate) enum GraphPatchDraftOperation {
    Graph(GraphPatchOperation),
    AddNode(NodeDraft),
    ReplaceNode(NodeDraft),
    AddEdge(EdgeDraft),
    ReplaceEdge(EdgeDraft),
}

pub(crate) struct NodeDraft {
    pub(crate) id: organization::NodeId,
    pub(crate) title: String,
    pub(crate) rework_limits: BTreeMap<String, u32>,
    pub(crate) role_id: String,
    pub(crate) prompt: String,
    pub(crate) assignment: NodeAssignmentDraft,
}

pub(crate) enum NodeAssignmentDraft {
    Work { task_id: String, output_artifact_kind: Option<String> },
    Review,
}

enum DecodedNode {
    Defined(organization::NodeDefinition),
    Unbound(NodeDraft),
}

impl NodeDraft {
    fn kind(&self) -> NodeKind {
        match self.assignment {
            NodeAssignmentDraft::Work { .. } => NodeKind::Work,
            NodeAssignmentDraft::Review => NodeKind::Review,
        }
    }

    fn bind(self, session: organization::RoleSessionRef) -> organization::NodeDefinition {
        let executor = organization::ExecutorPolicy::team_role_session(self.role_id, session);
        let node = match self.assignment {
            NodeAssignmentDraft::Work { task_id, output_artifact_kind } => {
                organization::NodeDefinition::work(self.id, self.title,
                    organization::WorkAssignment::typed(task_id, self.prompt, executor, output_artifact_kind))
            }
            NodeAssignmentDraft::Review => organization::NodeDefinition::review(
                self.id, self.title,
                organization::ReviewAssignment::with_executor(executor, self.prompt),
            ),
        };
        node.with_rework_limits(self.rework_limits)
    }

    fn resolve(self, bindings: &[organization::RoleSessionReceipt]) -> Result<organization::NodeDefinition, StoreFault> {
        let mut candidates = bindings.iter().filter(|binding| binding.role().as_str() == self.role_id);
        let session = candidates.next().ok_or_else(|| {
            StoreFault::Design(crate::store::DesignError::SessionBindingMismatch(self.id.clone()))
        })?;
        if candidates.next().is_some() {
            return Err(StoreFault::Design(crate::store::DesignError::SessionBindingAmbiguous(self.id)));
        }
        Ok(self.bind(session.session_ref().clone()))
    }
}

pub(crate) struct EdgeDraft {
    pub(crate) id: organization::EdgeId,
    pub(crate) source_node_id: organization::NodeId,
    pub(crate) source_port: Option<String>,
    pub(crate) target_node_id: organization::NodeId,
    pub(crate) target_port: Option<String>,
    pub(crate) action: Option<EdgeAction>,
    pub(crate) payload: organization::EdgePayloadPolicy,
    pub(crate) dependency: Option<DependencyDraft>,
}

pub(crate) struct DependencyDraft {
    pub(crate) dependency_task_id: Option<String>,
    pub(crate) task_id: Option<String>,
}

impl From<organization::EdgeDefinition> for EdgeDraft {
    fn from(edge: organization::EdgeDefinition) -> Self {
        Self {
            id: edge.id().clone(),
            source_node_id: edge.source_node_id().clone(),
            source_port: Some(edge.source_port().to_owned()),
            target_node_id: edge.target_node_id().clone(),
            target_port: Some(edge.target_port().to_owned()),
            action: Some(edge.action()),
            payload: edge.payload(),
            dependency: edge.dependency().map(|dependency| DependencyDraft {
                dependency_task_id: Some(dependency.dependency_task_id().to_owned()),
                task_id: Some(dependency.task_id().to_owned()),
            }),
        }
    }
}

impl From<GraphPatchOperation> for GraphPatchDraftOperation {
    fn from(operation: GraphPatchOperation) -> Self {
        match operation {
            GraphPatchOperation::AddEdge(edge) => Self::AddEdge(edge.into()),
            GraphPatchOperation::ReplaceEdge(edge) => Self::ReplaceEdge(edge.into()),
            operation => Self::Graph(operation),
        }
    }
}

impl EdgeDraft {
    fn resolve(
        self,
        nodes: &BTreeMap<organization::NodeId, organization::NodeDefinition>,
    ) -> Result<organization::EdgeDefinition, organization::run::graph::DefinitionError> {
        use organization::run::graph::DefinitionError;
        let source =
            nodes
                .get(&self.source_node_id)
                .ok_or_else(|| DefinitionError::UnknownEdgeSource {
                    edge_id: self.id.clone(),
                    node_id: self.source_node_id.clone(),
                })?;
        let target =
            nodes
                .get(&self.target_node_id)
                .ok_or_else(|| DefinitionError::UnknownEdgeTarget {
                    edge_id: self.id.clone(),
                    node_id: self.target_node_id.clone(),
                })?;
        let source_port = source
            .kind()
            .resolve_source_port(self.source_port.as_deref())
            .ok_or_else(|| match self.source_port {
                Some(source_port) => DefinitionError::InvalidEdgeSourcePort {
                    edge_id: self.id.clone(),
                    node_id: self.source_node_id.clone(),
                    source_port,
                },
                None => DefinitionError::MissingEdgeSourcePort {
                    edge_id: self.id.clone(),
                    node_id: self.source_node_id.clone(),
                },
            })?;
        let target_port = target
            .kind()
            .resolve_target_port(self.target_port.as_deref())
            .ok_or_else(|| match self.target_port {
                Some(target_port) => DefinitionError::InvalidEdgeTargetPort {
                    edge_id: self.id.clone(),
                    node_id: self.target_node_id.clone(),
                    target_port,
                },
                None => DefinitionError::MissingEdgeTargetPort {
                    edge_id: self.id.clone(),
                    node_id: self.target_node_id.clone(),
                },
            })?;
        let action = match self.action {
            Some(action) => action,
            None => {
                let mut actions = source.kind().source_port_actions(source_port).iter().copied()
                    .filter(|action| target.kind() != NodeKind::Join || *action == EdgeAction::Gate);
                match (actions.next(), actions.next()) {
                    (Some(action), None) => action,
                    (Some(_), Some(_)) => return Err(DefinitionError::AmbiguousEdgeAction(self.id)),
                    (None, _) => return Err(DefinitionError::InvalidEdgeAction(self.id)),
                }
            }
        };
        let dependency = self.dependency.map(|dependency| {
            let tasks = source.work_assignment().zip(target.work_assignment());
            let dependency_task_id = dependency.dependency_task_id
                .or_else(|| tasks.map(|(source, _)| source.task_id().to_owned()))
                .ok_or_else(|| DefinitionError::MissingDependencyTask(self.id.clone()))?;
            let task_id = dependency.task_id
                .or_else(|| tasks.map(|(_, target)| target.task_id().to_owned()))
                .ok_or_else(|| DefinitionError::MissingDependencyTask(self.id.clone()))?;
            Ok::<_, DefinitionError>(organization::DependencyMetadata::new(dependency_task_id, task_id))
        }).transpose()?;
        Ok(organization::EdgeDefinition::new(
            self.id,
            self.source_node_id,
            source_port,
            self.target_node_id,
            target_port,
            action,
        )
        .with_payload(self.payload)
        .with_dependency_opt(dependency))
    }
}

pub struct TeamGraphPatchDraft {
    pub(crate) run_id: GraphRunId,
    pub(crate) audit_run_id: OpaqueId,
    pub command_id: OpaqueId,
    pub(crate) idempotency_key: OpaqueId,
    pub(crate) base_graph_id: Option<String>,
    pub(crate) base_workflow_plan_id: Option<String>,
    pub(crate) operations: Vec<GraphPatchDraftOperation>,
    pub(crate) created_at: u64,
}

impl TeamGraphPatchDraft {
    pub fn new(
        run_id: GraphRunId,
        audit_run_id: OpaqueId,
        command_id: OpaqueId,
        idempotency_key: OpaqueId,
        base_graph_id: Option<String>,
        base_workflow_plan_id: Option<String>,
        operations: Vec<GraphPatchOperation>,
        created_at: u64,
    ) -> Self {
        Self {
            run_id,
            audit_run_id,
            command_id,
            idempotency_key,
            base_graph_id,
            base_workflow_plan_id,
            operations: operations.into_iter().map(Into::into).collect(),
            created_at,
        }
    }

    pub(crate) fn is_layout_only(&self) -> bool {
        !self.operations.is_empty()
            && self.operations.iter().all(|operation| matches!(
                operation,
                GraphPatchDraftOperation::Graph(GraphPatchOperation::SetNodePosition { .. })
            ))
    }

    pub(crate) fn command(&self, current: &GraphDefinition) -> Result<RunCommand, StoreFault> {
        let base_graph_id = self.base_graph_id.as_deref().unwrap_or(current.graph_id());
        let base_workflow_plan_id = self
            .base_workflow_plan_id
            .as_deref()
            .unwrap_or(current.workflow_plan_id());
        let command_patch = EventGraphPatch::try_new(
            base_graph_id,
            base_workflow_plan_id,
            self.operations
                .iter()
                .map(|operation| match operation {
                    GraphPatchDraftOperation::Graph(operation) => {
                        team_event_graph_patch_operation(operation)
                    }
                    GraphPatchDraftOperation::AddNode(node) => EventGraphPatchOperation::AddNode {
                        node_id: node.id.as_str().to_owned(),
                        kind: team_event_graph_node_kind(node.kind()),
                        role_id: Some(node.role_id.clone()),
                    },
                    GraphPatchDraftOperation::ReplaceNode(node) => EventGraphPatchOperation::ReplaceNode {
                        node_id: node.id.as_str().to_owned(),
                        kind: team_event_graph_node_kind(node.kind()),
                        role_id: Some(node.role_id.clone()),
                    },
                    GraphPatchDraftOperation::AddEdge(edge) => EventGraphPatchOperation::AddEdge {
                        edge_id: edge.id.as_str().to_owned(),
                        source_node_id: edge.source_node_id.as_str().to_owned(),
                        target_node_id: edge.target_node_id.as_str().to_owned(),
                        action: edge.action.map(team_event_graph_edge_action),
                    },
                    GraphPatchDraftOperation::ReplaceEdge(edge) => {
                        EventGraphPatchOperation::ReplaceEdge {
                            edge_id: edge.id.as_str().to_owned(),
                            source_node_id: edge.source_node_id.as_str().to_owned(),
                            target_node_id: edge.target_node_id.as_str().to_owned(),
                            action: edge.action.map(team_event_graph_edge_action),
                        }
                    }
                })
                .collect(),
        )
        .map_err(StoreFault::GraphPatchInput)?
        .with_content_fingerprint(crate::store::codec::graph_patch_draft_fingerprint(
            base_graph_id,
            base_workflow_plan_id,
            &self.operations,
        )?);
        Ok(RunCommand::new(
            self.audit_run_id.clone(),
            self.command_id.clone(),
            self.idempotency_key.clone(),
            CommandPayload::GraphPatch(command_patch),
            self.created_at,
        ))
    }

    pub(crate) fn resolve(
        self,
        current: &GraphDefinition,
        bindings: &[organization::RoleSessionReceipt],
    ) -> Result<GraphPatch, StoreFault> {
        let draft_operations = self.operations.into_iter().map(|operation| {
            Ok(match operation {
                GraphPatchDraftOperation::AddNode(node) => {
                    GraphPatchDraftOperation::Graph(GraphPatchOperation::AddNode(node.resolve(bindings)?))
                }
                GraphPatchDraftOperation::ReplaceNode(node) => {
                    GraphPatchDraftOperation::Graph(GraphPatchOperation::ReplaceNode(node.resolve(bindings)?))
                }
                operation => operation,
            })
        }).collect::<Result<Vec<_>, StoreFault>>()?;
        let mut nodes = current
            .nodes()
            .iter()
            .map(|node| (node.id().clone(), node.clone()))
            .collect::<BTreeMap<_, _>>();
        for operation in &draft_operations {
            match operation {
                GraphPatchDraftOperation::Graph(GraphPatchOperation::AddNode(node)
                    | GraphPatchOperation::ReplaceNode(node)) => {
                    nodes.insert(node.id().clone(), node.clone());
                }
                GraphPatchDraftOperation::Graph(GraphPatchOperation::RemoveNode(node_id)) => {
                    nodes.remove(node_id);
                }
                _ => {}
            }
        }
        let mut operations = Vec::with_capacity(draft_operations.len());
        for operation in draft_operations {
            let operation = match operation {
                GraphPatchDraftOperation::Graph(operation) => operation,
                GraphPatchDraftOperation::AddNode(_) | GraphPatchDraftOperation::ReplaceNode(_) => {
                    unreachable!("node assignments resolved before edge resolution")
                }
                GraphPatchDraftOperation::AddEdge(edge) => {
                    GraphPatchOperation::AddEdge(edge.resolve(&nodes).map_err(|error| {
                        StoreFault::GraphPatch(organization::GraphPatchError::Definition(error))
                    })?)
                }
                GraphPatchDraftOperation::ReplaceEdge(edge) => {
                    GraphPatchOperation::ReplaceEdge(edge.resolve(&nodes).map_err(|error| {
                        StoreFault::GraphPatch(organization::GraphPatchError::Definition(error))
                    })?)
                }
            };
            operations.push(operation);
        }
        GraphPatch::new(
            self.base_graph_id
                .unwrap_or_else(|| current.graph_id().to_owned()),
            self.base_workflow_plan_id
                .unwrap_or_else(|| current.workflow_plan_id().to_owned()),
            operations,
        )
        .map_err(StoreFault::GraphPatch)
    }
}

fn team_event_graph_patch_operation(operation: &GraphPatchOperation) -> EventGraphPatchOperation {
    match operation {
        GraphPatchOperation::AddNode(node) => EventGraphPatchOperation::AddNode {
            node_id: node.id().as_str().to_owned(),
            kind: team_event_graph_node_kind(node.kind()),
            role_id: team_event_graph_node_role_id(node),
        },
        GraphPatchOperation::ReplaceNode(node) => EventGraphPatchOperation::ReplaceNode {
            node_id: node.id().as_str().to_owned(),
            kind: team_event_graph_node_kind(node.kind()),
            role_id: team_event_graph_node_role_id(node),
        },
        GraphPatchOperation::RemoveNode(node_id) => EventGraphPatchOperation::RemoveNode {
            node_id: node_id.as_str().to_owned(),
        },
        GraphPatchOperation::AddEdge(edge) => EventGraphPatchOperation::AddEdge {
            edge_id: edge.id().as_str().to_owned(),
            source_node_id: edge.source_node_id().as_str().to_owned(),
            target_node_id: edge.target_node_id().as_str().to_owned(),
            action: Some(team_event_graph_edge_action(edge.action())),
        },
        GraphPatchOperation::ReplaceEdge(edge) => EventGraphPatchOperation::ReplaceEdge {
            edge_id: edge.id().as_str().to_owned(),
            source_node_id: edge.source_node_id().as_str().to_owned(),
            target_node_id: edge.target_node_id().as_str().to_owned(),
            action: Some(team_event_graph_edge_action(edge.action())),
        },
        GraphPatchOperation::RemoveEdge(edge_id) => EventGraphPatchOperation::RemoveEdge {
            edge_id: edge_id.as_str().to_owned(),
        },
        GraphPatchOperation::SetReworkLimit { source_node_id, source_port, max_reworks } => {
            EventGraphPatchOperation::SetReworkLimit {
                source_node_id: source_node_id.as_str().to_owned(),
                source_port: source_port.clone(),
                max_reworks: *max_reworks,
            }
        }
        GraphPatchOperation::SetNodePosition { node_id, position } => {
            EventGraphPatchOperation::SetNodePosition {
                node_id: node_id.as_str().to_owned(),
                x: position.x(),
                y: position.y(),
            }
        }
        GraphPatchOperation::SetMetadata { key, value } => EventGraphPatchOperation::SetMetadata {
            key: key.clone(),
            value: value.clone(),
        },
    }
}

fn team_event_graph_node_kind(kind: NodeKind) -> GraphNodeKind {
    match kind {
        NodeKind::Start => GraphNodeKind::Start,
        NodeKind::Work => GraphNodeKind::Work,
        NodeKind::Review => GraphNodeKind::Review,
        NodeKind::HumanDecision => GraphNodeKind::HumanDecision,
        NodeKind::ScriptReview => GraphNodeKind::ScriptReview,
        NodeKind::Join => GraphNodeKind::Join,
        NodeKind::End => GraphNodeKind::End,
    }
}

fn team_event_graph_edge_action(action: EdgeAction) -> GraphEdgeAction {
    match action {
        EdgeAction::Activate => GraphEdgeAction::Activate,
        EdgeAction::Rework => GraphEdgeAction::Rework,
        EdgeAction::Gate => GraphEdgeAction::Gate,
        EdgeAction::Finish => GraphEdgeAction::Finish,
    }
}

fn team_event_graph_node_role_id(node: &organization::NodeDefinition) -> Option<String> {
    node.work_assignment()
        .map(|assignment| assignment.role_id())
        .or_else(|| {
            node.review_assignment()
                .map(|assignment| assignment.role_id())
        })
        .map(str::to_owned)
}

pub enum TeamRuntimeCommand {
    RoleSessionCreate {
        team_id: TeamId,
        run_id: GraphRunId,
        role_id: organization::RoleId,
        idempotency_key: IdempotencyKey,
        endpoint: organization::RuntimeEndpointReference,
    },
    RunStart {
        team_id: TeamId,
        run_id: GraphRunId,
        epoch: Option<String>,
        version: String,
    },
    RunReworkContinue {
        request: crate::ReworkContinueRequest,
    },
    Design {
        operation: crate::application::design::DesignOperation,
    },
    PackageValidate {
        package_root: PathBuf,
    },
    PackageInspect {
        package_root: PathBuf,
        endpoint: organization::RuntimeEndpointReference,
        source_agent: Option<organization::ManagedAgentReference>,
    },
    DependencyPlan {
        package_root: PathBuf,
        endpoint: organization::RuntimeEndpointReference,
        source_agent: Option<organization::ManagedAgentReference>,
    },
    ProvisionAgents {
        package_root: PathBuf,
        team_id: Option<TeamId>,
        idempotency_key: IdempotencyKey,
        endpoint: organization::RuntimeEndpointReference,
        source_agent: Option<organization::ManagedAgentReference>,
        source: TeamRuntimeCreateSource,
        manual_team: Option<ManualTeamProvision>,
    },
    Delete {
        team_id: TeamId,
        idempotency_key: IdempotencyKey,
        observed_at: u64,
    },
    RunCreate {
        team_id: Option<TeamId>,
        package_root: PathBuf,
        endpoint: organization::RuntimeEndpointReference,
        source_agent: Option<organization::ManagedAgentReference>,
        run_id: Option<GraphRunId>,
        idempotency_key: IdempotencyKey,
        source: TeamRuntimeCreateSource,
    },
    RunList {
        team_id: TeamId,
        run_id: Option<GraphRunId>,
    },
    TriggerList {
        team_id: Option<TeamId>,
    },
    WebhookTriggerFire {
        webhook_path: String,
        idempotency_key: String,
        fired_at: u64,
    },
    RunSnapshot {
        team_id: Option<TeamId>,
        run_id: GraphRunId,
        event_cursor: Option<u64>,
        event_limit: Option<u64>,
        include_messages: bool,
        message_cursor: Option<crate::run::public_projection::TeamRunMessageCursor>,
    },
    NodeOutput {
        team_id: TeamId,
        run_id: GraphRunId,
        node_id: organization::NodeId,
        cursor: Option<crate::run::public_projection::TeamRunMessageCursor>,
    },
    NodeReviewHistory {
        team_id: TeamId,
        run_id: GraphRunId,
        node_id: organization::NodeId,
        query: crate::run::public_projection::TeamNodeReviewHistoryQuery,
    },
    GraphSave {
        command: Box<organization::RunCommand>,
        definition: GraphDefinition,
    },
    GraphPatch {
        patch: TeamGraphPatchDraft,
    },
    GraphContext {
        team_id: Option<TeamId>,
        run_id: GraphRunId,
        view: TeamGraphContextView,
        node_execution_id: Option<String>,
    },
    GraphExportYaml {
        run_id: GraphRunId,
    },
    GraphImportYaml {
        command: Box<organization::RunCommand>,
        definition: GraphDefinition,
    },
    TriggerFire {
        request: TriggerFireRequest,
        fired_at: u64,
    },
    NodePromptRetryDue {
        run_id: GraphRunId,
    },
    NodeEvent {
        run_id: GraphRunId,
        node_execution_id: OpaqueId,
        event: OpaqueId,
        summary: String,
        role_id: Option<OpaqueId>,
        requested_action: Option<String>,
        approval_submission: Option<crate::run::approval::ApprovalSubmission>,
        idempotency_key: IdempotencyKey,
        terminal_resolution: Option<TeamNodeTerminalResolution>,
        output_port: Option<String>,
    },
    RunDiagnostics {
        run_id: GraphRunId,
    },
    RunDecisionSubmit {
        run_id: GraphRunId,
        decision: TeamDecisionType,
        note: Option<String>,
        idempotency_key: OpaqueId,
        resolved_at: u64,
    },
    Resume {
        team_id: TeamId,
    },
    ApprovalResolve {
        command: HumanDecisionCommand,
    },
    RunCancel {
        run_id: GraphRunId,
        idempotency_key: IdempotencyKey,
        requested_at: u64,
    },
    RunDelete {
        run_id: GraphRunId,
        idempotency_key: IdempotencyKey,
        tombstoned_at: u64,
    },
}

impl TeamRuntimeCommand {
    pub(crate) fn operation(&self) -> crate::capability::TeamRuntimeOperation {
        use crate::{application::design::DesignOperation, capability::TeamRuntimeOperation as Operation};
        match self {
            Self::RoleSessionCreate { .. } => Operation::RoleSessionCreate,
            Self::RunStart { .. } => Operation::RunStart,
            Self::RunReworkContinue { .. } => Operation::RunReworkContinue,
            Self::Design { operation } => match operation {
                DesignOperation::Begin { .. } => Operation::DesignStart,
                DesignOperation::Exit { .. } => Operation::DesignExit,
                DesignOperation::Snapshot { .. } | DesignOperation::Context { .. } => Operation::DesignSnapshot,
                DesignOperation::Patch { .. } => Operation::DesignGraphPatch,
            },
            Self::PackageValidate { .. } => Operation::PackageValidate,
            Self::PackageInspect { .. } => Operation::PackageInspect,
            Self::DependencyPlan { .. } => Operation::DependencyPlan,
            Self::ProvisionAgents { .. } => Operation::ProvisionAgents,
            Self::Delete { .. } => Operation::Delete,
            Self::RunCreate { .. } => Operation::RunCreate,
            Self::RunList { .. } => Operation::RunList,
            Self::TriggerList { .. } => Operation::TriggerList,
            Self::WebhookTriggerFire { .. } => Operation::WebhookTriggerFire,
            Self::RunSnapshot { .. } => Operation::RunSnapshot,
            Self::NodeOutput { .. } => Operation::NodeOutput,
            Self::NodeReviewHistory { .. } => Operation::NodeReviewHistory,
            Self::GraphSave { .. } => Operation::GraphSave,
            Self::GraphPatch { .. } => Operation::GraphPatch,
            Self::GraphContext { .. } => Operation::GraphContext,
            Self::GraphExportYaml { .. } => Operation::GraphExportYaml,
            Self::GraphImportYaml { .. } => Operation::GraphImportYaml,
            Self::TriggerFire { .. } => Operation::TriggerFire,
            Self::NodePromptRetryDue { .. } => Operation::NodePromptRetryDue,
            Self::NodeEvent { .. } => Operation::NodeEvent,
            Self::RunDiagnostics { .. } => Operation::RunDiagnostics,
            Self::RunDecisionSubmit { .. } => Operation::RunDecisionSubmit,
            Self::Resume { .. } => Operation::Resume,
            Self::ApprovalResolve { .. } => Operation::ApprovalResolve,
            Self::RunCancel { .. } => Operation::RunCancel,
            Self::RunDelete { .. } => Operation::RunDelete,
        }
    }
}

pub enum TeamRuntimeCommandOutcome {
    RoleSessionCreate(Result<organization::RoleSessionReceipt, TeamRuntimeStatus>),
    Design {
        read: bool,
        result: Result<Value, StoreFault>,
    },
    PackageValidate(TeamSkillPackageValidation),
    PackageInspect(crate::package::TeamSkillPackageInspection),
    DependencyPlan(TeamSkillDependencyPlanResult),
    ProvisionAgents(TeamMaterializationCommandOutcome),
    Delete(Result<TeamDeleteOutcome, StoreFault>),
    RunCreate {
        result: Result<CreateGraphRunOutcome, TeamRuntimeStatus>,
        projection: Option<crate::run::public_projection::TeamRunCreationProjection>,
        creation_failure: Option<organization::TeamCreationFailure>,
    },
    RunList(Result<Vec<TeamRunListEntry>, StoreFault>),
    TriggerList(Vec<ArmedTrigger>),
    WebhookTriggerFire(Result<TeamTriggerFireOutcome, TeamRuntimeStatus>),
    RunSnapshot {
        snapshot: TeamRunPublicSnapshotQueryOutcome,
        role_sessions: Option<Vec<organization::RoleSessionReceipt>>,
        creation_failure: Option<organization::TeamCreationFailure>,
    },
    RunSnapshotInvalidInput {
        creation_failure: Option<organization::TeamCreationFailure>,
    },
    NodeOutput(Result<Option<crate::run::public_projection::TeamNodeOutput>, StoreFault>),
    NodeReviewHistory(Result<Option<crate::run::public_projection::TeamNodeReviewHistoryResult>, StoreFault>),
    GraphSave(Result<TeamRunCommandOutcome, StoreFault>),
    GraphPatch(Result<TeamRunCommandOutcome, StoreFault>),
    GraphContext(TeamGraphContextResult),
    GraphExportYaml(Result<String, TeamRuntimeStatus>),
    GraphImportYaml(Result<TeamRunCommandOutcome, StoreFault>),
    TriggerFire(Result<TeamRunTriggerOutcome, StoreFault>),
    RunStart(Result<(), StoreFault>),
    RunReworkContinue(Result<(), StoreFault>),
    NodePromptRetryDue(NodePromptRetryDueQueryOutcome),
    NodeEvent(Result<TeamNodeEventCommandOutcome, TeamRuntimeStatus>),
    RunDiagnostics(TeamRunDiagnosticsQueryOutcome),
    RunDecisionSubmit(Result<TeamDecisionReceipt, TeamRuntimeStatus>),
    Resume {
        team_id: TeamId,
        outcomes: Vec<ResumeOutcome>,
        runs: Result<Vec<TeamRunListEntry>, StoreFault>,
    },
    ApprovalResolve(Result<HumanDecisionOutcome, StoreFault>),
    RunCancel(Result<BeginCancellationOutcome, StoreFault>),
    RunDelete(Result<GraphRunPurgeOutcome, StoreFault>),
}

#[derive(Clone, Copy)]
enum RunCommandIdentityKind {
    GraphImportYaml,
    GraphSave,
    GraphPatch,
}

impl RunCommandIdentityKind {
    const fn label(self) -> &'static str {
        match self {
            Self::GraphImportYaml => "graph-import-yaml",
            Self::GraphSave => "graph-save",
            Self::GraphPatch => "graph-patch",
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum TeamRuntimeDecodeError {
    InvalidInput,
    InvalidField { field_path: String, message: &'static str },
    Unavailable,
    GraphDefinition(organization::run::graph::DefinitionError),
}

impl TeamRuntimeDecodeError {
    fn field(field: impl Into<String>, message: &'static str) -> Self {
        Self::InvalidField { field_path: field.into(), message }
    }

    fn at(self, parent: &str) -> Self {
        match self {
            Self::InvalidField { field_path, message } => Self::field(
                if field_path.is_empty() { parent.to_owned() } else { format!("{parent}.{field_path}") },
                message,
            ),
            error => error,
        }
    }
}
pub fn decode_team_runtime_command(
    operation_id: &str,
    target: &Value,
    input: &Value,
    endpoint: organization::RuntimeEndpointReference,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    use crate::capability::TeamRuntimeOperation as Operation;
    let input = input
        .as_object()
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    let operation = Operation::parse(operation_id).ok_or(TeamRuntimeDecodeError::Unavailable)?;
    match operation {
        Operation::PackageValidate | Operation::PackageInspect | Operation::DependencyPlan => {
            let target = target
                .as_object()
                .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
            if target.len() != 2
                || target.get("kind") != Some(&json!("team"))
                || input.len() != 1 + usize::from(operation != Operation::PackageValidate && input.contains_key("sourceAgentId"))
                || target.get("packagePath") != input.get("packagePath")
            {
                return Err(TeamRuntimeDecodeError::InvalidInput);
            }
            let package_path = input
                .get("packagePath")
                .and_then(Value::as_str)
                .filter(|value| !value.trim().is_empty())
                .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
            let package_root = PathBuf::from(package_path);
            if operation == Operation::PackageValidate {
                Ok(TeamRuntimeCommand::PackageValidate { package_root })
            } else {
                let source_agent = decode_source_agent(input.get("sourceAgentId"), &endpoint, TeamRuntimeCreateSource::TeamSkill)?;
                if operation == Operation::PackageInspect {
                    Ok(TeamRuntimeCommand::PackageInspect { package_root, endpoint, source_agent })
                } else {
                    Ok(TeamRuntimeCommand::DependencyPlan { package_root, endpoint, source_agent })
                }
            }
        }
        Operation::ProvisionAgents => decode_team_provision(input, target, endpoint),
        Operation::Delete => decode_team_delete(input, target),
        Operation::RunDelete => decode_team_run_delete(input, target),
        Operation::RoleSessionCreate => decode_role_session_create(input, target, endpoint),
        Operation::RunList => {
            let team_id = decode_team_id_target(target, input)?;
            if input.keys().any(|key| !matches!(key.as_str(), "teamId" | "runId")) {
                return Err(TeamRuntimeDecodeError::InvalidInput);
            }
            let run_id = input.get("runId").map(|value| value.as_str()
                .filter(|value| valid_identifier(value)).map(GraphRunId::new)
                .ok_or(TeamRuntimeDecodeError::InvalidInput)).transpose()?;
            Ok(TeamRuntimeCommand::RunList { team_id, run_id })
        }
        Operation::Resume => decode_team_resume(input, target),
        Operation::TriggerList => {
            if !input.is_empty() {
                return Err(TeamRuntimeDecodeError::InvalidInput);
            }
            let team_id = match target {
                Value::Null => None,
                Value::Object(target)
                    if target.len() == 1 && target.get("kind") == Some(&json!("team")) =>
                {
                    None
                }
                Value::Object(target)
                    if target.len() == 2 && target.get("kind") == Some(&json!("team")) =>
                {
                    target
                        .get("teamId")
                        .and_then(Value::as_str)
                        .filter(|value| !value.trim().is_empty())
                        .map(|value| organization::TeamId::try_new(value.to_owned()))
                        .transpose()
                        .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?
                }
                _ => return Err(TeamRuntimeDecodeError::InvalidInput),
            };
            Ok(TeamRuntimeCommand::TriggerList { team_id })
        }
        Operation::DesignStart
        | Operation::DesignExit
        | Operation::DesignSnapshot
        | Operation::DesignGraphPatch => super::design::decode(operation.id(), input, target),
        Operation::RunStart => decode_team_run_start(input, target),
        Operation::RunReworkContinue => decode_team_run_rework_continue(input, target),
        Operation::RunCreate => decode_team_run_create(input, target, endpoint),
        Operation::WebhookTriggerFire => decode_team_webhook_trigger(input, target),
        Operation::GraphSave => decode_team_graph_save(input, target),
        Operation::GraphPatch => decode_team_graph_patch(input, target),
        Operation::GraphContext => decode_team_graph_context(input, target),
        Operation::NodePromptRetryDue => decode_team_node_prompt_retry_due(input, target),
        Operation::NodeEvent => decode_team_node_event(input, target),
        Operation::RunDecisionSubmit => decode_team_run_decision(input, target),
        Operation::RunSnapshot => decode_team_snapshot(input, target),
        Operation::NodeOutput => decode_team_node_output(input, target),
        Operation::NodeReviewHistory => decode_team_node_review_history(input, target),
        Operation::GraphExportYaml => decode_team_graph_export(input, target),
        Operation::GraphImportYaml => decode_team_graph_import(input, target),
        Operation::RunDiagnostics => decode_team_run_diagnostics(input, target),
        Operation::TriggerFire => decode_team_trigger(input, target),
        Operation::ApprovalResolve => decode_team_approval(input, target),
        Operation::RunCancel => decode_team_run_cancel(input, target),
    }
}

fn decode_role_session_create(
    input: &serde_json::Map<String, Value>,
    target: &Value,
    endpoint: organization::RuntimeEndpointReference,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    use TeamRuntimeDecodeError::InvalidInput;
    let fields = ["teamId", "runId", "roleId", "idempotencyKey"];
    if input.len() != fields.len() || input.keys().any(|key| !fields.contains(&key.as_str())) {
        return Err(InvalidInput);
    }
    let field = |key| input.get(key).and_then(Value::as_str)
        .filter(|value| valid_identifier(value)).ok_or(InvalidInput);
    let team_id = TeamId::try_new(field("teamId")?).map_err(|_| InvalidInput)?;
    let run_id = GraphRunId::new(field("runId")?);
    let role_id = organization::RoleId::try_new(field("roleId")?).map_err(|_| InvalidInput)?;
    if target != &json!({"kind":"team-run","runId":run_id.as_str()}) {
        return Err(InvalidInput);
    }
    Ok(TeamRuntimeCommand::RoleSessionCreate {
        team_id, run_id, role_id, endpoint,
        idempotency_key: decode_idempotency_key(input, "idempotencyKey")?,
    })
}

fn decode_team_run_start(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    use TeamRuntimeDecodeError::InvalidInput;
    let fields = ["teamId", "runId", "designEpoch", "expectedGraphVersion", "idempotencyKey"];
    if input.len() != fields.len() || input.keys().any(|key| !fields.contains(&key.as_str())) {
        return Err(InvalidInput);
    }
    let field = |key| input.get(key).and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty()).ok_or(InvalidInput);
    let team_id = TeamId::try_new(field("teamId")?).map_err(|_| InvalidInput)?;
    if target != &json!({"kind":"team","teamId":team_id.as_str()}) {
        return Err(InvalidInput);
    }
    let run_id = GraphRunId::new(field("runId")?);
    OpaqueId::try_new(field("idempotencyKey")?).map_err(|_| InvalidInput)?;
    let epoch = match input.get("designEpoch") {
        Some(Value::Null) => None,
        Some(Value::String(value)) => Some(OpaqueId::try_new(value.clone())
            .map_err(|_| InvalidInput)?.as_str().to_owned()),
        _ => return Err(InvalidInput),
    };
    let version = field("expectedGraphVersion")?;
    if version.len() != 64 || !version.bytes().all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte)) {
        return Err(InvalidInput);
    }
    Ok(TeamRuntimeCommand::RunStart { team_id, run_id, epoch, version: version.to_owned() })
}

fn decode_team_run_rework_continue(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    use TeamRuntimeDecodeError::InvalidInput;
    let fields = [
        "teamId", "runId", "nodeId", "sourcePort", "batchId", "sourceNodeExecutionId",
        "maxReworks", "expectedGraphVersion", "commandId", "idempotencyKey",
    ];
    if input.len() != fields.len() || input.keys().any(|key| !fields.contains(&key.as_str())) {
        return Err(InvalidInput);
    }
    let run_id = GraphRunId::new(decode_opaque(input, "runId")?.as_str());
    if target != &json!({"kind":"team-run","runId":run_id.as_str()}) {
        return Err(InvalidInput);
    }
    let team_id = TeamId::try_new(
        input.get("teamId").and_then(Value::as_str).filter(|value| valid_identifier(value))
            .ok_or(InvalidInput)?,
    ).map_err(|_| InvalidInput)?;
    let batch_id = input.get("batchId").and_then(Value::as_u64)
        .filter(|value| *value <= 9_007_199_254_740_991)
        .and_then(std::num::NonZeroU64::new).ok_or(InvalidInput)?;
    let max_reworks = input.get("maxReworks").and_then(Value::as_u64)
        .and_then(|value| u32::try_from(value).ok()).ok_or(InvalidInput)?;
    let version = input.get("expectedGraphVersion").and_then(Value::as_str).ok_or(InvalidInput)?;
    if version.len() != 64 || !version.bytes().all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte)) {
        return Err(InvalidInput);
    }
    Ok(TeamRuntimeCommand::RunReworkContinue {
        request: crate::ReworkContinueRequest {
            team_id,
            run_id,
            source_node_id: organization::NodeId::new(
                graph_string_field(input, "nodeId").ok_or(InvalidInput)?,
            ),
            source_port: graph_string_field(input, "sourcePort").ok_or(InvalidInput)?.to_owned(),
            batch_id,
            source_node_execution_id: organization::NodeExecutionId::from_durable(
                graph_string_field(input, "sourceNodeExecutionId").ok_or(InvalidInput)?.to_owned(),
            ),
            max_reworks,
            expected_graph_version: version.to_owned(),
            command_id: decode_opaque(input, "commandId")?,
            idempotency_key: decode_opaque(input, "idempotencyKey")?,
        },
    })
}

fn decode_team_run_cancel(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (_, run_id) = decode_team_target(target, input, false)?;
    if !input.keys().all(|key| {
        matches!(
            key.as_str(),
            "runId" | "teamId" | "reason" | "idempotencyKey"
        )
    }) || input
        .get("reason")
        .is_some_and(|value| value.as_str().is_none())
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let idempotency_key = input
        .get("idempotencyKey")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    let idempotency_key = organization::IdempotencyKey::try_new(idempotency_key.to_owned())
        .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    Ok(TeamRuntimeCommand::RunCancel {
        run_id,
        idempotency_key,
        requested_at: now_millis(),
    })
}

fn decode_team_delete(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let target = target
        .as_object()
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    if target.len() != 2
        || target.get("kind") != Some(&json!("team"))
        || input.len() != 2
        || target.get("teamId") != input.get("teamId")
        || input.get("kind") != Some(&json!("team"))
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let team_id = organization::TeamId::try_new(
        input
            .get("teamId")
            .and_then(Value::as_str)
            .filter(|value| valid_identifier(value))
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?
            .to_owned(),
    )
    .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    let idempotency_key =
        organization::IdempotencyKey::try_new(format!("team-delete:{}", team_id.as_str()))
            .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    Ok(TeamRuntimeCommand::Delete {
        team_id,
        idempotency_key,
        observed_at: now_millis(),
    })
}

fn decode_team_run_delete(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (_, run_id) = decode_team_target(target, input, false)?;
    if input.len() != 1 {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let idempotency_key =
        organization::IdempotencyKey::try_new(format!("run-delete:{}", run_id.as_str()))
            .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    Ok(TeamRuntimeCommand::RunDelete {
        run_id,
        idempotency_key,
        tombstoned_at: now_millis(),
    })
}

fn decode_team_run_create(
    input: &serde_json::Map<String, Value>,
    target: &Value,
    endpoint: organization::RuntimeEndpointReference,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let target = target
        .as_object()
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    if target.get("kind") != Some(&json!("team"))
        || !(target.len() == 2 || target.len() == 3)
        || target.get("packagePath") != input.get("packagePath")
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    if !input.keys().all(|key| {
        matches!(
            key.as_str(),
            "packagePath" | "teamId" | "runId" | "idempotencyKey" | "sourceType" | "sourceAgentId"
        )
    }) {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let package_path = input
        .get("packagePath")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    let team_id = decode_optional_team_id(input.get("teamId"), target.get("teamId"))?;
    let run_id = input
        .get("runId")
        .map(|value| {
            value
                .as_str()
                .filter(|value| valid_identifier(value))
                .map(|value| organization::GraphRunId::new(value.to_owned()))
                .ok_or(TeamRuntimeDecodeError::InvalidInput)
        })
        .transpose()?;
    let idempotency_key = decode_idempotency_key(input, "idempotencyKey")?;
    let source = decode_team_runtime_source(input.get("sourceType"))?;
    let source_agent = decode_source_agent(input.get("sourceAgentId"), &endpoint, source)?;
    Ok(TeamRuntimeCommand::RunCreate {
        team_id,
        package_root: PathBuf::from(package_path),
        endpoint,
        source_agent,
        run_id,
        idempotency_key,
        source,
    })
}

fn decode_optional_team_id(
    input_team: Option<&Value>,
    target_team: Option<&Value>,
) -> Result<Option<organization::TeamId>, TeamRuntimeDecodeError> {
    match (target_team, input_team) {
        (None, None) => Ok(None),
        (Some(target_team), Some(input_team)) if target_team == input_team => {
            let team_id = input_team
                .as_str()
                .filter(|value| valid_identifier(value))
                .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
            organization::TeamId::try_new(team_id.to_owned())
                .map(Some)
                .map_err(|_| TeamRuntimeDecodeError::InvalidInput)
        }
        _ => Err(TeamRuntimeDecodeError::InvalidInput),
    }
}

fn decode_idempotency_key(
    input: &serde_json::Map<String, Value>,
    field: &str,
) -> Result<organization::IdempotencyKey, TeamRuntimeDecodeError> {
    let value = input
        .get(field)
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    organization::IdempotencyKey::try_new(value.to_owned())
        .map_err(|_| TeamRuntimeDecodeError::InvalidInput)
}

fn decode_team_runtime_source(
    value: Option<&Value>,
) -> Result<TeamRuntimeCreateSource, TeamRuntimeDecodeError> {
    match value.and_then(Value::as_str) {
        None | Some("teamskill") => Ok(TeamRuntimeCreateSource::TeamSkill),
        Some("manual") => Ok(TeamRuntimeCreateSource::Manual),
        Some(_) => Err(TeamRuntimeDecodeError::InvalidInput),
    }
}

fn decode_source_agent(
    value: Option<&Value>,
    endpoint: &organization::RuntimeEndpointReference,
    source: TeamRuntimeCreateSource,
) -> Result<Option<organization::ManagedAgentReference>, TeamRuntimeDecodeError> {
    if matches!(source, TeamRuntimeCreateSource::Manual) {
        return if value.is_none() { Ok(None) } else { Err(TeamRuntimeDecodeError::InvalidInput) };
    }
    match value {
        Some(Value::String(id)) if !id.trim().is_empty() => organization::ManagedAgentReference::try_new(id.clone())
            .map(Some).map_err(|_| TeamRuntimeDecodeError::InvalidInput),
        None if endpoint.as_str() == "endpoint:openclaw" => Ok(None),
        _ => Err(TeamRuntimeDecodeError::InvalidInput),
    }
}

fn decode_team_provision(
    input: &serde_json::Map<String, Value>,
    target: &Value,
    endpoint: organization::RuntimeEndpointReference,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let target = target
        .as_object()
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    if target.get("kind") != Some(&json!("team"))
        || !(target.len() == 2 || target.len() == 3)
        || target.get("packagePath") != input.get("packagePath")
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let team_id = decode_optional_team_id(input.get("teamId"), target.get("teamId"))?;
    let package_path = input
        .get("packagePath")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    let idempotency_key = decode_idempotency_key(input, "idempotencyKey")?;
    let source = decode_team_runtime_source(input.get("sourceType"))?;
    let source_agent = decode_source_agent(input.get("sourceAgentId"), &endpoint, source)?;
    let manual_team = match source {
        TeamRuntimeCreateSource::TeamSkill => {
            if input.contains_key("manualTeam") {
                return Err(TeamRuntimeDecodeError::InvalidInput);
            }
            None
        }
        TeamRuntimeCreateSource::Manual => Some(decode_manual_team_provision(
            input
                .get("manualTeam")
                .ok_or(TeamRuntimeDecodeError::InvalidInput)?,
        )?),
    };
    if team_id.is_none() {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    if !input.keys().all(|key| {
        matches!(
            key.as_str(),
            "packagePath" | "teamId" | "idempotencyKey" | "sourceType" | "manualTeam" | "sourceAgentId"
        )
    }) {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    Ok(TeamRuntimeCommand::ProvisionAgents {
        package_root: PathBuf::from(package_path),
        team_id,
        idempotency_key,
        endpoint,
        source_agent,
        source,
        manual_team,
    })
}

fn decode_manual_team_provision(
    value: &Value,
) -> Result<ManualTeamProvision, TeamRuntimeDecodeError> {
    let record = value
        .as_object()
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    if !record
        .keys()
        .all(|key| matches!(key.as_str(), "name" | "description" | "version" | "members"))
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let team_name = manual_required_string(record, "name")?;
    let members = record
        .get("members")
        .and_then(Value::as_array)
        .filter(|members| !members.is_empty())
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    let mut leader_count = 0usize;
    let mut role_ids = BTreeSet::new();
    let mut agent_ids = BTreeSet::new();
    let mut roles = Vec::with_capacity(members.len());
    for member in members {
        roles.push(decode_manual_team_member_provision(
            member,
            &mut leader_count,
            &mut role_ids,
            &mut agent_ids,
        )?);
    }
    if leader_count != 1 {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    Ok(ManualTeamProvision {
        team_name: team_name.to_owned(),
        roles,
    })
}

fn decode_manual_team_member_provision(
    value: &Value,
    leader_count: &mut usize,
    role_ids: &mut BTreeSet<String>,
    agent_ids: &mut BTreeSet<(String, String)>,
) -> Result<organization::ManualTeamRoleBinding, TeamRuntimeDecodeError> {
    let member = value
        .as_object()
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    if !member.keys().all(|key| {
        matches!(
            key.as_str(),
            "agentId"
                | "agentName"
                | "endpoint"
                | "roleId"
                | "skills"
                | "tools"
                | "model"
                | "isLeader"
        )
    }) {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let agent_id = manual_required_string(member, "agentId")?;
    let endpoint = member
        .get("endpoint")
        .and_then(Value::as_object)
        .filter(|endpoint| {
            endpoint.len() == 3
                && endpoint.get("kind").and_then(Value::as_str) == Some("native-runtime")
        })
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    let endpoint = platform::endpoint::runtime_address::RuntimeEndpoint::try_new(
        manual_required_string(endpoint, "runtimeAdapterId")?,
        manual_required_string(endpoint, "runtimeInstanceId")?,
    )
    .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    let endpoint = organization::RuntimeEndpointReference::try_new(
        runtime_directory::endpoint_reference(&endpoint),
    )
    .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    let declared_role = manual_required_string(member, "roleId")?;
    let leader = matches!(member.get("isLeader").and_then(Value::as_bool), Some(true));
    let role_id = if leader {
        *leader_count += 1;
        organization::LEADER_ROLE_ID
    } else {
        if declared_role == organization::LEADER_ROLE_ID {
            return Err(TeamRuntimeDecodeError::InvalidInput);
        }
        declared_role
    };
    if !agent_ids.insert((endpoint.as_str().to_owned(), agent_id.to_owned()))
        || !role_ids.insert(role_id.to_owned())
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let member_name = member
        .get("agentName")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .unwrap_or(agent_id);
    let role = organization::RoleId::try_new(role_id.to_owned())
        .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    let agent = organization::ManagedAgentReference::try_new(agent_id.to_owned())
        .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    let tools = member
        .get("tools")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .map(str::trim)
        .filter(|tool| !tool.is_empty())
        .map(str::to_owned)
        .collect();
    organization::ManualTeamRoleBinding::try_new(role, member_name.to_owned(), agent, endpoint, leader)
        .map(|binding| binding.with_tools(tools))
        .map_err(|_| TeamRuntimeDecodeError::InvalidInput)
}

fn manual_required_string<'a>(
    record: &'a serde_json::Map<String, Value>,
    field: &str,
) -> Result<&'a str, TeamRuntimeDecodeError> {
    record
        .get(field)
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .ok_or(TeamRuntimeDecodeError::InvalidInput)
}

fn decode_team_snapshot(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (team_id, run_id) = decode_team_target(target, input, false)?;
    if !input.keys().all(|key| {
        matches!(
            key.as_str(),
            "runId" | "teamId" | "eventCursor" | "eventLimit" | "includeMessages" | "messageCursor"
        )
    }) {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let event_cursor = optional_u64(input, "eventCursor")?;
    let event_limit = optional_u64(input, "eventLimit")?;
    if let Some(event_limit) = event_limit {
        usize::try_from(event_limit).map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    }
    let include_messages = match input.get("includeMessages") {
        None => true,
        Some(Value::Bool(value)) => *value,
        _ => return Err(TeamRuntimeDecodeError::InvalidInput),
    };
    let message_cursor = decode_team_message_cursor(input.get("messageCursor"))?;
    if !include_messages && message_cursor.is_some() {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    Ok(TeamRuntimeCommand::RunSnapshot {
        team_id,
        run_id,
        event_cursor,
        event_limit,
        include_messages,
        message_cursor,
    })
}

fn decode_team_message_cursor(value: Option<&Value>) -> Result<Option<crate::run::public_projection::TeamRunMessageCursor>, TeamRuntimeDecodeError> {
    value.map(|value| {
        let cursor: crate::run::public_projection::TeamRunMessageCursor = serde_json::from_value(value.clone())
            .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
        cursor.is_valid().then_some(cursor).ok_or(TeamRuntimeDecodeError::InvalidInput)
    }).transpose()
}

fn decode_team_node_output(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    if input.keys().any(|key| !matches!(key.as_str(), "teamId" | "runId" | "nodeId" | "cursor")) {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let (team_id, run_id, node_id) = decode_team_node_target(input, target)?;
    let cursor = decode_team_message_cursor(input.get("cursor"))?;
    Ok(TeamRuntimeCommand::NodeOutput { team_id, run_id, node_id, cursor })
}

fn decode_team_node_target(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<(TeamId, GraphRunId, organization::NodeId), TeamRuntimeDecodeError> {
    use TeamRuntimeDecodeError::InvalidInput;
    let field = |key| input.get(key).and_then(Value::as_str)
        .filter(|value| valid_identifier(value)).ok_or(InvalidInput);
    let team_id = TeamId::try_new(field("teamId")?).map_err(|_| InvalidInput)?;
    let run_id = GraphRunId::new(field("runId")?);
    let node_id = organization::NodeId::new(field("nodeId")?);
    if target != &json!({"kind":"team-run","teamId":team_id.as_str(),"runId":run_id.as_str()}) {
        return Err(InvalidInput);
    }
    Ok((team_id, run_id, node_id))
}

fn decode_team_node_review_history(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    use TeamRuntimeDecodeError::InvalidInput;
    let fields = ["teamId", "runId", "nodeId", "query"];
    if input.len() != fields.len() || input.keys().any(|key| !fields.contains(&key.as_str())) {
        return Err(InvalidInput);
    }
    let (team_id, run_id, node_id) = decode_team_node_target(input, target)?;
    let query = input.get("query").ok_or(InvalidInput)?;
    if query.get("cursor").is_some_and(Value::is_null) {
        return Err(InvalidInput);
    }
    let query: crate::run::public_projection::TeamNodeReviewHistoryQuery =
        serde_json::from_value(query.clone()).map_err(|_| InvalidInput)?;
    if !query.is_valid() {
        return Err(InvalidInput);
    }
    Ok(TeamRuntimeCommand::NodeReviewHistory { team_id, run_id, node_id, query })
}

fn decode_team_graph_export(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (_, run_id) = decode_team_target(target, input, false)?;
    if input.len() != 1 {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    Ok(TeamRuntimeCommand::GraphExportYaml { run_id })
}

fn decode_team_graph_import(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (_, run_id) = decode_team_target(target, input, false)?;
    if input.len() != 3 {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let yaml = input
        .get("yaml")
        .and_then(Value::as_str)
        .filter(|value| !value.is_empty())
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    let definition = organization::import_for_run(yaml, &run_id)
        .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    let idempotency_key = decode_opaque(input, "idempotencyKey")?;
    let command_id = bounded_run_command_id(
        RunCommandIdentityKind::GraphImportYaml,
        idempotency_key.as_str(),
    )?;
    let run_id = decode_opaque_value(run_id.as_str())?;
    Ok(TeamRuntimeCommand::GraphImportYaml {
        command: Box::new(organization::RunCommand::new(
            run_id,
            command_id,
            idempotency_key,
            organization::CommandPayload::GraphReplace(definition.clone()),
            now_millis(),
        )),
        definition,
    })
}

fn decode_team_run_diagnostics(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (_, run_id) = decode_team_target(target, input, false)?;
    if input.len() != 1 {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    Ok(TeamRuntimeCommand::RunDiagnostics { run_id })
}

fn decode_team_node_prompt_retry_due(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (_, run_id) = decode_team_target(target, input, false)?;
    if input.len() != 1 {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    Ok(TeamRuntimeCommand::NodePromptRetryDue { run_id })
}

fn decode_team_trigger(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (_, run_id) = decode_team_target(target, input, false)?;
    let source = match input.get("triggerSource").and_then(Value::as_str) {
        Some("cron") => organization::TriggerSource::Cron,
        Some("webhook") => organization::TriggerSource::Webhook,
        _ => return Err(TeamRuntimeDecodeError::InvalidInput),
    };
    if let Some(value) = input.get("payloadSummary")
        && !value.is_string()
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    if !input.keys().all(|key| {
        matches!(
            key.as_str(),
            "runId"
                | "teamId"
                | "startNodeId"
                | "triggerSource"
                | "payloadSummary"
                | "idempotencyKey"
        )
    }) {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let request = organization::TriggerFireRequest::try_new(
        run_id.as_str(),
        input
            .get("startNodeId")
            .and_then(Value::as_str)
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?,
        source,
        input
            .get("idempotencyKey")
            .and_then(Value::as_str)
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?,
    )
    .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    Ok(TeamRuntimeCommand::TriggerFire {
        request,
        fired_at: now_millis(),
    })
}

fn decode_team_approval(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let target = target
        .as_object()
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    if target.len() != 3
        || target.get("kind") != Some(&json!("team-approval"))
        || target.get("runId") != input.get("runId")
        || target.get("approvalId") != input.get("approvalId")
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let decision = match input.get("decision").and_then(Value::as_str) {
        Some("approve") => organization::ApprovalDecision::Approve,
        Some("deny") => organization::ApprovalDecision::Deny,
        Some("abort") => organization::ApprovalDecision::Abort,
        _ => return Err(TeamRuntimeDecodeError::InvalidInput),
    };
    let allowed = ["runId", "approvalId", "decision", "note", "idempotencyKey"];
    if !input.keys().all(|key| allowed.contains(&key.as_str()))
        || !input.contains_key("runId")
        || !input.contains_key("approvalId")
        || !input.contains_key("idempotencyKey")
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let run_id = organization::GraphRunId::new(
        input
            .get("runId")
            .and_then(Value::as_str)
            .filter(|value| valid_identifier(value))
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?
            .to_owned(),
    );
    let approval_id = organization::run::event::OpaqueId::try_new(
        input
            .get("approvalId")
            .and_then(Value::as_str)
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?
            .to_owned(),
    )
    .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    let idempotency_key = organization::run::event::OpaqueId::try_new(
        input
            .get("idempotencyKey")
            .and_then(Value::as_str)
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?
            .to_owned(),
    )
    .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    let note = input.get("note").map(|note| {
        note.as_str()
            .filter(|note| !note.trim().is_empty())
            .map(str::to_owned)
            .ok_or(TeamRuntimeDecodeError::InvalidInput)
    });
    let note = match note {
        None => None,
        Some(note) => Some(note?),
    };
    let command = organization::run::approval::HumanDecisionCommand::new(
        run_id,
        approval_id,
        decision,
        note,
        idempotency_key,
        now_millis(),
    )
    .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    Ok(TeamRuntimeCommand::ApprovalResolve { command })
}

fn decode_team_id_target(
    target: &Value,
    input: &serde_json::Map<String, Value>,
) -> Result<organization::TeamId, TeamRuntimeDecodeError> {
    let target = target
        .as_object()
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    if target.get("kind") != Some(&json!("team"))
        || target.len() != 2
        || target.get("teamId") != input.get("teamId")
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    organization::TeamId::try_new(
        input
            .get("teamId")
            .and_then(Value::as_str)
            .filter(|value| valid_identifier(value))
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?
            .to_owned(),
    )
    .map_err(|_| TeamRuntimeDecodeError::InvalidInput)
}

fn decode_team_resume(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let team_id = decode_team_id_target(target, input)?;
    if input.len() != 2 {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let idempotency_key = input
        .get("idempotencyKey")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    organization::IdempotencyKey::try_new(idempotency_key.to_owned())
        .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    Ok(TeamRuntimeCommand::Resume { team_id })
}

fn decode_team_webhook_trigger(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    if !(target.is_null()
        || target
            .as_object()
            .is_some_and(|target| target.len() == 1 && target.get("kind") == Some(&json!("team"))))
        || !input
            .keys()
            .all(|key| matches!(key.as_str(), "webhookPath" | "idempotencyKey"))
        || input.len() != 2
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let webhook_path = input
        .get("webhookPath")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?
        .to_owned();
    let idempotency_key = input
        .get("idempotencyKey")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?
        .to_owned();
    organization::run::trigger::TriggerFireRequest::try_new(
        "webhook",
        "webhook",
        organization::TriggerSource::Webhook,
        &idempotency_key,
    )
    .map_err(|_| TeamRuntimeDecodeError::InvalidInput)?;
    Ok(TeamRuntimeCommand::WebhookTriggerFire {
        webhook_path,
        idempotency_key,
        fired_at: now_millis(),
    })
}

fn decode_team_graph_context(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (team_id, run_id) = decode_team_target(target, input, true)?;
    if !input.keys().all(|key| {
        matches!(
            key.as_str(),
            "runId" | "teamId" | "view" | "nodeExecutionId"
        )
    }) || input.len() < 2
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let view = match input.get("view").and_then(Value::as_str) {
        Some("current_node") | Some("currentNode") => {
            organization::TeamGraphContextView::CurrentNode
        }
        Some("graph_summary") | Some("graphSummary") => {
            organization::TeamGraphContextView::GraphSummary
        }
        _ => return Err(TeamRuntimeDecodeError::InvalidInput),
    };
    let node_execution_id = input
        .get("nodeExecutionId")
        .map(|value| {
            value
                .as_str()
                .filter(|value| !value.trim().is_empty())
                .map(str::to_owned)
                .ok_or(TeamRuntimeDecodeError::InvalidInput)
        })
        .transpose()?;
    match view {
        organization::TeamGraphContextView::CurrentNode if node_execution_id.is_none() => {
            return Err(TeamRuntimeDecodeError::InvalidInput);
        }
        organization::TeamGraphContextView::GraphSummary if node_execution_id.is_some() => {
            return Err(TeamRuntimeDecodeError::InvalidInput);
        }
        _ => {}
    }
    Ok(TeamRuntimeCommand::GraphContext {
        team_id,
        run_id,
        view,
        node_execution_id,
    })
}

fn decode_team_graph_save(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (_, run_id) = decode_team_target(target, input, false)?;
    if !input.keys().all(|key| {
        matches!(
            key.as_str(),
            "runId" | "graph" | "idempotencyKey" | "summary" | "metadata"
        )
    }) || input.len() < 3
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    if let Some(summary) = input.get("summary")
        && !summary.is_string()
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    if let Some(metadata) = input.get("metadata")
        && !metadata.is_object()
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let graph = input
        .get("graph")
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    let definition = decode_team_graph_definition(graph, &run_id)?;
    let idempotency_key = decode_opaque(input, "idempotencyKey")?;
    let command_id =
        bounded_run_command_id(RunCommandIdentityKind::GraphSave, idempotency_key.as_str())?;
    let run_id = decode_opaque_value(run_id.as_str())?;
    Ok(TeamRuntimeCommand::GraphSave {
        command: Box::new(organization::RunCommand::new(
            run_id,
            command_id,
            idempotency_key,
            organization::CommandPayload::GraphReplace(definition.clone()),
            now_millis(),
        )),
        definition,
    })
}

fn decode_team_graph_patch(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (_, run_id) = decode_team_target(target, input, false)?;
    if !input.keys().all(|key| {
        matches!(
            key.as_str(),
            "runId" | "summary" | "patch" | "idempotencyKey" | "metadata"
        )
    }) || input.len() < 4
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    if input.get("summary").and_then(Value::as_str).is_none() {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    if let Some(metadata) = input.get("metadata")
        && !metadata.is_object()
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let idempotency_key = decode_opaque(input, "idempotencyKey")?;
    let command_id =
        bounded_run_command_id(RunCommandIdentityKind::GraphPatch, idempotency_key.as_str())?;
    let audit_run_id = decode_opaque_value(run_id.as_str())?;
    let patch = decode_team_graph_patch_value(
        input
            .get("patch")
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?,
        run_id,
        audit_run_id,
        command_id,
        idempotency_key,
    )?;
    Ok(TeamRuntimeCommand::GraphPatch { patch })
}

fn decode_team_node_event(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (_, run_id) = decode_team_target(target, input, false)?;
    if !input.keys().all(|key| {
        matches!(
            key.as_str(),
            "runId"
                | "nodeExecutionId"
                | "event"
                | "summary"
                | "idempotencyKey"
                | "roleId"
                | "outputPort"
                | "evidenceRefs"
                | "artifactIds"
                | "requestedAction"
                | "risk"
                | "metadata"
                | "result"
                | "deliveryId"
                | "receipt"
                | "nodeId"
                | "attemptNumber"
        )
    }) {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let event = decode_opaque(input, "event")?;
    if !matches!(
        event.as_str(),
        "progress" | "request_input" | "request_approval" | "reject" | "complete"
    ) {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let node_execution_id = decode_opaque(input, "nodeExecutionId")?;
    let summary = input
        .get("summary")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .map(str::to_owned)
        .or_else(|| {
            input
                .get("result")
                .and_then(Value::as_object)
                .and_then(|result| result.get("summary"))
                .and_then(Value::as_str)
                .filter(|value| !value.trim().is_empty())
                .map(str::to_owned)
        })
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    let terminal_resolution = if matches!(event.as_str(), "complete" | "reject") {
        decode_optional_team_node_terminal_resolution(input)?
    } else {
        None
    };
    let role_id = input
        .get("roleId")
        .map(|_| decode_opaque(input, "roleId"))
        .transpose()?;
    let requested_action = input
        .get("requestedAction")
        .map(|value| {
            value
                .as_str()
                .filter(|value| !value.trim().is_empty())
                .map(str::to_owned)
                .ok_or(TeamRuntimeDecodeError::InvalidInput)
        })
        .transpose()?;
    let output_port = input
        .get("outputPort")
        .map(|value| {
            value
                .as_str()
                .filter(|value| !value.trim().is_empty())
                .map(str::to_owned)
                .ok_or(TeamRuntimeDecodeError::InvalidInput)
        })
        .transpose()?;
    if let Some(value) = input.get("metadata")
        && !value.is_object()
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    if let Some(value) = input.get("evidenceRefs")
        && !value.is_array()
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let approval_submission = if event.as_str() == "request_approval" {
        let risk = input.get("risk").map(|value| {
            value.as_str().map(str::to_owned).ok_or(TeamRuntimeDecodeError::InvalidInput)
        }).transpose()?;
        let artifact_ids = match input.get("artifactIds") {
            Some(value) => serde_json::from_value::<Vec<String>>(value.clone()).map_err(|_| TeamRuntimeDecodeError::InvalidInput)?,
            None => Vec::new(),
        };
        Some(crate::run::approval::ApprovalSubmission::try_new(summary.clone(), risk, artifact_ids)
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?)
    } else {
        if input.contains_key("artifactIds") { return Err(TeamRuntimeDecodeError::InvalidInput); }
        None
    };
    Ok(TeamRuntimeCommand::NodeEvent {
        run_id,
        node_execution_id,
        event,
        summary,
        role_id,
        requested_action,
        approval_submission,
        idempotency_key: decode_idempotency_key(input, "idempotencyKey")?,
        terminal_resolution,
        output_port,
    })
}

fn decode_optional_team_node_terminal_resolution(
    input: &serde_json::Map<String, Value>,
) -> Result<Option<TeamNodeTerminalResolution>, TeamRuntimeDecodeError> {
    if !(input.contains_key("deliveryId")
        || input.contains_key("receipt")
        || input.contains_key("nodeId")
        || input.contains_key("attemptNumber"))
    {
        return Ok(None);
    }
    let attempt_number = input
        .get("attemptNumber")
        .and_then(Value::as_u64)
        .and_then(|value| u32::try_from(value).ok())
        .and_then(std::num::NonZeroU32::new)
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    Ok(Some(TeamNodeTerminalResolution::new(
        input
            .get("deliveryId")
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?
            .to_owned(),
        input
            .get("receipt")
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?
            .to_owned(),
        input
            .get("nodeId")
            .and_then(Value::as_str)
            .filter(|value| valid_identifier(value))
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?
            .to_owned(),
        attempt_number,
        input
            .get("summary")
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?
            .to_owned(),
        input
            .get("outputPort")
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?
            .to_owned(),
    )))
}

fn decode_team_run_decision(
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<TeamRuntimeCommand, TeamRuntimeDecodeError> {
    let (_, run_id) = decode_team_target(target, input, false)?;
    if !input.keys().all(|key| {
        matches!(
            key.as_str(),
            "runId" | "decision" | "note" | "idempotencyKey"
        )
    }) || input.len() < 3
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let decision = match input.get("decision").and_then(Value::as_str) {
        Some("retry") => organization::TeamDecisionType::Retry,
        Some("proceed_degraded") => organization::TeamDecisionType::ProceedDegraded,
        Some("abort") => organization::TeamDecisionType::Abort,
        _ => return Err(TeamRuntimeDecodeError::InvalidInput),
    };
    let note = input
        .get("note")
        .map(|value| {
            value
                .as_str()
                .filter(|value| !value.trim().is_empty())
                .map(str::to_owned)
                .ok_or(TeamRuntimeDecodeError::InvalidInput)
        })
        .transpose()?;
    Ok(TeamRuntimeCommand::RunDecisionSubmit {
        run_id,
        decision,
        note,
        idempotency_key: decode_opaque(input, "idempotencyKey")?,
        resolved_at: now_millis(),
    })
}

fn decode_opaque(
    input: &serde_json::Map<String, Value>,
    field: &str,
) -> Result<organization::run::event::OpaqueId, TeamRuntimeDecodeError> {
    decode_opaque_value(
        input
            .get(field)
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?,
    )
}

fn decode_opaque_value(
    value: &str,
) -> Result<organization::run::event::OpaqueId, TeamRuntimeDecodeError> {
    organization::run::event::OpaqueId::try_new(value.to_owned())
        .map_err(|_| TeamRuntimeDecodeError::InvalidInput)
}

fn bounded_run_command_id(
    kind: RunCommandIdentityKind,
    idempotency_key: &str,
) -> Result<organization::run::event::OpaqueId, TeamRuntimeDecodeError> {
    let label = kind.label();
    let candidate = format!("{label}:{idempotency_key}");
    if let Ok(command_id) = decode_opaque_value(&candidate) {
        return Ok(command_id);
    }

    use sha2::{Digest, Sha256};
    use std::fmt::Write as _;

    let digest = Sha256::digest(idempotency_key.as_bytes());
    let mut value = String::with_capacity(label.len() + 65);
    value.push_str(label);
    value.push(':');
    for byte in digest {
        write!(&mut value, "{byte:02x}").expect("writing to String cannot fail");
    }
    decode_opaque_value(&value)
}

fn decode_team_graph_definition(
    value: &Value,
    run_id: &organization::GraphRunId,
) -> Result<organization::GraphDefinition, TeamRuntimeDecodeError> {
    let graph = value
        .as_object()
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    if let Some(graph_run_id) = graph.get("runId")
        && graph_run_id.as_str() != Some(run_id.as_str())
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let graph_id = graph_string_field(graph, "graphId")
        .map(str::to_owned)
        .unwrap_or_else(|| default_team_graph_id(run_id));
    let workflow_plan_id = graph_string_field(graph, "workflowPlanId")
        .map(str::to_owned)
        .unwrap_or_else(|| default_team_workflow_plan_id(run_id));
    let title = decode_team_graph_title(graph)?
        .map(str::to_owned)
        .unwrap_or_else(|| "Team graph".to_owned());
    let nodes = decode_team_graph_nodes(
        graph
            .get("nodes")
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?,
    )?;
    let edges = decode_team_graph_edges(
        graph
            .get("edges")
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?,
        &nodes,
    )?;
    organization::GraphDefinition::new(
        graph_id,
        workflow_plan_id,
        run_id.clone(),
        title,
        nodes,
        edges,
    )
    .map_err(TeamRuntimeDecodeError::GraphDefinition)
}

fn default_team_graph_id(run_id: &organization::GraphRunId) -> String {
    format!("graph:{}", run_id.as_str())
}

fn default_team_workflow_plan_id(run_id: &organization::GraphRunId) -> String {
    format!("workflow:{}", run_id.as_str())
}

fn graph_string_field<'a>(
    object: &'a serde_json::Map<String, Value>,
    field: &str,
) -> Option<&'a str> {
    object
        .get(field)
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty() && valid_identifier(value))
}

fn decode_team_graph_title(
    object: &serde_json::Map<String, Value>,
) -> Result<Option<&str>, TeamRuntimeDecodeError> {
    object.get("title").map(|value| {
        value.as_str()
            .filter(|value| !value.trim().is_empty() && !value.chars().any(char::is_control))
            .ok_or_else(|| TeamRuntimeDecodeError::field("title", "Provide a nonblank single-line title or omit it."))
    }).transpose()
}

fn graph_text_field<'a>(
    object: &'a serde_json::Map<String, Value>,
    field: &str,
) -> Option<&'a str> {
    object
        .get(field)
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
}

fn decode_team_graph_nodes(
    value: &Value,
) -> Result<Vec<organization::NodeDefinition>, TeamRuntimeDecodeError> {
    let nodes = value
        .as_array()
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    nodes.iter().map(decode_team_graph_node).collect()
}

fn decode_team_graph_node(
    value: &Value,
) -> Result<organization::NodeDefinition, TeamRuntimeDecodeError> {
    match decode_team_graph_node_draft(value)? {
        DecodedNode::Defined(node) => Ok(node),
        DecodedNode::Unbound(node) => Err(TeamRuntimeDecodeError::GraphDefinition(
            organization::run::graph::DefinitionError::MissingAssignmentSession(node.id))),
    }
}

fn decode_team_graph_node_draft(value: &Value) -> Result<DecodedNode, TeamRuntimeDecodeError> {
    let node = value
        .as_object()
        .ok_or_else(|| TeamRuntimeDecodeError::field("", "Provide a node object."))?;
    let node_id = graph_string_field(node, "nodeId")
        .ok_or_else(|| TeamRuntimeDecodeError::field("nodeId", "Provide a nonempty node identifier."))?
        .to_owned();
    let id = organization::NodeId::new(node_id.clone());
    let title = decode_team_graph_title(node)?
        .unwrap_or(node_id.as_str())
        .to_owned();
    let config = node.get("config").map(|value| {
        value.as_object().ok_or_else(|| TeamRuntimeDecodeError::field("config", "Provide a configuration object for this node kind."))
    }).transpose()?;
    let kind =
        decode_team_graph_node_kind(node.get("kind").and_then(Value::as_str).unwrap_or("work"))?;
    let rework_limits = decode_team_graph_rework_limits(node, kind)?;
    for field in ["groupId", "group"] {
        if node.contains_key(field) {
            return Err(TeamRuntimeDecodeError::field(field, "Groups are retired; Join waits for its gate inputs without group configuration."));
        }
    }
    if config.is_some_and(|config| config.contains_key("join")) {
        return Err(TeamRuntimeDecodeError::field("config.join", "Join policy is retired; use gate edges into Join."));
    }
    if node.contains_key("executor") {
        return Err(TeamRuntimeDecodeError::field("executor", "Remove executor; use roleId and config.sessionRef."));
    }
    if config.is_some_and(|config| config.keys().any(|key| {
        !match kind {
            organization::NodeKind::Start => key == "trigger",
            organization::NodeKind::Work => matches!(key.as_str(), "prompt" | "sessionRef" | "outputArtifactKind"),
            organization::NodeKind::Review => matches!(key.as_str(), "prompt" | "sessionRef"),
            organization::NodeKind::HumanDecision => key == "prompt",
            organization::NodeKind::ScriptReview => key == "rule",
            _ => false,
        }
    })) {
        return Err(TeamRuntimeDecodeError::field("config", "Remove unsupported config fields; use the fields for this node kind and top-level reworkLimits."));
    }
    for field in ["roleId", "taskId"] {
        if node.get(field).is_some_and(|value| !value.is_null() && graph_string_field(node, field).is_none()) {
            return Err(TeamRuntimeDecodeError::field(field, "Provide a nonempty identifier or omit this optional field."));
        }
    }
    if let Some(config) = config {
        for field in ["prompt", "outputArtifactKind"] {
            if config.get(field).is_some_and(|value| !value.is_string()) {
                return Err(TeamRuntimeDecodeError::field(format!("config.{field}"), "Provide a string."));
            }
        }
    }
    if matches!(kind, NodeKind::Work | NodeKind::Review) {
        let role_id = graph_string_field(node, "roleId").ok_or_else(|| {
            TeamRuntimeDecodeError::GraphDefinition(
                organization::run::graph::DefinitionError::MissingAssignmentRole(id.clone()))
        })?.to_owned();
        let session = decode_team_graph_session_ref(config)?;
        let prompt = config.and_then(|config| graph_text_field(config, "prompt"));
        if kind == NodeKind::Review && prompt.is_none() {
            return Err(TeamRuntimeDecodeError::GraphDefinition(
                organization::run::graph::DefinitionError::InvalidReviewAssignment(id)));
        }
        let draft = NodeDraft {
            id, title, rework_limits, role_id,
            prompt: prompt.unwrap_or("").to_owned(),
            assignment: if kind == NodeKind::Work {
                NodeAssignmentDraft::Work {
                    task_id: graph_string_field(node, "taskId").unwrap_or(node_id.as_str()).to_owned(),
                    output_artifact_kind: config
                        .and_then(|config| graph_text_field(config, "outputArtifactKind"))
                        .map(str::to_owned),
                }
            } else {
                NodeAssignmentDraft::Review
            },
        };
        return Ok(match session {
            Some(session) => DecodedNode::Defined(draft.bind(session)),
            None => DecodedNode::Unbound(draft),
        });
    }
    let definition = match kind {
        organization::NodeKind::Start => organization::NodeDefinition::start(
            id,
            title,
            decode_team_graph_start_trigger(config)?,
        ),
        organization::NodeKind::ScriptReview => {
            let rule = match config.and_then(|config| config.get("rule")).and_then(Value::as_str) {
                Some("pass_through") => organization::ScriptReviewRule::PassThrough,
                Some("assert_all_upstream_completed") => organization::ScriptReviewRule::AssertAllUpstreamCompleted,
                Some("assert_no_blocking_gate") => organization::ScriptReviewRule::AssertNoBlockingGate,
                Some("assert_artifact_exists") => organization::ScriptReviewRule::AssertArtifactExists,
                _ => return Err(TeamRuntimeDecodeError::field("config.rule", "Select an explicit ScriptReview rule listed in the graph tool schema.")),
            };
            organization::NodeDefinition::script_review(id, title, rule)
        }
        organization::NodeKind::Join => organization::NodeDefinition::join(id, title),
        organization::NodeKind::HumanDecision => organization::NodeDefinition::human_decision(
            id, title, config.and_then(|config| graph_text_field(config, "prompt")).map(str::to_owned),
        ),
        _ => organization::NodeDefinition::control(id, kind, title),
    };
    Ok(DecodedNode::Defined(definition.with_rework_limits(rework_limits)))
}

fn decode_team_graph_session_ref(
    config: Option<&serde_json::Map<String, Value>>,
) -> Result<Option<organization::RoleSessionRef>, TeamRuntimeDecodeError> {
    match config.and_then(|config| config.get("sessionRef")) {
        None => Ok(None),
        Some(value) => organization::RoleSessionRef::try_new(
            value.as_str().ok_or_else(|| TeamRuntimeDecodeError::field("config.sessionRef", "Use the exact rs-prefixed numeric sessionRef from current run bindings."))?,
        )
        .map(Some)
        .map_err(|_| TeamRuntimeDecodeError::field("config.sessionRef", "Use the exact rs-prefixed numeric sessionRef from current run bindings.")),
    }
}

fn decode_team_graph_node_kind(
    kind: &str,
) -> Result<organization::NodeKind, TeamRuntimeDecodeError> {
    match kind {
        "start" => Ok(organization::NodeKind::Start),
        "work" => Ok(organization::NodeKind::Work),
        "review" => Ok(organization::NodeKind::Review),
        "human_decision" | "humanDecision" => Ok(organization::NodeKind::HumanDecision),
        "script_review" | "scriptReview" => Ok(organization::NodeKind::ScriptReview),
        "join" => Ok(organization::NodeKind::Join),
        "end" => Ok(organization::NodeKind::End),
        _ => Err(TeamRuntimeDecodeError::field("kind", "Use a node kind listed in the graph tool schema.")),
    }
}

fn decode_team_graph_rework_limits(
    node: &serde_json::Map<String, Value>,
    kind: NodeKind,
) -> Result<BTreeMap<String, u32>, TeamRuntimeDecodeError> {
    if node.contains_key("maxAttempts") {
        return Err(TeamRuntimeDecodeError::field("maxAttempts", "Use reworkLimits on the rework source port; node attempt limits are retired."));
    }
    let Some(value) = node.get("reworkLimits") else {
        return Ok(BTreeMap::new());
    };
    let limits = value.as_object().ok_or_else(|| {
        TeamRuntimeDecodeError::field("reworkLimits", "Provide an object of source ports and nonnegative integer rework limits.")
    })?;
    limits.iter().map(|(port, value)| {
        let field = format!("reworkLimits.{port}");
        if !kind.source_port_actions(port).contains(&EdgeAction::Rework) {
            return Err(TeamRuntimeDecodeError::field(field, "Only source ports that allow rework may have a limit."));
        }
        let limit = value.as_u64().and_then(|value| u32::try_from(value).ok())
            .ok_or_else(|| TeamRuntimeDecodeError::field(field, "Provide an integer from 0 through 4294967295."))?;
        Ok((port.clone(), limit))
    }).collect()
}

fn decode_team_graph_start_trigger(
    config: Option<&serde_json::Map<String, Value>>,
) -> Result<Option<organization::StartTrigger>, TeamRuntimeDecodeError> {
    let Some(trigger) = config.and_then(|config| config.get("trigger")) else {
        return Ok(None);
    };
    let trigger = trigger.as_object().ok_or_else(|| TeamRuntimeDecodeError::field("config.trigger", "Provide a trigger object."))?;
    match trigger
        .get("mode")
        .and_then(Value::as_str)
        .unwrap_or("webhook")
    {
        "cron" => Ok(Some(organization::StartTrigger::Cron {
            expression: graph_text_field(trigger, "cron")
                .ok_or_else(|| TeamRuntimeDecodeError::field("config.trigger.cron", "Provide a nonblank cron expression."))?
                .to_owned(),
        })),
        "webhook" => Ok(Some(organization::StartTrigger::Webhook {
            path: graph_text_field(trigger, "path")
                .ok_or_else(|| TeamRuntimeDecodeError::field("config.trigger.path", "Provide a nonblank webhook path."))?
                .to_owned(),
        })),
        _ => Err(TeamRuntimeDecodeError::field("config.trigger.mode", "Use cron or webhook.")),
    }
}

fn decode_team_graph_edges(
    value: &Value,
    nodes: &[organization::NodeDefinition],
) -> Result<Vec<organization::EdgeDefinition>, TeamRuntimeDecodeError> {
    let edges = value
        .as_array()
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    let nodes = nodes
        .iter()
        .map(|node| (node.id().clone(), node.clone()))
        .collect();
    edges
        .iter()
        .map(|edge| {
            decode_team_graph_edge(edge)?
                .resolve(&nodes)
                .map_err(TeamRuntimeDecodeError::GraphDefinition)
        })
        .collect()
}

fn decode_team_graph_edge(value: &Value) -> Result<EdgeDraft, TeamRuntimeDecodeError> {
    let edge = value
        .as_object()
        .ok_or_else(|| TeamRuntimeDecodeError::field("", "Provide an edge object."))?;
    let action = edge.get("action").map(|value| {
        decode_team_graph_edge_action(value.as_str().ok_or_else(|| {
            TeamRuntimeDecodeError::field("action", "Provide an edge action, or omit it only when the source port and target allow exactly one action.")
        })?)
    }).transpose()?;
    let source_node_id = graph_string_field(edge, "sourceNodeId")
        .or_else(|| graph_string_field(edge, "fromNodeId"))
        .ok_or_else(|| TeamRuntimeDecodeError::field("sourceNodeId", "Provide the source node identifier."))?;
    let target_node_id = graph_string_field(edge, "targetNodeId")
        .or_else(|| graph_string_field(edge, "toNodeId"))
        .ok_or_else(|| TeamRuntimeDecodeError::field("targetNodeId", "Provide the target node identifier."))?;
    let include_upstream_result = match edge
        .get("payload")
        .and_then(Value::as_object)
        .and_then(|payload| payload.get("includeUpstreamResult"))
    {
        Some(value) => value
            .as_bool()
            .ok_or_else(|| TeamRuntimeDecodeError::field("payload.includeUpstreamResult", "Provide a boolean."))?,
        None => true,
    };
    let dependency = match edge.get("dependency") {
        None | Some(Value::Null) => None,
        Some(value) => {
            let dependency = value
                .as_object()
                .ok_or_else(|| TeamRuntimeDecodeError::field("dependency", "Provide a dependency object or null."))?;
            let task = |field| {
                dependency.get(field).map(|_| {
                    graph_string_field(dependency, field)
                        .map(str::to_owned)
                        .ok_or_else(|| TeamRuntimeDecodeError::field(format!("dependency.{field}"), "Provide a nonempty task identifier or omit it for work-to-work derivation."))
                }).transpose()
            };
            Some(DependencyDraft {
                dependency_task_id: task("dependencyTaskId")?,
                task_id: task("taskId")?,
            })
        }
    };
    let port = |field| {
        edge.get(field)
            .map(|value| {
                value
                    .as_str()
                    .filter(|value| valid_identifier(value) && !value.trim().is_empty())
                    .map(str::to_owned)
                    .ok_or_else(|| TeamRuntimeDecodeError::field(field, "Provide a nonempty port identifier, or omit it for a unique port."))
            })
            .transpose()
    };
    Ok(EdgeDraft {
        id: organization::EdgeId::new(
            graph_string_field(edge, "edgeId").ok_or_else(|| TeamRuntimeDecodeError::field("edgeId", "Provide a nonempty edge identifier."))?,
        ),
        source_node_id: organization::NodeId::new(source_node_id),
        source_port: port("sourcePort")?,
        target_node_id: organization::NodeId::new(target_node_id),
        target_port: port("targetPort")?,
        action,
        payload: organization::EdgePayloadPolicy::new(include_upstream_result),
        dependency,
    })
}

fn decode_team_graph_edge_action(
    action: &str,
) -> Result<organization::EdgeAction, TeamRuntimeDecodeError> {
    match action {
        "activate" => Ok(organization::EdgeAction::Activate),
        "rework" => Ok(organization::EdgeAction::Rework),
        "gate" => Ok(organization::EdgeAction::Gate),
        "finish" => Ok(organization::EdgeAction::Finish),
        _ => Err(TeamRuntimeDecodeError::field("action", "Use activate, rework, gate, or finish.")),
    }
}

pub(crate) fn decode_team_graph_patch_value(
    value: &Value,
    run_id: organization::GraphRunId,
    audit_run_id: organization::run::event::OpaqueId,
    command_id: organization::run::event::OpaqueId,
    idempotency_key: organization::run::event::OpaqueId,
) -> Result<TeamGraphPatchDraft, TeamRuntimeDecodeError> {
    let patch = value
        .as_object()
        .ok_or_else(|| TeamRuntimeDecodeError::field("arguments", "Provide a graph patch object."))?;
    let base_graph_id = graph_string_field(patch, "baseGraphId").map(str::to_owned);
    let base_workflow_plan_id = graph_string_field(patch, "baseWorkflowPlanId").map(str::to_owned);
    let operation_values = patch
        .get("operations")
        .and_then(Value::as_array)
        .ok_or_else(|| TeamRuntimeDecodeError::field("operations", "Provide a nonempty operations array."))?;
    let mut operations = Vec::with_capacity(operation_values.len());
    for (index, value) in operation_values.iter().enumerate() {
        let decoded = (|| {
            let operation = value
                .as_object()
                .ok_or_else(|| TeamRuntimeDecodeError::field("", "Provide a graph operation object."))?;
            let op = operation
                .get("op")
                .and_then(Value::as_str)
                .ok_or_else(|| TeamRuntimeDecodeError::field("op", "Provide an operation name from the tool schema."))?;
            match op {
                "add_node" | "replace_node" => {
                    let node = decode_team_graph_node_draft(operation.get("node")
                        .ok_or_else(|| TeamRuntimeDecodeError::field("node", "Provide a node object."))?)
                        .map_err(|error| error.at("node"))?;
                    operations.push(match (op, node) {
                        ("add_node", DecodedNode::Defined(node)) => GraphPatchOperation::AddNode(node).into(),
                        (_, DecodedNode::Defined(node)) => GraphPatchOperation::ReplaceNode(node).into(),
                        ("add_node", DecodedNode::Unbound(node)) => GraphPatchDraftOperation::AddNode(node),
                        (_, DecodedNode::Unbound(node)) => GraphPatchDraftOperation::ReplaceNode(node),
                    });
                }
                "remove_node" => operations.push(
                    organization::GraphPatchOperation::RemoveNode(organization::NodeId::new(
                        graph_string_field(operation, "nodeId")
                            .ok_or_else(|| TeamRuntimeDecodeError::field("nodeId", "Provide a nonempty node identifier."))?,
                    ))
                    .into(),
                ),
                "add_edge" => {
                    operations.push(GraphPatchDraftOperation::AddEdge(decode_team_graph_edge(
                        operation
                            .get("edge")
                            .ok_or_else(|| TeamRuntimeDecodeError::field("edge", "Provide an edge object."))?,
                    ).map_err(|error| error.at("edge"))?))
                }
                "replace_edge" => operations.push(GraphPatchDraftOperation::ReplaceEdge(
                    decode_team_graph_edge(
                        operation
                            .get("edge")
                            .ok_or_else(|| TeamRuntimeDecodeError::field("edge", "Provide an edge object."))?,
                    ).map_err(|error| error.at("edge"))?,
                )),
                "remove_edge" => operations.push(
                    organization::GraphPatchOperation::RemoveEdge(organization::EdgeId::new(
                        graph_string_field(operation, "edgeId")
                            .ok_or_else(|| TeamRuntimeDecodeError::field("edgeId", "Provide a nonempty edge identifier."))?,
                    ))
                    .into(),
                ),
                "set_rework_limit" => {
                    let allowed = ["op", "nodeId", "sourcePort", "maxReworks"];
                    if operation.len() != allowed.len()
                        || operation.keys().any(|key| !allowed.contains(&key.as_str()))
                    {
                        return Err(TeamRuntimeDecodeError::field("", "A set_rework_limit operation accepts only op, nodeId, sourcePort, and maxReworks."));
                    }
                    operations.push(GraphPatchOperation::SetReworkLimit {
                        source_node_id: organization::NodeId::new(
                            graph_string_field(operation, "nodeId")
                                .ok_or_else(|| TeamRuntimeDecodeError::field("nodeId", "Provide the rework source node identifier."))?,
                        ),
                        source_port: graph_string_field(operation, "sourcePort")
                            .ok_or_else(|| TeamRuntimeDecodeError::field("sourcePort", "Provide the exact rework source port."))?.to_owned(),
                        max_reworks: operation.get("maxReworks").and_then(Value::as_u64)
                            .and_then(|value| u32::try_from(value).ok())
                            .ok_or_else(|| TeamRuntimeDecodeError::field("maxReworks", "Provide an integer from 0 through 4294967295."))?,
                    }.into());
                }
                "set_node_position" => operations.push(
                    organization::GraphPatchOperation::SetNodePosition {
                        node_id: organization::NodeId::new(
                            graph_string_field(operation, "nodeId")
                                .ok_or_else(|| TeamRuntimeDecodeError::field("nodeId", "Provide a nonempty node identifier."))?,
                        ),
                        position: decode_team_graph_node_position(
                            operation
                                .get("position")
                                .ok_or_else(|| TeamRuntimeDecodeError::field("position", "Provide a position object."))?,
                        ).map_err(|error| error.at("position"))?,
                    }
                    .into(),
                ),
                "set_metadata" => decode_team_graph_metadata_patch(operation, &mut operations)?,
                _ => return Err(TeamRuntimeDecodeError::Unavailable),
            }
            Ok(())
        })();
        decoded.map_err(|error: TeamRuntimeDecodeError| error.at(&format!("operations[{index}]")))?;
    }
    if operations.is_empty() {
        return Err(TeamRuntimeDecodeError::field("operations", "Provide at least one graph operation."));
    }
    Ok(TeamGraphPatchDraft {
        run_id,
        audit_run_id,
        command_id,
        idempotency_key,
        base_graph_id,
        base_workflow_plan_id,
        operations,
        created_at: now_millis(),
    })
}

fn decode_team_graph_node_position(value: &Value) -> Result<NodePosition, TeamRuntimeDecodeError> {
    let position = value
        .as_object()
        .ok_or_else(|| TeamRuntimeDecodeError::field("", "Provide a position object."))?;
    let x = position
        .get("x")
        .and_then(Value::as_i64)
        .ok_or_else(|| TeamRuntimeDecodeError::field("x", "Provide an integer coordinate."))?;
    let y = position
        .get("y")
        .and_then(Value::as_i64)
        .ok_or_else(|| TeamRuntimeDecodeError::field("y", "Provide an integer coordinate."))?;
    Ok(NodePosition::new(x, y))
}

fn decode_team_graph_metadata_patch(
    operation: &serde_json::Map<String, Value>,
    operations: &mut Vec<GraphPatchDraftOperation>,
) -> Result<(), TeamRuntimeDecodeError> {
    let metadata = operation
        .get("metadata")
        .and_then(Value::as_object)
        .ok_or_else(|| TeamRuntimeDecodeError::field("metadata", "Provide a nonempty metadata object."))?;
    if metadata.is_empty() {
        return Err(TeamRuntimeDecodeError::field("metadata", "Provide a nonempty metadata object."));
    }
    for (key, value) in metadata {
        operations.push(
            organization::GraphPatchOperation::SetMetadata {
                key: decode_opaque_value(key).map_err(|_| TeamRuntimeDecodeError::field("metadata", "Use bounded opaque metadata keys."))?,
                value: decode_team_graph_metadata_value(value).map_err(|_| TeamRuntimeDecodeError::field("metadata", "Use boolean, unsigned integer, or bounded opaque identifier metadata values."))?,
            }
            .into(),
        );
    }
    Ok(())
}

fn decode_team_graph_metadata_value(
    value: &Value,
) -> Result<organization::run::event::MetadataValue, TeamRuntimeDecodeError> {
    match value {
        Value::Bool(value) => Ok(organization::run::event::MetadataValue::Enabled(*value)),
        Value::Number(value) => value
            .as_u64()
            .map(organization::run::event::MetadataValue::Revision)
            .ok_or(TeamRuntimeDecodeError::InvalidInput),
        Value::String(value) => Ok(organization::run::event::MetadataValue::OpaqueId(
            decode_opaque_value(value)?,
        )),
        _ => Err(TeamRuntimeDecodeError::InvalidInput),
    }
}

fn decode_team_target(
    target: &Value,
    input: &serde_json::Map<String, Value>,
    require_team_id: bool,
) -> Result<(Option<organization::TeamId>, organization::GraphRunId), TeamRuntimeDecodeError> {
    let target = target
        .as_object()
        .ok_or(TeamRuntimeDecodeError::InvalidInput)?;
    if target.get("kind") != Some(&json!("team-run"))
        || !(target.len() == 2 || target.len() == 3)
        || target.get("runId") != input.get("runId")
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let run_id = organization::GraphRunId::new(
        input
            .get("runId")
            .and_then(Value::as_str)
            .filter(|value| valid_identifier(value))
            .ok_or(TeamRuntimeDecodeError::InvalidInput)?
            .to_owned(),
    );
    let target_team = target.get("teamId");
    let input_team = input.get("teamId");
    if target_team.is_some() != input_team.is_some()
        || target_team != input_team
        || (require_team_id && target_team.is_none())
    {
        return Err(TeamRuntimeDecodeError::InvalidInput);
    }
    let team_id = target_team
        .map(|value| {
            organization::TeamId::try_new(
                value
                    .as_str()
                    .filter(|value| valid_identifier(value))
                    .ok_or(TeamRuntimeDecodeError::InvalidInput)?
                    .to_owned(),
            )
            .map_err(|_| TeamRuntimeDecodeError::InvalidInput)
        })
        .transpose()?;
    Ok((team_id, run_id))
}

fn optional_u64(
    input: &serde_json::Map<String, Value>,
    field: &str,
) -> Result<Option<u64>, TeamRuntimeDecodeError> {
    input
        .get(field)
        .map(|value| value.as_u64().ok_or(TeamRuntimeDecodeError::InvalidInput))
        .transpose()
}

fn valid_identifier(value: &str) -> bool {
    !value.is_empty() && value.len() <= 4096 && !value.chars().any(char::is_control)
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|duration| u64::try_from(duration.as_millis()).ok())
        .unwrap_or(u64::MAX)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn test_runtime_endpoint() -> organization::RuntimeEndpointReference {
        organization::RuntimeEndpointReference::try_new("endpoint:openclaw").unwrap()
    }

    #[test]
    fn graph_context_decode_requires_node_execution_id_only_for_current_node_view() {
        let target = json!({ "kind": "team-run", "teamId": "team:one", "runId": "run:one" });
        let current = decode_team_runtime_command(
            "team.graphContext",
            &target,
            &json!({
                "teamId": "team:one",
                "runId": "run:one",
                "view": "currentNode",
                "nodeExecutionId": "node:attempt:1",
            }),
            test_runtime_endpoint(),
        )
        .unwrap();
        assert!(matches!(
            current,
            TeamRuntimeCommand::GraphContext {
                view: organization::TeamGraphContextView::CurrentNode,
                node_execution_id: Some(node_execution_id),
                ..
            } if node_execution_id == "node:attempt:1"
        ));

        let summary = decode_team_runtime_command(
            "team.graphContext",
            &target,
            &json!({
                "teamId": "team:one",
                "runId": "run:one",
                "view": "graph_summary",
            }),
            test_runtime_endpoint(),
        )
        .unwrap();
        assert!(matches!(
            summary,
            TeamRuntimeCommand::GraphContext {
                view: organization::TeamGraphContextView::GraphSummary,
                node_execution_id: None,
                ..
            }
        ));

        for input in [
            json!({
                "teamId": "team:one",
                "runId": "run:one",
                "view": "current_node",
            }),
            json!({
                "teamId": "team:one",
                "runId": "run:one",
                "view": "graphSummary",
                "nodeExecutionId": "node:attempt:1",
            }),
        ] {
            assert!(
                decode_team_runtime_command(
                    "team.graphContext",
                    &target,
                    &input,
                    test_runtime_endpoint()
                )
                .is_err()
            );
        }
    }

    #[test]
    fn graph_node_attempt_budget_is_explicit_and_never_silently_repaired() {
        for budget in [json!(1), json!(3), json!(u32::MAX)] {
            let node = decode_team_graph_node(&json!({
                "nodeId": "work", "kind": "work", "maxAttempts": budget,
                "roleId": "builder", "config": { "prompt": "Build result", "sessionRef": "rs2" },
            }))
            .unwrap();
            assert_eq!(
                u64::from(node.max_attempts().get()),
                budget.as_u64().unwrap()
            );
        }
        for budget in [
            json!(0),
            json!(-1),
            json!(1.5),
            json!(4294967296_u64),
            json!("3"),
            Value::Null,
        ] {
            assert!(
                decode_team_graph_node(&json!({
                    "nodeId": "work", "kind": "work", "maxAttempts": budget,
                    "roleId": "builder", "config": { "prompt": "Build result", "sessionRef": "rs2" },
                }))
                .is_err()
            );
        }
        assert_eq!(
            decode_team_graph_node(&json!({
                "nodeId": "work", "roleId": "builder",
                "config": { "prompt": "Build result", "sessionRef": "rs2" },
            }))
                .unwrap()
                .max_attempts(),
            std::num::NonZeroU32::MIN,
        );
    }

    #[test]
    fn graph_patch_decode_bounds_command_identity_for_renderer_keys() {
        let key = "graph-patch:0123456789abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz012345";
        let command = decode_team_runtime_command(
            "team.graphPatch",
            &json!({ "kind": "team-run", "runId": "run:one" }),
            &json!({
                "runId": "run:one",
                "summary": "graph_patch",
                "idempotencyKey": key,
                "patch": {
                    "baseGraphId": "graph:one",
                    "baseWorkflowPlanId": "workflow:one",
                    "operations": [{ "op": "remove_node", "nodeId": "node:old" }],
                },
            }),
            test_runtime_endpoint(),
        )
        .unwrap();

        assert!(matches!(
            command,
            TeamRuntimeCommand::GraphPatch { patch }
                if patch.command_id.as_str().starts_with("graph-patch:")
                    && patch.command_id.as_str() != format!("graph-patch:{key}")
                    && patch.command_id.as_str().len() <= 128
        ));
    }

    #[test]
    fn run_decision_decode_accepts_supported_decisions() {
        for (value, expected) in [
            ("retry", organization::TeamDecisionType::Retry),
            (
                "proceed_degraded",
                organization::TeamDecisionType::ProceedDegraded,
            ),
            ("abort", organization::TeamDecisionType::Abort),
        ] {
            let command = decode_team_runtime_command(
                "team.runDecisionSubmit",
                &json!({ "kind": "team-run", "runId": "run:one" }),
                &json!({
                    "runId": "run:one",
                    "decision": value,
                    "idempotencyKey": format!("decision:{value}"),
                }),
                test_runtime_endpoint(),
            )
            .unwrap();
            assert!(matches!(
                command,
                TeamRuntimeCommand::RunDecisionSubmit { decision, .. } if decision == expected
            ));
        }
    }
}

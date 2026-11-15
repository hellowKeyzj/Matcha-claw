use std::collections::{BTreeMap, BTreeSet};

use serde::{Serialize, Serializer};

use crate::{
    ApprovalDecision, DeliveryPhase, ExecutionFence, GraphRunId, GraphState, NodeAttempt, NodeId,
    NodeKind, OrganizationFacts,
    run::approval::{ApprovalBinding, ApprovalResolutionCause},
};

#[derive(Clone, Eq, PartialEq)]
pub(crate) struct ContextInput {
    pub(crate) source_node_id: NodeId,
    pub(crate) source_fence: ExecutionFence,
    pub(crate) content: ContextInputContent,
}

#[derive(Clone, Eq, PartialEq, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
pub(crate) enum ContextInputContent {
    NodeResult {
        summary: String,
        decision: String,
        files: Vec<String>,
    },
    HumanDecision {
        approval_id: String,
        #[serde(serialize_with = "serialize_approval_decision")]
        decision: ApprovalDecision,
        note: Option<String>,
    },
}

impl Serialize for ContextInput {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        #[derive(Serialize)]
        #[serde(rename_all = "camelCase")]
        struct Projection<'a> {
            source_node_id: &'a str,
            source_node_execution_id: &'a str,
            #[serde(flatten)]
            content: &'a ContextInputContent,
        }

        Projection {
            source_node_id: self.source_node_id.as_str(),
            source_node_execution_id: self.source_fence.node_execution_id().as_str(),
            content: &self.content,
        }
        .serialize(serializer)
    }
}

fn serialize_approval_decision<S: Serializer>(
    decision: &ApprovalDecision,
    serializer: S,
) -> Result<S::Ok, S::Error> {
    serializer.serialize_str(match decision {
        ApprovalDecision::Approve => "approve",
        ApprovalDecision::Deny => "deny",
        ApprovalDecision::Abort => "abort",
    })
}

pub(crate) fn node_inputs(
    facts: &OrganizationFacts,
    run_id: &GraphRunId,
    graph: &GraphState,
    attempt: &NodeAttempt,
) -> Vec<ContextInput> {
    if attempt.inputs().is_empty() {
        return Vec::new();
    }
    let edges = graph
        .definition()
        .edges()
        .iter()
        .map(|edge| (edge.id(), edge))
        .collect::<BTreeMap<_, _>>();
    let attempts = graph
        .executions()
        .values()
        .flat_map(|history| history.attempts())
        .map(|attempt| ((attempt.node_id().as_str(), attempt.fence()), attempt))
        .collect::<BTreeMap<_, _>>();
    let mut outputs = BTreeMap::new();
    for delivery in facts.deliveries_for_run(run_id.as_str()) {
        let DeliveryPhase::TerminalObserved { observation } = delivery.phase() else {
            continue;
        };
        if matches!(
            observation.resolution(),
            crate::run::delivery::TerminalObservationResolution::GraphResolved(_)
        ) {
            if let Some(output) = observation.output() {
                outputs
                    .entry((observation.node_id(), observation.fence()))
                    .or_insert(output);
            }
        }
    }
    let human_decisions = facts
        .approvals_for_run(run_id.as_str())
        .filter_map(|approval| {
            let ApprovalBinding::HumanDecision {
                node_id,
                execution_fence,
            } = approval.facts().binding()?
            else {
                return None;
            };
            let resolution = approval.resolution()?;
            (resolution.cause == ApprovalResolutionCause::HumanDecision)
                .then_some(((node_id, execution_fence), (approval, resolution)))
        })
        .collect::<BTreeMap<_, _>>();
    let mut pending = attempt
        .inputs()
        .iter()
        .rev()
        .map(|input| (attempt.node_id(), input))
        .collect::<Vec<_>>();
    let mut visited_joins = BTreeSet::new();
    let mut included_executions = BTreeSet::new();
    let mut inputs = Vec::new();
    while let Some((target_node_id, input)) = pending.pop() {
        let Some(edge) = edges.get(input.edge_id()) else {
            continue;
        };
        if edge.target_node_id() != target_node_id || !edge.payload().include_upstream_result() {
            continue;
        }
        let source_key = (input.source_node_id().as_str(), input.source_fence());
        let Some(source) = attempts.get(&source_key) else {
            continue;
        };
        if source.node_kind() == NodeKind::Join {
            if visited_joins.insert(source.fence()) {
                pending.extend(
                    source
                        .inputs()
                        .iter()
                        .rev()
                        .map(|input| (source.node_id(), input)),
                );
            }
            continue;
        }
        if !included_executions.insert(source.fence().node_execution_id()) {
            continue;
        }
        let content = if source.node_kind() == NodeKind::HumanDecision {
            let Some((approval, resolution)) = human_decisions.get(&(
                source.node_id().as_str(),
                source.fence().node_execution_id().as_str(),
            )) else {
                continue;
            };
            ContextInputContent::HumanDecision {
                approval_id: approval.facts().approval_id.clone(),
                decision: resolution.decision,
                note: resolution.note.clone(),
            }
        } else {
            let Some(output) = outputs.get(&source_key) else {
                continue;
            };
            ContextInputContent::NodeResult {
                summary: output.summary().to_owned(),
                decision: output.decision().to_owned(),
                files: output.files().to_vec(),
            }
        };
        inputs.push(ContextInput {
            source_node_id: source.node_id().clone(),
            source_fence: source.fence().clone(),
            content,
        });
    }
    inputs
}

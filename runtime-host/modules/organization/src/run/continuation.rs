use std::collections::{BTreeMap, BTreeSet};

use crate::{
    Activity, ActivityKind, ActivityPhase, ApprovalStatus, ApprovalSubject, AttemptStatus, Delivery, DeliveryFailure,
    DeliveryId, DeliveryPhase, OrganizationFacts, RunStartGate,
    run::{
        delivery::TerminalObservationResolution,
        graph::NodeKind,
        lifecycle::GraphRunLifecycleState,
    },
};

pub(crate) fn node_continuation_activities<'a>(
    facts: &'a OrganizationFacts,
    run: &crate::GraphRunFacts,
) -> Vec<(&'a Activity, &'a Delivery)> {
    if !matches!(run.lifecycle().state(), GraphRunLifecycleState::Active)
        || !matches!(run.start_gate(), RunStartGate::Started)
    {
        return Vec::new();
    }
    let consumed: BTreeSet<_> = facts.activities_for_run(run.run_id().as_str())
        .filter_map(|activity| activity.facts().continuation_of.as_ref().map(DeliveryId::as_str))
        .collect();
    let pending_approvals: BTreeSet<_> = facts.approvals_for_run(run.run_id().as_str())
        .filter(|approval| approval.status() == ApprovalStatus::Pending)
        .filter_map(|approval| match (&approval.facts().subject, approval.facts().execution_fence.as_deref()) {
            (ApprovalSubject::WorkNode { node_id }, Some(fence)) => Some((node_id.as_str(), fence)),
            _ => None,
        }).collect();
    let mut leaves: BTreeMap<_, Option<&Activity>> = BTreeMap::new();
    for activity in facts.activities_for_run(run.run_id().as_str()) {
        let request = activity.facts();
        if !matches!(request.activity_kind, ActivityKind::AgentTask { .. })
            || consumed.contains(request.activity_id.as_str())
            || pending_approvals.contains(&(request.node_id.as_str(), request.node_execution_id.as_str()))
            || run.execution_is_retired(&request.node_id, &request.fence)
            || run.graph().is_rework_blocked(&request.node_id)
            || run.graph().current_attempt(&request.node_id)
                .is_none_or(|attempt| attempt.fence() != &request.fence)
            || run.graph().definition().node(&request.node_id)
                .is_none_or(|node| !matches!(node.kind(), NodeKind::Work | NodeKind::Review))
        {
            continue;
        }
        // Multiple current leaves are ambiguous, regardless of their phase or creation order.
        leaves.entry(&request.node_id).and_modify(|leaf| *leaf = None).or_insert(Some(activity));
    }
    leaves.into_values().flatten().filter_map(|activity| {
        let delivery_id = DeliveryId::new(activity.facts().activity_id.as_str()).ok()?;
        let delivery = facts.deliveries().delivery(&delivery_id)?;
        let attempt = run.graph().current_attempt(&activity.facts().node_id)?;
        let waiting = attempt.status() == AttemptStatus::Waiting && match delivery.phase() {
            DeliveryPhase::TerminalObserved { observation } => matches!(
                observation.resolution(), TerminalObservationResolution::NeedsHuman { .. }
            ),
            DeliveryPhase::Failed { .. } => matches!(activity.phase(), ActivityPhase::Failed { .. }),
            _ => false,
        };
        (waiting || (matches!(attempt.status(), AttemptStatus::Running | AttemptStatus::Waiting)
            && is_running_continuation(activity, delivery))).then_some((activity, delivery))
    }).collect()
}

pub(crate) fn is_running_continuation(activity: &Activity, delivery: &Delivery) -> bool {
    activity.facts().continuation_of.is_some()
        && (matches!(activity.phase(),
            ActivityPhase::Claimed(_) | ActivityPhase::Dispatched(_) | ActivityPhase::OutcomeUnknown { .. }
        ) || matches!(delivery.phase(),
            DeliveryPhase::Delivering(_) | DeliveryPhase::Delivered { .. } | DeliveryPhase::OutcomeUnknown { .. }
        ) || matches!(delivery.phase(), DeliveryPhase::TerminalObserved { observation }
            if matches!(observation.resolution(), TerminalObservationResolution::AwaitingAuthorizedGraphResolution)))
}

pub(crate) fn waiting_reason(delivery: &Delivery) -> Option<String> {
    match delivery.phase() {
        DeliveryPhase::TerminalObserved { observation } => match observation.resolution() {
            TerminalObservationResolution::NeedsHuman { reason, .. } => reason.clone()
                .or_else(|| observation.output().map(|output| output.summary().to_owned())),
            _ => None,
        },
        DeliveryPhase::Failed { failure, .. } => Some(match failure {
            DeliveryFailure::ReceiverRejected => "The runtime rejected the node message.",
            DeliveryFailure::PolicyRejected => "The node message was blocked by runtime policy.",
            DeliveryFailure::Unavailable => "The runtime was unavailable and the node message was not sent.",
            DeliveryFailure::TimedOut => "Sending the node message timed out.",
        }.to_owned()),
        _ => None,
    }
}

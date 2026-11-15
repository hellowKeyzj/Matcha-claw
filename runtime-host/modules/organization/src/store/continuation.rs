use sha2::{Digest, Sha256};

use crate::{
    ActivityClaimOutcome, ActivityDispatchOutcome, ActivityExecutionRequest, ActivityId, ActivityKind,
    ActivityRegistrationOutcome, ActivityRequest, ActivityTarget, AttemptStatus,
    DeliveryId, DeliveryPhase, DeliveryStart, GraphEvent, GraphRunId, OrganizationStore,
    PreparedNodeContinuation, RoleSessionIdentityResolver, StartGateRuntimeBindingLookup, StoreFault,
    application::start_gate_control::resolve_runtime_binding,
    run::{continuation::{is_running_continuation, node_continuation_activities, waiting_reason},
        delivery::TerminalObservationResolution},
};

impl OrganizationStore {
    pub(crate) fn prepare_node_continuation(
        &mut self,
        run_id: &GraphRunId,
        lookup: &StartGateRuntimeBindingLookup,
        resolver: &dyn RoleSessionIdentityResolver,
        request_id: &str,
        user_input: &str,
        now: u64,
    ) -> Result<Option<PreparedNodeContinuation>, StoreFault> {
        self.transact(|facts| {
            let binding = resolve_runtime_binding(facts, lookup, resolver)
                .ok_or(StoreFault::InvalidFacts)?.session;
            if binding.team_run() != run_id {
                return Err(StoreFault::InvalidFacts);
            }
            let Ok(run) = facts.require_started_run(run_id) else {
                return Ok(None);
            };
            let mut candidates = node_continuation_activities(facts, run).into_iter()
                .filter(|(_, delivery)| delivery.facts().role_id == binding.role().as_str()
                    && delivery.facts().session_ref == binding.session_ref().as_str());
            let Some((parent_activity, parent)) = candidates.next() else {
                return Ok(None);
            };
            if candidates.next().is_some() || is_running_continuation(parent_activity, parent)
                || user_input.trim().is_empty() || request_id.trim().is_empty()
            {
                return Err(StoreFault::InvalidFacts);
            }
            let node_id = parent_activity.facts().node_id.clone();
            let attempt = run.graph().current_attempt(&node_id).ok_or(StoreFault::InvalidFacts)?;
            if attempt.status() != AttemptStatus::Waiting {
                return Err(StoreFault::InvalidFacts);
            }
            let node = run.graph().definition().node(&node_id).ok_or(StoreFault::InvalidFacts)?;
            let reason = match parent.phase() {
                DeliveryPhase::TerminalObserved { observation }
                    if matches!(observation.resolution(), TerminalObservationResolution::NeedsHuman { reason: Some(_), .. }) => waiting_reason(parent),
                DeliveryPhase::Failed { .. } => waiting_reason(parent),
                _ => None,
            };
            let prompt = crate::run::scheduler::compose_node_continuation_prompt(
                node, reason.as_deref(), user_input, facts.team_prompts(),
            ).ok_or(StoreFault::InvalidFacts)?;
            let ActivityKind::AgentTask { task_id, role_id, session_ref, .. } = &parent_activity.facts().activity_kind else {
                return Err(StoreFault::InvalidFacts);
            };
            let id = format!("tcont-{:x}", Sha256::digest(format!("{}:{}:{}", run_id.as_str().len(), run_id.as_str(), request_id)));
            let activity_id = ActivityId::new(id).map_err(|_| StoreFault::InvalidFacts)?;
            if facts.activities().activity(&activity_id).is_some()
                || facts.activities().activity_by_idempotency_key(run_id.as_str(), request_id).is_some()
                || facts.deliveries().delivery_by_idempotency_key(request_id).is_some()
            {
                return Err(StoreFault::InvalidFacts);
            }
            let request = ActivityRequest {
                activity_id: activity_id.clone(),
                run_id: run_id.clone(),
                node_id: node_id.clone(),
                node_execution_id: attempt.fence().node_execution_id().clone(),
                fence: attempt.fence().clone(),
                activity_kind: ActivityKind::AgentTask {
                    task_id: task_id.clone(), role_id: role_id.clone(), session_ref: session_ref.clone(), prompt,
                },
                input_artifact_ids: parent_activity.facts().input_artifact_ids.clone(),
                continuation_of: Some(parent.facts().delivery_id.clone()),
                target: ActivityTarget::new(binding.session_ref().as_str()).map_err(|_| StoreFault::InvalidFacts)?,
                idempotency_key: request_id.to_owned(),
                created_at: now,
                max_attempts: 1,
            };
            let workspace = run.workspace().cloned();
            let execution_context = run.task_execution_context().cloned();
            let execution = ActivityExecutionRequest::agent_task(run.team(), &request, binding)
                .map_err(|_| StoreFault::InvalidFacts)?.with_execution_context(execution_context);
            let fence = request.fence.clone();
            if !matches!(facts.register_activity(request).map_err(|_| StoreFault::InvalidFacts)?, ActivityRegistrationOutcome::Recorded(_)) {
                return Err(StoreFault::InvalidFacts);
            }
            facts.apply_graph_event(run_id, GraphEvent::NodeContinued { node_id, fence, continued_at: now })
                .map_err(|_| StoreFault::InvalidFacts)?;
            if !matches!(facts.register_delivery(execution.delivery_request().clone()).map_err(StoreFault::DeliveryRequest)?, crate::RegisterOutcome::Recorded(_)) {
                return Err(StoreFault::InvalidFacts);
            }
            let ActivityClaimOutcome::Claimed(claim) = facts.claim_activity(&activity_id, now).map_err(|_| StoreFault::InvalidFacts)? else {
                return Err(StoreFault::InvalidFacts);
            };
            if facts.dispatch_activity(&claim, now).map_err(|_| StoreFault::InvalidFacts)? != ActivityDispatchOutcome::Recorded {
                return Err(StoreFault::InvalidFacts);
            }
            let delivery_id = DeliveryId::new(activity_id.as_str()).map_err(|_| StoreFault::InvalidFacts)?;
            if !matches!(facts.claim_delivery(&delivery_id, now).map_err(|_| StoreFault::InvalidFacts)?, DeliveryStart::Claimed(_)) {
                return Err(StoreFault::InvalidFacts);
            }
            Ok(Some(PreparedNodeContinuation { claim, request: execution, workspace }))
        })
    }
}

use crate::{
    Delivery, DeliveryId, DeliveryPhase, EvidenceRecord, GraphRunId, GraphRunLifecycleState,
    OrganizationFacts, OrganizationStore, RoleSessionIdentityResolver, RunCommand, StoreFault,
    TeamMcpInvocation, TeamToolBinding, TeamToolScope,
    run::{
        approval::{HumanDecisionCommand, HumanDecisionOutcome},
        event::OpaqueId,
    },
};

pub(crate) enum BoundTeamMcpMutation {
    NodeEvent {
        command: RunCommand,
        event: crate::TeamNodeEvent,
    },
    Approval(HumanDecisionCommand),
    Decision(crate::TeamDecisionCommand),
    Evidence(EvidenceRecord),
}

impl BoundTeamMcpMutation {
    pub(crate) fn run_id(&self) -> &str {
        match self {
            Self::NodeEvent { command, .. } => command.run_id().as_str(),
            Self::Approval(command) => command.run_id().as_str(),
            Self::Decision(command) => command.run_id(),
            Self::Evidence(record) => record.run_id(),
        }
    }
}

pub(crate) enum BoundTeamMcpOutcome {
    NodeEvent(Result<crate::TeamNodeEventOutcome, StoreFault>),
    Approval(Result<HumanDecisionOutcome, StoreFault>),
    Decision(Result<crate::TeamDecisionReceipt, StoreFault>),
    Evidence(Result<crate::RecordOutcome, StoreFault>),
}

impl BoundTeamMcpOutcome {
    pub(crate) fn wake_reason(&self) -> Option<crate::run::event::TeamRunWakeReason> {
        use crate::{TeamNodeEventOutcome, run::event::TeamRunWakeReason};
        match self {
            Self::NodeEvent(Ok(
                TeamNodeEventOutcome::Progressed
                | TeamNodeEventOutcome::WaitingForInput
                | TeamNodeEventOutcome::ApprovalRequested,
            )) => Some(TeamRunWakeReason::NodeEventRecorded),
            Self::Approval(Ok(_)) => Some(TeamRunWakeReason::ApprovalResolved),
            Self::Decision(Ok(_)) => Some(TeamRunWakeReason::DecisionSubmitted),
            _ => None,
        }
    }
}

impl OrganizationStore {
    pub(crate) fn validate_team_mcp_invocation(
        &mut self,
        invocation: &TeamMcpInvocation,
        resolver: &dyn RoleSessionIdentityResolver,
    ) -> Result<(), StoreFault> {
        self.read_locked(|facts| {
            let binding = &invocation.binding;
            if [
                &binding.request_id,
                &invocation.session_key,
                &invocation.session_id,
                &invocation.native_run_id,
                &invocation.tool_call_id,
            ]
            .iter()
            .any(|value| value.trim().is_empty())
            {
                return Err(StoreFault::InvalidFacts);
            }
            let run_id = GraphRunId::new(&binding.run_id);
            let run = facts.run(&run_id).ok_or(StoreFault::InvalidFacts)?;
            let team = facts
                .team(run.team())
                .filter(|team| !team.tombstoned())
                .ok_or(StoreFault::InvalidFacts)?;
            if run.team().as_str() != binding.team_id
                || matches!(
                    run.lifecycle().state(),
                    GraphRunLifecycleState::Tombstoned { .. }
                )
            {
                return Err(StoreFault::InvalidFacts);
            }
            let receipt = run
                .runtime()
                .into_iter()
                .flat_map(|runtime| runtime.bindings())
                .find(|receipt| {
                    receipt.team().as_str() == binding.team_id
                        && receipt.team_run().as_str() == binding.run_id
                        && receipt.role().as_str() == binding.role_id
                        && receipt.session_ref().as_str() == binding.session_ref
                        && receipt.endpoint().as_str() == binding.endpoint
                        && receipt.agent().as_str() == binding.agent_id
                        && receipt.endpoint_session_id().as_str() == binding.endpoint_session_id
                })
                .ok_or(StoreFault::InvalidFacts)?;
            let endpoint = runtime_directory::endpoint_from_reference(receipt.endpoint().as_str())
                .ok_or(StoreFault::InvalidFacts)?;
            if resolver.session_key(receipt).as_deref() != Some(invocation.session_key.as_str())
                || endpoint.runtime_adapter_id() == "matcha-agent"
                    && invocation.session_id != receipt.endpoint_session_id().as_str()
            {
                return Err(StoreFault::InvalidFacts);
            }
            match &binding.scope {
                TeamToolScope::Observation => {}
                TeamToolScope::Design { .. } => {
                    if !team.definition().roles().iter().any(|role| {
                        role.role_id() == receipt.role() && role.kind() == crate::RoleKind::Leader
                    }) {
                        return Err(StoreFault::InvalidFacts);
                    }
                }
                TeamToolScope::Node { .. } => {
                    let delivery = bound_execution_run(facts, binding)?;
                    // OpenClaw receipts name the admitted input; queued/recovered attempts have their own run IDs.
                    let native_receipt = if endpoint.runtime_adapter_id() == "openclaw" {
                        binding.request_id.as_str()
                    } else {
                        invocation.native_run_id.as_str()
                    };
                    if let DeliveryPhase::Delivered {
                        native_correlation: Some(correlation),
                        ..
                    } = delivery.phase()
                        && (correlation.endpoint_session_id() != receipt.endpoint_session_id()
                            || correlation.native_run_receipt().as_str() != native_receipt)
                    {
                        return Err(StoreFault::InvalidFacts);
                    }
                }
            }
            Ok(())
        })
    }

    pub(crate) fn bound_team_mcp_mutation(
        &mut self,
        binding: &TeamToolBinding,
        mutation: BoundTeamMcpMutation,
    ) -> BoundTeamMcpOutcome {
        match mutation {
            BoundTeamMcpMutation::NodeEvent { command, event } => {
                BoundTeamMcpOutcome::NodeEvent(self.transact(|facts| {
                    bound_mutation_fence(facts, binding)?;
                    facts
                        .team_node_event(command, event)
                        .map_err(StoreFault::EventLedger)
                }))
            }
            BoundTeamMcpMutation::Evidence(record) => {
                BoundTeamMcpOutcome::Evidence(self.transact(|facts| {
                    bound_mutation_fence(facts, binding)?;
                    facts.record_evidence(record).map_err(StoreFault::Evidence)
                }))
            }
            BoundTeamMcpMutation::Approval(command) => {
                BoundTeamMcpOutcome::Approval(self.transact(|facts| {
                    bound_mutation_fence(facts, binding)?;
                    let resolved_at = facts
                        .approvals_for_run(command.run_id().as_str())
                        .find(|approval| approval.facts().approval_id == command.approval_id())
                        .and_then(|approval| {
                            approval.resolution_for_idempotency(command.idempotency_key())
                        })
                        .map_or(command.resolved_at(), |receipt| receipt.resolved_at);
                    let command = HumanDecisionCommand::new(
                        command.run_id().clone(),
                        OpaqueId::try_new(command.approval_id())
                            .map_err(|_| StoreFault::InvalidFacts)?,
                        command.decision(),
                        command.note().map(str::to_owned),
                        OpaqueId::try_new(command.idempotency_key())
                            .map_err(|_| StoreFault::InvalidFacts)?,
                        resolved_at,
                    )
                    .map_err(|_| StoreFault::InvalidFacts)?;
                    facts
                        .resolve_human_decision(command)
                        .map_err(|_| StoreFault::InvalidFacts)
                }))
            }
            BoundTeamMcpMutation::Decision(command) => {
                BoundTeamMcpOutcome::Decision(self.transact(|facts| {
                    bound_mutation_fence(facts, binding)?;
                    let created_at = facts
                        .decision(command.run_id(), command.idempotency_key())
                        .map_or(command.created_at(), |receipt| receipt.created_at());
                    let command = crate::TeamDecisionCommand::try_new(
                        command.decision_id(),
                        command.run_id(),
                        command.stage_id(),
                        command.decision(),
                        command.note().map(str::to_owned),
                        command.idempotency_key(),
                        created_at,
                    )
                    .map_err(|_| StoreFault::InvalidFacts)?;
                    if facts
                        .decision_ledger()
                        .event(command.decision_id())
                        .is_some_and(|event| event.run_id() != command.run_id())
                    {
                        return Err(StoreFault::InvalidFacts);
                    }
                    facts
                        .record_decision(command)
                        .map_err(|_| StoreFault::InvalidFacts)
                }))
            }
        }
    }
}

fn bound_execution_run<'a>(
    facts: &'a OrganizationFacts,
    binding: &TeamToolBinding,
) -> Result<&'a Delivery, StoreFault> {
    let TeamToolScope::Node {
        node_id,
        node_execution_id,
        delivery_id,
    } = &binding.scope
    else {
        return Err(StoreFault::InvalidFacts);
    };
    let scope = super::TeamRunExecutionScope::try_new(
        binding.team_id.clone(),
        binding.run_id.clone(),
        node_id.clone(),
        node_execution_id.clone(),
    )
    .map_err(|_| StoreFault::InvalidFacts)?;
    let delivery_id = DeliveryId::new(delivery_id).map_err(|_| StoreFault::InvalidFacts)?;
    let (_, delivery) = super::runtime_graph::execution_delivery(facts, &scope, &delivery_id)?;
    let request = delivery.facts();
    if request.role_id != binding.role_id
        || request.session_ref != binding.session_ref
        || request.idempotency_key != binding.request_id
    {
        return Err(StoreFault::InvalidFacts);
    }
    Ok(delivery)
}

fn bound_mutation_fence(
    facts: &OrganizationFacts,
    binding: &TeamToolBinding,
) -> Result<(), StoreFault> {
    match &binding.scope {
        TeamToolScope::Node { .. } => {
            bound_execution_run(facts, binding)?;
        }
        TeamToolScope::Design {
            design_epoch,
            prompt_generation,
        } => {
            crate::application::design::guard(
                facts,
                &crate::TeamId::try_new(&binding.team_id).map_err(|_| StoreFault::InvalidFacts)?,
                &GraphRunId::new(&binding.run_id),
                design_epoch,
                Some(prompt_generation),
            )?;
        }
        TeamToolScope::Observation => {}
    }
    Ok(())
}

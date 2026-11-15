use std::collections::{BTreeMap, BTreeSet};

use sha2::{Digest, Sha256};

use super::{OrganizationFacts, TeamFacts, transaction::{RunHeader, RunUndo}};
use crate::{
    application::team_message::TeamMessageFailure,
    ActivityId, ApprovalSubject, AttemptStatus, DeliveryId, DeliveryPhase, GraphRunFacts,
    RunStartGate, TeamId,
    run::{
        approval::ApprovalResolutionCause,
        delivery::TerminalObservationResolution,
        event::{CommandPayload, DesignInvalidation, GraphPatchOperation, OpaqueId, OrganizationChange, RunListInvalidation, RunProjectionInvalidation},
        lifecycle::GraphRunLifecycleState,
        public_projection::is_public_review_attempt,
    },
    store::schema::{RecordChange, RecordKey, RecordKind},
};

impl OrganizationFacts {
    pub(in crate::store) fn projection_invalidations(&self, written: &[RecordChange]) -> Vec<OrganizationChange> {
        if written.is_empty() { return Vec::new(); }
        let mut runs = BTreeMap::<&str, Vec<&RecordKey>>::new();
        let mut teams = BTreeMap::<&str, (bool, bool)>::new();
        for change in written {
            let (key, run_id) = match change {
                RecordChange::Put(row) => (&row.key, row.run_id.as_deref()),
                RecordChange::Delete(key) => (key, match key.kind {
                    RecordKind::RunHeader | RecordKind::GraphDefinition | RecordKind::NodePosition
                    | RecordKind::Attempt | RecordKind::ReadyQueue | RecordKind::Event => Some(&*key.scope),
                    // Other Run-dependent deletions occur in the same transaction as its RunHeader.
                    _ => None,
                }),
            };
            match key.kind {
                RecordKind::Team => {
                    let old = self.journal.teams.get(&key.id).and_then(Option::as_ref);
                    let current = self.teams.get(&key.id);
                    let dropped = old.is_some_and(|team| !team.tombstoned())
                        && current.is_none_or(|team| team.tombstoned());
                    let revised = old.zip(current).is_some_and(|(old, current)|
                        !current.tombstoned() && old.revision() != current.revision());
                    if dropped || revised {
                        let impact = teams.entry(&key.id).or_default();
                        impact.0 = true;
                        impact.1 |= dropped;
                    }
                }
                RecordKind::Materialization => {
                    let available = |groups: Option<&crate::team::lifecycle::TeamMaterializationGroups>| {
                        groups.is_some_and(|groups| groups.retained_receipts().is_some())
                    };
                    if available(self.journal.materializations.get(&key.id).and_then(Option::as_ref))
                        != available(self.materializations.get(&key.id)) && self.teams.contains_key(&key.id)
                    {
                        teams.entry(&key.id).or_default().1 = true;
                    }
                }
                RecordKind::RunHeader | RecordKind::GraphDefinition | RecordKind::NodePosition
                | RecordKind::Attempt | RecordKind::ReadyQueue | RecordKind::Activity | RecordKind::Delivery
                | RecordKind::Approval | RecordKind::ApprovalResolution | RecordKind::Event
                | RecordKind::Evidence | RecordKind::Artifact | RecordKind::Decision => {
                    if let Some(run_id) = run_id { runs.entry(run_id).or_default().push(key); }
                }
                _ => {}
            }
        }

        let mut notifications = Vec::with_capacity(teams.len() + runs.len());
        for (team_id, (list, snapshot)) in teams {
            let team_id = TeamId::try_new(team_id).expect("committed Team identifier");
            notifications.push(OrganizationChange::Team { team_id, list, snapshot });
        }
        for (run_id, records) in runs {
            let kinds: BTreeSet<_> = records.iter().map(|record| record.kind).collect();
            let mut projections = RunProjectionInvalidation::default();
            let Some(run) = self.runs.get(run_id) else {
                if let Some(RunUndo::Removed(run)) = self.journal.runs.get(run_id) {
                    notifications.push(run_change(run, RunProjectionInvalidation {
                        list: RunListInvalidation::Unavailable, ..Default::default()
                    }, None));
                }
                continue;
            };
            if self.teams.get(run.team().as_str()).is_some_and(TeamFacts::tombstoned) { continue; }
            if kinds.contains(&RecordKind::RunHeader) && matches!(run.lifecycle().state(), GraphRunLifecycleState::Tombstoned { .. }) {
                if self.journal.runs.get(run_id).is_some_and(|undo| matches!(undo, RunUndo::Updated(old)
                    if !matches!(old.lifecycle.state(), GraphRunLifecycleState::Tombstoned { .. })))
                {
                    notifications.push(run_change(run, RunProjectionInvalidation {
                        list: RunListInvalidation::Unavailable, ..Default::default()
                    }, None));
                }
                continue;
            }
            let graph = run.graph();
            // A Run change can point to only one operation in this transaction.
            let mut correlation = Ok(None);
            let mut correlate = |operation: &str, parts: &[&str]| {
                if !matches!(correlation, Ok(None)) {
                    correlation = Err(());
                    return;
                }
                let mut digest = Sha256::new();
                for part in parts { digest.update(part.as_bytes()); }
                let key = OpaqueId::try_new(format!("{operation}:{:x}", digest.finalize()))
                    .expect("bounded projection idempotency key");
                correlation = Ok(Some(key));
            };
            let mut layout_only = false;
            if kinds.contains(&RecordKind::Event)
                && let Ok(id) = OpaqueId::try_new(run_id)
            {
                let writes = self.events.new_commands(&id).iter().filter_map(|record| {
                    if !record.is_accepted() { return None; }
                    let layout = match record.command().payload() {
                        CommandPayload::GraphPatch(patch) => patch.operations().iter()
                            .all(|operation| matches!(operation, GraphPatchOperation::SetNodePosition { .. })),
                        CommandPayload::GraphReplace(_) | CommandPayload::ReworkContinue { .. } => false,
                        _ => return None,
                    };
                    Some((record.idempotency_key(), layout))
                });
                for (index, (key, layout)) in writes.take(2).enumerate() {
                    layout_only = index == 0 && layout;
                    correlate("graph", &[key.as_str()]);
                }
            }
            // Layout updates neither the execution UI nor the sidebar. Public explicit Run
            // reads still expose their original graph and event cursor.
            if layout_only && kinds.iter().all(|kind| matches!(kind, RecordKind::NodePosition | RecordKind::Event)) {
                if kinds.contains(&RecordKind::NodePosition) {
                    projections.design = DesignInvalidation::Workspace;
                    notifications.push(run_change(run, projections, correlation.ok().flatten()));
                }
                continue;
            }
            if kinds.contains(&RecordKind::RunHeader) {
                match self.journal.runs.get(run_id) {
                    Some(RunUndo::Inserted) => {
                        projections.list = RunListInvalidation::Changed;
                        projections.design = DesignInvalidation::All;
                        projections.snapshot = true;
                    }
                    Some(RunUndo::Updated(old)) => {
                        header_invalidation(run, old, &mut projections);
                        if let (
                            GraphRunLifecycleState::Cancelling { .. } | GraphRunLifecycleState::OutcomeUnknown { .. },
                            GraphRunLifecycleState::Cancelled { idempotency_key, .. },
                        ) = (old.lifecycle.state(), run.lifecycle().state()) {
                            correlate("cancelled", &[idempotency_key.as_str()]);
                        }
                    }
                    _ => {}
                }
            }
            if kinds.contains(&RecordKind::GraphDefinition) {
                if projections.design != DesignInvalidation::All {
                    projections.design = if matches!(run.start_gate(), RunStartGate::Started) {
                        DesignInvalidation::Workspace
                    } else {
                        DesignInvalidation::All
                    };
                }
                projections.snapshot = true;
            }
            if projections.design == DesignInvalidation::None && kinds.contains(&RecordKind::NodePosition) {
                projections.design = DesignInvalidation::Workspace;
            }
            if kinds.contains(&RecordKind::ReadyQueue) || kinds.contains(&RecordKind::Attempt) {
                // Aggregate status depends on the ready queue and historical End attempts too.
                projections.list = RunListInvalidation::Changed;
                if projections.design == DesignInvalidation::None { projections.design = DesignInvalidation::Workspace; }
                projections.snapshot = true;
            }
            if kinds.contains(&RecordKind::Attempt) {
                projections.reviews |= graph.changes().is_some_and(|changes| {
                    changes.attempts.iter().any(|(node, number)| {
                        let current = graph.executions().get(node)
                            .and_then(|history| history.attempts().get(*number as usize - 1));
                        let previous = graph.previous_attempt(node, *number);
                        current.is_some_and(is_public_review_attempt)
                            || previous.is_some_and(is_public_review_attempt)
                            // Appending another attempt changes the preceding review's currentAttempt.
                            || previous.is_none() && *number > 1
                                && graph.previous_attempt(node, *number - 1).is_some_and(is_public_review_attempt)
                    }) || graph.removed_attempts().any(is_public_review_attempt)
                });
            }
            for record in records {
                match record.kind {
                    RecordKind::Activity => {
                        let id = ActivityId::new(&record.id).expect("committed activity identifier");
                        let activity = self.activities.activity(&id).expect("committed activity");
                        if activity.facts().continuation_of.is_some() {
                            projections.snapshot = true;
                            if self.activities.previous(&id).is_none() && projections.design == DesignInvalidation::None {
                                projections.design = DesignInvalidation::Workspace;
                            }
                        }
                    }
                    RecordKind::Delivery => {
                        projections.snapshot = true;
                        let id = DeliveryId::new(&record.id).expect("committed delivery identifier");
                        let previous = self.deliveries.previous(&id);
                        let current = self.deliveries.delivery(&id).expect("committed delivery");
                        let resolution_affects_design = |delivery: Option<&crate::Delivery>| {
                            delivery.is_some_and(|delivery| matches!(delivery.phase(),
                                DeliveryPhase::TerminalObserved { observation }
                                    if matches!(observation.resolution(),
                                        TerminalObservationResolution::NeedsHuman { reason: Some(_), .. })
                                        || observation.output().is_none()
                                            && matches!(observation.resolution(), TerminalObservationResolution::GraphResolved(result)
                                                if result.outcome() == crate::AuthorizedGraphOutcome::Failed)))
                        };
                        if (resolution_affects_design(previous) || resolution_affects_design(Some(current)))
                            && projections.design == DesignInvalidation::None
                        {
                            projections.design = DesignInvalidation::Workspace;
                        }
                        if !projections.reviews
                            && let DeliveryPhase::TerminalObserved { observation } = current.phase()
                            && matches!(observation.resolution(), TerminalObservationResolution::GraphResolved(_))
                        {
                            let node = crate::NodeId::new(observation.node_id());
                            projections.reviews |= graph.executions().get(&node).is_some_and(|history| {
                                history.attempts().iter().any(|attempt| attempt.fence() == observation.fence() && is_public_review_attempt(attempt))
                            });
                        }
                    }
                    RecordKind::Approval | RecordKind::ApprovalResolution => {
                        projections.snapshot = true;
                        let approval = self.approvals.get(&record.scope).expect("committed approval");
                        if record.kind == RecordKind::ApprovalResolution {
                            let ordinal = record.id.parse::<usize>().expect("committed approval resolution ordinal");
                            let resolution = &approval.resolutions()[ordinal];
                            if resolution.cause == ApprovalResolutionCause::HumanDecision {
                                correlate("approval", &[
                                    record.scope.as_str(), "\0", resolution.idempotency_key.as_str(),
                                ]);
                            }
                        }
                        if projections.design == DesignInvalidation::None
                            && matches!(&approval.facts().subject, ApprovalSubject::WorkNode { node_id }
                                if graph.current_attempt(&crate::NodeId::new(node_id)).is_some_and(|attempt| attempt.status() == AttemptStatus::Waiting))
                        {
                            projections.design = DesignInvalidation::Workspace;
                        }
                    }
                    RecordKind::Evidence => {
                        projections.snapshot = true;
                        if projections.design == DesignInvalidation::None && record.id.starts_with(TeamMessageFailure::EVIDENCE_PREFIX) {
                            projections.design = DesignInvalidation::Workspace;
                        }
                    }
                    RecordKind::Artifact | RecordKind::Decision | RecordKind::Event => projections.snapshot = true,
                    _ => {}
                }
            }
            if projections != RunProjectionInvalidation::default() {
                notifications.push(run_change(run, projections, correlation.ok().flatten()));
            }
        }
        notifications
    }
}

fn header_invalidation(run: &GraphRunFacts, old: &RunHeader, impact: &mut RunProjectionInvalidation) {
    let lifecycle = std::mem::discriminant(run.lifecycle().state()) != std::mem::discriminant(old.lifecycle.state());
    let roles = run.runtime() != old.runtime.as_ref();
    let workspace = run.workspace() != old.workspace.as_ref();
    let gate = match (run.start_gate(), &old.start_gate) {
        (RunStartGate::Designing { design_epoch: current, .. }, RunStartGate::Designing { design_epoch: previous, .. }) => current != previous,
        (current, previous) => std::mem::discriminant(current) != std::mem::discriminant(previous),
    };
    let rework = run.graph().rework_projection_changed();
    let retired = run.retired_executions() != &old.retired_executions;
    if lifecycle || roles || workspace || rework {
        impact.list = RunListInvalidation::Changed;
    }
    impact.snapshot |= lifecycle || roles || workspace || gate || rework || retired
        || run.frozen_team_revision() != old.revision;
    if gate || roles || workspace {
        impact.design = DesignInvalidation::All;
    } else if lifecycle || rework || retired {
        impact.design = DesignInvalidation::Workspace;
    }
    impact.reviews |= retired;
}

fn run_change(run: &GraphRunFacts, projections: RunProjectionInvalidation, idempotency_key: Option<OpaqueId>) -> OrganizationChange {
    OrganizationChange::Run {
        team_id: Some(run.team().clone()),
        run_id: run.run_id().clone(),
        projections,
        idempotency_key,
    }
}

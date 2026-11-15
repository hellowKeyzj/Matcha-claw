use super::{
    GraphCallStatus, GraphSummary, OrganizationCallDetail, OrganizationCallOutcome as Outcome,
};
use crate::{
    application::{task_board::MutationResult, team_runtime::TeamRuntimeStatus},
    owner::team_run::{
        ManualTeamCreateOutcome, TeamDeleteOutcome, TeamMaterializationCommandOutcome,
        TeamNodeTerminalResult, TeamRunCommandOutcome, TeamRunTriggerOutcome,
    },
    package::{
        TeamSkillDependencyPlanResult, TeamSkillPackageValidation, TeamSkillSelectionError,
        TeamSkillSelectionId,
    },
    run::{
        approval::HumanDecisionOutcome,
        public_projection::{TeamPublicQueryOutcome, TeamRunPublicSnapshotQueryOutcome},
        scheduler::NodePromptRetryDueQueryOutcome,
        task_board::TaskBoardFacts,
    },
};

pub(crate) trait AuditOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail);
}

trait AuditFailure {
    fn outcome(&self) -> Outcome;
}

impl AuditFailure for crate::StoreFault {
    fn outcome(&self) -> Outcome {
        use crate::StoreFault::*;
        match self {
            CommitOutcomeUnknown(_) | RecoveryRequired => Outcome::OutcomeUnknown,
            InvalidFacts
            | Design(_)
            | GraphPatchInput(_)
            | RuntimeReceipt(_)
            | Evidence(_)
            | ActivityTransition(_)
            | DeliveryRequest(_)
            | DeliveryReceipt(_)
            | TriggerFire(_)
            | TerminalObservation(_)
            | NativeRunOutputResolution(_)
            | AuthorizedGraphResolution(_)
            | AgentNodeEventResolution(_)
            | GraphPatch(_)
            | EventLedger(_)
            | ControlNodeResolution(_) => Outcome::Rejected,
            _ => Outcome::Unavailable,
        }
    }
}

impl AuditFailure for crate::application::task_board::MutationError {
    fn outcome(&self) -> Outcome {
        match self {
            Self::Rejected => Outcome::Rejected,
            Self::Store(error) => error.outcome(),
        }
    }
}

impl AuditFailure for crate::TeamPromptSettingsError {
    fn outcome(&self) -> Outcome {
        match self {
            Self::Invalid(_) | Self::Conflict => Outcome::Rejected,
            Self::Store(error) => error.outcome(),
            Self::Unavailable => Outcome::Unavailable,
        }
    }
}

impl AuditOutcome for crate::prompts::TeamPromptSettings {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(Outcome::Read);
    }
}

impl AuditFailure for TeamRuntimeStatus {
    fn outcome(&self) -> Outcome {
        match self {
            Self::Rejected => Outcome::Rejected,
            Self::Unavailable => Outcome::Unavailable,
            Self::OutcomeUnknown => Outcome::OutcomeUnknown,
        }
    }
}

impl AuditOutcome for Result<crate::RoleSessionReceipt, crate::application::team_runtime::RoleSessionCreateError> {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        use crate::application::team_runtime::RoleSessionCreateError;
        match self {
            Ok(binding) => role_session_created(binding, detail),
            Err(RoleSessionCreateError::Store(error)) => detail.set_outcome(error.outcome()),
            Err(RoleSessionCreateError::Runtime(status)) => status.summarize(detail),
        }
    }
}

fn role_session_created(binding: &crate::RoleSessionReceipt, detail: &mut OrganizationCallDetail) {
    detail.team_reference(binding.team().as_str());
    detail.run_reference(binding.team_run().as_str());
    detail.role_session = Some(super::RoleSessionSummary {
        role_id: binding.role().as_str().to_owned(),
        session_ref: binding.session_ref().as_str().to_owned(),
    });
    detail.set_outcome(Outcome::Created);
}

impl AuditOutcome for TeamRuntimeStatus {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(self.outcome());
    }
}

impl AuditFailure for crate::task_execution::TaskExecutionReceipt {
    fn outcome(&self) -> Outcome {
        use crate::task_execution::TaskExecutionState;
        match &self.state {
            TaskExecutionState::Rejected(_) => Outcome::Rejected,
            TaskExecutionState::Unknown => Outcome::OutcomeUnknown,
            TaskExecutionState::Unavailable => Outcome::Unavailable,
            TaskExecutionState::Pending
            | TaskExecutionState::Accepted
            | TaskExecutionState::Terminal => Outcome::Read,
        }
    }
}

impl AuditOutcome for crate::task_execution::TaskExecutionReceipt {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.team_reference(self.identity.selection.team_id.as_str());
        detail.run_reference(self.identity.run_id.as_str());
        detail.set_outcome(self.outcome());
    }
}

impl AuditOutcome
    for (
        crate::task_execution::TaskExecutionReceipt,
        Vec<crate::ActivityExecutionRequest>,
    )
{
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        self.0.summarize(detail);
    }
}

impl AuditFailure for TeamSkillSelectionError {
    fn outcome(&self) -> Outcome {
        match self {
            Self::InvalidSelection => Outcome::Rejected,
            Self::Unavailable => Outcome::Unavailable,
        }
    }
}

impl<T: AuditOutcome, E: AuditFailure> AuditOutcome for Result<T, E> {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        match self {
            Ok(value) => value.summarize(detail),
            Err(error) => detail.set_outcome(error.outcome()),
        }
    }
}

impl<T: AuditOutcome> AuditOutcome for (T, Option<crate::TeamCreationFailure>) {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        self.0.summarize(detail);
        if let Some(failure) = self.1 { detail.record_creation_failure(failure); }
    }
}

impl<T: AuditOutcome, P> AuditOutcome for (T, Option<crate::TeamCreationFailure>, Option<P>) {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        self.0.summarize(detail);
        if let Some(failure) = self.1 { detail.record_creation_failure(failure); }
    }
}

impl<T: AuditOutcome> AuditOutcome for Option<T> {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        match self {
            Some(value) => value.summarize(detail),
            None => detail.set_outcome(Outcome::Unavailable),
        }
    }
}

impl<T: AuditOutcome> AuditOutcome for Vec<T> {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(Outcome::Read);
        for value in self {
            value.summarize(detail);
        }
    }
}

impl OrganizationCallDetail {
    fn set_outcome(&mut self, outcome: Outcome) {
        if matches!(self.outcome, Some(Outcome::OutcomeUnknown)) {
            return;
        }
        if matches!(self.outcome, Some(Outcome::Unavailable | Outcome::Rejected))
            && !matches!(outcome, Outcome::OutcomeUnknown)
        {
            return;
        }
        if !matches!(outcome, Outcome::Read) || self.outcome.is_none() {
            self.outcome = Some(outcome);
        }
    }
}

impl AuditOutcome for TeamSkillSelectionId {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(Outcome::CommandCommitted);
    }
}

impl AuditOutcome for TeamSkillPackageValidation {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Valid { .. } => Outcome::Read,
            Self::Invalid => Outcome::Rejected,
            Self::Unavailable => Outcome::Unavailable,
        });
    }
}

impl AuditOutcome for crate::package::TeamSkillPackageInspection {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Available { .. } => Outcome::Read,
            Self::InvalidPackage => Outcome::Rejected,
            Self::PackageUnavailable | Self::DependenciesUnavailable => Outcome::Unavailable,
        });
    }
}

impl AuditOutcome for TeamSkillDependencyPlanResult {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Available { .. } => Outcome::Read,
            Self::Invalid => Outcome::Rejected,
            Self::Unavailable => Outcome::Unavailable,
        });
    }
}

impl AuditOutcome for TeamMaterializationCommandOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        let outcome = match self {
            Self::Materialized { team_id, .. } => {
                detail.team_reference(team_id.as_str());
                Outcome::Materialized
            }
            Self::OutcomeUnknown => Outcome::OutcomeUnknown,
            Self::Rejected => Outcome::Rejected,
            Self::Unavailable => Outcome::Unavailable,
        };
        detail.set_outcome(outcome);
    }
}

impl AuditOutcome for ManualTeamCreateOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        match self {
            Self::Created(value) => value.summarize(detail),
            Self::Rejected => detail.set_outcome(Outcome::Rejected),
            Self::OutcomeUnknown => detail.set_outcome(Outcome::OutcomeUnknown),
            Self::Unavailable => detail.set_outcome(Outcome::Unavailable),
        }
    }
}

impl AuditOutcome for TeamDeleteOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Deleted => Outcome::Tombstoned,
            Self::OutcomeUnknown => Outcome::OutcomeUnknown,
        });
    }
}

impl AuditOutcome for crate::CreateGraphRunOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        let outcome = match self {
            Self::Created(run_id) | Self::Replayed(run_id) => {
                detail.run_reference(run_id.as_str());
                Outcome::Created
            }
            Self::ConflictingIdempotency | Self::ExistingRun => Outcome::Rejected,
        };
        detail.set_outcome(outcome);
    }
}

impl AuditOutcome for crate::BeginCancellationOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Started(_) | Self::Replayed(_) => Outcome::Cancelling,
            Self::AlreadyCancelled => Outcome::Cancelled,
            Self::OutcomeUnknown => Outcome::OutcomeUnknown,
            Self::Tombstoned => Outcome::Tombstoned,
        });
    }
}

impl AuditOutcome for crate::TombstoneOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Tombstoned | Self::Replayed => Outcome::Tombstoned,
            Self::CancellationRequired(_) => Outcome::Cancelling,
            Self::OutcomeUnknown => Outcome::OutcomeUnknown,
        });
    }
}

impl AuditOutcome for crate::GraphRunPurgeOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Purged | Self::Replayed => Outcome::Purged,
            Self::Rejected(_) => Outcome::Rejected,
            Self::OutcomeUnknown(_) => Outcome::OutcomeUnknown,
        });
    }
}

impl AuditOutcome for TeamRunCommandOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        let outcome = match self {
            Self::Available(projection) => {
                detail.team_reference(projection.team().as_str());
                detail.run_reference(projection.run().as_str());
                Outcome::CommandCommitted
            }
            Self::Unavailable => Outcome::Unavailable,
            Self::OutcomeUnknown => Outcome::OutcomeUnknown,
        };
        detail.set_outcome(outcome);
    }
}

impl AuditOutcome for TeamRunTriggerOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        if matches!(
            self.registration(),
            crate::TriggerRegistration::ConflictingIdempotencyKey { .. }
        ) {
            detail.set_outcome(Outcome::Rejected);
        } else {
            self.run().summarize(detail);
        }
    }
}

impl AuditOutcome for crate::TeamTriggerFireOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Recorded(_) | Self::Replayed(_) => Outcome::CommandCommitted,
            Self::Conflicting { .. } | Self::NotFound | Self::Busy | Self::Rejected => Outcome::Rejected,
            Self::Unknown => Outcome::OutcomeUnknown,
        });
    }
}

impl AuditOutcome for crate::TeamNodeEventOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Progressed => Outcome::CommandCommitted,
            Self::WaitingForInput => Outcome::WaitingForInput,
            Self::ApprovalRequested => Outcome::ApprovalRequested,
            Self::TerminalReceiptRequired => Outcome::TerminalReceiptRequired,
        });
    }
}

impl AuditOutcome for TeamNodeTerminalResult {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(Outcome::TerminalRecorded);
    }
}

macro_rules! committed {
    ($($ty:ty),+ $(,)?) => { $(impl AuditOutcome for $ty {
        fn summarize(&self, detail: &mut OrganizationCallDetail) { detail.set_outcome(Outcome::CommandCommitted); }
    })+ };
}
committed!(
    HumanDecisionOutcome,
    crate::TeamDecisionReceipt,
    MutationResult
);

impl AuditOutcome for crate::TeamRunListEntry {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(Outcome::Read);
    }
}

impl AuditOutcome for crate::TeamRunQueryOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Available(_) => Outcome::Read,
            Self::Unavailable => Outcome::Unavailable,
            Self::OutcomeUnknown => Outcome::OutcomeUnknown,
        });
    }
}

impl AuditOutcome for crate::TeamRoleSessionQueryOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Available(_) => Outcome::Read,
            Self::Unavailable => Outcome::Unavailable,
            Self::OutcomeUnknown => Outcome::OutcomeUnknown,
        });
    }
}

impl AuditOutcome for crate::TeamGraphContextResult {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Available(_) => Outcome::Read,
            Self::Unavailable => Outcome::Unavailable,
            Self::OutcomeUnknown => Outcome::OutcomeUnknown,
        });
    }
}

fn public_graph(graph: &crate::run::public_projection::TeamPublicGraph) -> GraphSummary {
    use crate::run::public_projection::TeamPublicGraphStatus as Status;
    GraphSummary {
        status: match graph.status() {
            Status::Pending => GraphCallStatus::Pending,
            Status::Ready => GraphCallStatus::Ready,
            Status::Running => GraphCallStatus::Running,
            Status::Waiting => GraphCallStatus::Waiting,
            Status::Completed => GraphCallStatus::Completed,
            Status::Failed => GraphCallStatus::Failed,
            Status::Cancelled => GraphCallStatus::Cancelled,
        },
        nodes: graph.nodes().len() as u64,
        edges: graph.edges().len() as u64,
    }
}

impl AuditOutcome for TeamPublicQueryOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        match self {
            Self::Available(view) => {
                detail.team_reference(view.team_id());
                detail.run_reference(view.run_id());
                detail.graph = Some(public_graph(view.graph()));
                detail.set_outcome(Outcome::Read);
            }
            Self::Unavailable => detail.set_outcome(Outcome::Unavailable),
        }
    }
}

impl AuditOutcome for TeamRunPublicSnapshotQueryOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        match self {
            Self::Available(view) => {
                detail.team_reference(view.run().team_id());
                detail.run_reference(view.run().run_id());
                detail.graph = Some(public_graph(view.graph()));
                detail.set_outcome(Outcome::Read);
            }
            Self::Unavailable(_) => detail.set_outcome(Outcome::Unavailable),
        }
    }
}

impl AuditOutcome for crate::run::public_projection::TeamNodeOutput {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.run_reference(self.run_id());
        detail.set_outcome(Outcome::Read);
    }
}

impl AuditOutcome for crate::run::public_projection::TeamNodeReviewHistoryResult {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        match self {
            Self::List { run_id, .. } | Self::Messages { run_id, .. } => detail.run_reference(run_id),
        }
        detail.set_outcome(Outcome::Read);
    }
}

impl AuditOutcome for crate::TeamRunDiagnosticsQueryOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Available(_) => Outcome::Read,
            Self::Unavailable(_) => Outcome::Unavailable,
        });
    }
}

impl AuditOutcome for crate::run::TeamPendingApprovalsQueryOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Available(_) => Outcome::Read,
            Self::Unavailable => Outcome::Unavailable,
        });
    }
}

impl AuditOutcome for NodePromptRetryDueQueryOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::Available(_) => Outcome::Read,
            Self::Unknown(_) => Outcome::OutcomeUnknown,
            Self::Invalid(_) => Outcome::Rejected,
        });
    }
}

macro_rules! reads {
    ($($ty:ty),+ $(,)?) => { $(impl AuditOutcome for $ty {
        fn summarize(&self, detail: &mut OrganizationCallDetail) { detail.set_outcome(Outcome::Read); }
    })+ };
}
reads!(
    crate::GraphDefinition,
    String,
    TaskBoardFacts,
    crate::RoleSessionReceipt,
    crate::owner::team_run::ArmedTrigger
);

impl AuditOutcome for crate::ResumeOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        detail.set_outcome(match self {
            Self::OutcomeUnknown(_) => Outcome::OutcomeUnknown,
            _ => Outcome::CommandCommitted,
        });
    }
}

impl AuditOutcome for crate::TeamRuntimeControlOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        match self {
            Self::Succeeded(_) => {}
            Self::Unknown(_) => detail.set_outcome(Outcome::OutcomeUnknown),
            Self::InvalidInput(failure) | Self::Failed(_, failure) => {
                detail.set_outcome(Outcome::Rejected);
                if let Some(failure) = failure { detail.record_creation_failure(*failure); }
            }
            Self::Unavailable(failure) => {
                detail.set_outcome(Outcome::Unavailable);
                if let Some(failure) = failure { detail.record_creation_failure(*failure); }
            },
        }
    }
}

impl AuditOutcome for crate::adapters::loopback::graph::Delivery {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        let outcome = match self {
            Self::Exported { run_id, .. } => {
                detail.run_reference(run_id);
                Outcome::Read
            }
            Self::Replaced { run_id } => {
                detail.run_reference(run_id);
                Outcome::CommandCommitted
            }
            Self::Unavailable => Outcome::Unavailable,
            Self::Rejected => Outcome::Rejected,
        };
        detail.set_outcome(outcome);
    }
}

impl AuditOutcome for crate::TeamRuntimeCommandOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        use crate::TeamRuntimeCommandOutcome::*;
        match self {
            Design { read, result } => detail.set_outcome(match result {
                Ok(_) if *read => Outcome::Read,
                Ok(result) if result.get("outcome").and_then(serde_json::Value::as_str) == Some("started") => Outcome::Started,
                Ok(_) => Outcome::CommandCommitted,
                Err(error) => error.outcome(),
            }),
            RoleSessionCreate(value) => match value {
                Ok(binding) => role_session_created(binding, detail),
                Err(error) => detail.set_outcome(error.outcome()),
            },
            PackageValidate(value) => value.summarize(detail),
            PackageInspect(value) => value.summarize(detail),
            DependencyPlan(value) => value.summarize(detail),
            ProvisionAgents(value) => value.summarize(detail),
            Delete(value) => value.summarize(detail),
            RunCreate { result, creation_failure, .. } => {
                result.summarize(detail);
                if let Some(failure) = creation_failure { detail.record_creation_failure(*failure); }
            },
            RunList(value) => value.summarize(detail),
            TriggerList(value) => value.summarize(detail),
            WebhookTriggerFire(value) => value.summarize(detail),
            RunSnapshot { snapshot, creation_failure, .. } => {
                snapshot.summarize(detail);
                if let Some(failure) = creation_failure { detail.record_creation_failure(*failure); }
            }
            RunSnapshotInvalidInput { creation_failure } => {
                detail.set_outcome(Outcome::Rejected);
                if let Some(failure) = creation_failure { detail.record_creation_failure(*failure); }
            },
            NodeOutput(value) => value.summarize(detail),
            NodeReviewHistory(value) => value.summarize(detail),
            GraphSave(value) | GraphPatch(value) | GraphImportYaml(value) => {
                value.summarize(detail)
            }
            GraphContext(value) => value.summarize(detail),
            GraphExportYaml(value) => value.summarize(detail),
            TriggerFire(value) => value.summarize(detail),
            RunStart(result) => detail.set_outcome(match result {
                Ok(()) => Outcome::Started,
                Err(error) => error.outcome(),
            }),
            RunReworkContinue(result) => detail.set_outcome(match result {
                Ok(()) => Outcome::CommandCommitted,
                Err(crate::StoreFault::RuntimeGraph(_) | crate::StoreFault::GraphReduce(_)) => Outcome::Rejected,
                Err(error) => error.outcome(),
            }),
            NodePromptRetryDue(value) => value.summarize(detail),
            NodeEvent(value) => value.summarize(detail),
            RunDiagnostics(value) => value.summarize(detail),
            RunDecisionSubmit(value) => value.summarize(detail),
            Resume { outcomes, runs, .. } => {
                outcomes.summarize(detail);
                runs.summarize(detail);
            }
            ApprovalResolve(value) => value.summarize(detail),
            RunCancel(value) => value.summarize(detail),
            RunDelete(value) => value.summarize(detail),
        }
    }
}

impl AuditOutcome for crate::application::team_runtime::TeamNodeEventCommandOutcome {
    fn summarize(&self, detail: &mut OrganizationCallDetail) {
        match self {
            Self::NonTerminal(value) => value.summarize(detail),
            Self::Terminal(value) => value.summarize(detail),
        }
    }
}

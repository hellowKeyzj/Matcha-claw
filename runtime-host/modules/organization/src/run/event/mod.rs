mod ledger;
mod model;

pub use ledger::{
    CommandReceipt, EventLedger, EventLedgerSnapshot, RecordCommandError, RestoreEventLedgerError,
};
pub(crate) use model::TeamEventDurableInput;
pub use model::{
    ApprovalAction, ApprovalCommand, CommandPayload, CommandRecord, CommandRejection,
    CommandStatus, CommandType, GraphEdgeAction, GraphNodeKind, GraphPatch, GraphPatchOperation,
    InvalidEventInput, MetadataValue, NodeEventKind, NodeProgressCommand, OpaqueId, RunCommand,
    TeamEvent, TeamEventPayload, TeamEventType,
};

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum DesignInvalidation {
    #[default]
    None,
    Workspace,
    All,
}

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum RunListInvalidation {
    #[default]
    None,
    Changed,
    Unavailable,
}

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub struct RunProjectionInvalidation {
    pub list: RunListInvalidation,
    pub design: DesignInvalidation,
    pub snapshot: bool,
    pub reviews: bool,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum OrganizationChange {
    Run {
        team_id: Option<organization::TeamId>,
        run_id: organization::GraphRunId,
        projections: RunProjectionInvalidation,
        idempotency_key: Option<OpaqueId>,
    },
    Team {
        team_id: organization::TeamId,
        list: bool,
        snapshot: bool,
    },
    Resync,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TeamRunWake {
    reason: TeamRunWakeReason,
    run_id: Option<organization::GraphRunId>,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum TeamRunWakeReason {
    GraphChanged,
    StartGateChanged,
    TerminalSettled,
    RepairRejected,
    NativeRunSettled,
    TriggerFired,
    RunStarted,
    RunCancelled,
    NodeEventRecorded,
    ApprovalResolved,
    DecisionSubmitted,
    SchedulerObservationChanged,
}

impl TeamRunWake {
    pub fn new(reason: TeamRunWakeReason, run_id: Option<organization::GraphRunId>) -> Self {
        Self { reason, run_id }
    }

    pub fn reason(&self) -> TeamRunWakeReason {
        self.reason
    }

    pub fn run_id(&self) -> Option<&organization::GraphRunId> {
        self.run_id.as_ref()
    }
}

#[cfg(test)]
mod tests;

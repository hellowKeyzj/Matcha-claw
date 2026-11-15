use std::{fmt, io};

use crate::{
    ActivityTransitionError, AgentNodeEventResolutionError, AuthorizedGraphResolutionError,
    ControlNodeResolutionError, DeliveryReceiptError, DeliveryRequestError,
    NativeRunOutputResolutionError, TerminalObservationError, TriggerFireError,
};

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DesignError {
    UnknownRun,
    TeamMismatch,
    NotDesigning,
    RunInactive,
    StaleEpoch,
    StaleGeneration,
    StaleGraphVersion,
    UnknownTeam,
    MissingStartOrEnd,
    IncompletePath(crate::NodeId),
    MissingAssignment(crate::NodeId),
    EmptyPrompt(crate::NodeId),
    UnknownRole(crate::NodeId),
    SessionBindingMismatch(crate::NodeId),
    SessionBindingAmbiguous(crate::NodeId),
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum RuntimeGraphError {
    UnknownRun,
    TeamMismatch,
    RunInactive,
    ExecutionInactive,
    StaleGraphVersion,
    UnknownNode(crate::NodeId),
    InvalidNode(crate::NodeId),
    EmptyPrompt(crate::NodeId),
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SchemaUpgradeStage {
    Preflight,
    Backup,
    Write,
    Verification,
}

impl SchemaUpgradeStage {
    pub(super) fn failure(self, cause: StoreFault) -> StoreFault {
        StoreFault::SchemaUpgrade { stage: self, cause: Box::new(cause) }
    }
}

impl fmt::Display for SchemaUpgradeStage {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::Preflight => "preflight",
            Self::Backup => "backup",
            Self::Write => "write",
            Self::Verification => "verification",
        })
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum StoreFault {
    WriterBusy,
    Lock(io::ErrorKind),
    Read(io::ErrorKind),
    Recovery(io::ErrorKind),
    Commit(io::ErrorKind),
    CommitOutcomeUnknown(io::ErrorKind),
    RecoveryRequired,
    MigrationRequired,
    SchemaUpgrade {
        stage: SchemaUpgradeStage,
        cause: Box<StoreFault>,
    },
    RecordTooLarge,
    LogFull,
    EpochOverflow,
    CorruptRecord,
    UnsupportedSchemaVersion(u8),
    InvalidFacts,
    Design(DesignError),
    RuntimeGraph(RuntimeGraphError),
    GraphPatchInput(crate::run::event::InvalidEventInput),
    RuntimeReceipt(crate::OrganizationFactsError),
    Evidence(crate::OrganizationFactsError),
    ActivityTransition(ActivityTransitionError),
    DeliveryRequest(DeliveryRequestError),
    DeliveryReceipt(Box<DeliveryReceiptError>),
    TriggerFire(TriggerFireError),
    TerminalObservation(TerminalObservationError),
    NativeRunOutputResolution(NativeRunOutputResolutionError),
    AuthorizedGraphResolution(AuthorizedGraphResolutionError),
    AgentNodeEventResolution(AgentNodeEventResolutionError),
    GraphPatch(crate::GraphPatchError),
    EventLedger(crate::RecordCommandError),
    ControlNodeResolution(ControlNodeResolutionError),
    ControlExecution(crate::run::control::ControlExecutionError),
    ReadySchedule(crate::ReadyScheduleError),
    GraphReduce(crate::ReduceError),
}

impl fmt::Display for StoreFault {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::WriterBusy => formatter.write_str("organization durable facts writer is busy"),
            Self::Lock(kind) => {
                write!(formatter, "organization durable facts writer lock could not be acquired ({kind:?})")
            }
            Self::Read(kind) => write!(formatter, "organization durable facts could not be read ({kind:?})"),
            Self::Recovery(kind) => {
                write!(formatter, "organization durable facts recovery could not complete ({kind:?})")
            }
            Self::Commit(kind) => {
                write!(formatter, "organization durable facts could not be committed ({kind:?})")
            }
            Self::CommitOutcomeUnknown(kind) => write!(
                formatter,
                "organization durable facts commit outcome is unknown ({kind:?}); reopen before retrying",
            ),
            Self::RecoveryRequired => formatter
                .write_str("organization durable facts require reopening before another mutation"),
            Self::MigrationRequired => formatter
                .write_str("organization state requires explicit offline migration before startup"),
            Self::SchemaUpgrade { stage, cause } => write!(
                formatter,
                "organization schema 2 -> 3 upgrade failed at {stage}: {cause}",
            ),
            Self::RecordTooLarge => {
                formatter.write_str("organization durable facts record exceeds the durable limit")
            }
            Self::LogFull => {
                formatter.write_str("organization durable facts log reached its durable limit")
            }
            Self::EpochOverflow => formatter
                .write_str("organization durable facts log cannot advance its commit epoch"),
            Self::CorruptRecord => {
                formatter.write_str("organization durable facts record is corrupt")
            }
            Self::UnsupportedSchemaVersion(_) => formatter
                .write_str("organization durable facts schema requires an explicit upgrade"),
            Self::InvalidFacts => {
                formatter.write_str("organization durable facts violate domain invariants")
            }
            Self::Design(_) => {
                formatter.write_str("organization design request violates design invariants")
            }
            Self::RuntimeGraph(_) => {
                formatter.write_str("organization runtime graph request violates execution invariants")
            }
            Self::GraphPatchInput(_) => {
                formatter.write_str("organization graph patch audit input is invalid")
            }
            Self::RuntimeReceipt(_) => formatter
                .write_str("organization runtime receipt violates TeamRun durable invariants"),
            Self::Evidence(_) => {
                formatter.write_str("organization evidence violates TeamRun durable invariants")
            }
            Self::ActivityTransition(_) => formatter
                .write_str("organization activity transition violates durable claim invariants"),
            Self::DeliveryRequest(_) => {
                formatter.write_str("organization delivery request violates durable invariants")
            }
            Self::DeliveryReceipt(_) => formatter
                .write_str("organization delivery receipt violates durable claim invariants"),
            Self::TriggerFire(_) => {
                formatter.write_str("organization trigger fire violates TeamRun durable invariants")
            }
            Self::TerminalObservation(_) => formatter
                .write_str("organization terminal observation violates TeamRun durable invariants"),
            Self::NativeRunOutputResolution(_) => formatter
                .write_str("organization native run output violates TeamRun durable invariants"),
            Self::AuthorizedGraphResolution(_) => formatter.write_str(
                "organization authorized graph resolution violates TeamRun durable invariants",
            ),
            Self::AgentNodeEventResolution(_) => formatter.write_str(
                "organization agent node event resolution violates TeamRun durable invariants",
            ),
            Self::GraphPatch(_) => {
                formatter.write_str("organization graph patch violates TeamRun durable invariants")
            }
            Self::EventLedger(_) => {
                formatter.write_str("organization TeamRun command violates durable identity fences")
            }
            Self::ControlNodeResolution(_) => formatter.write_str(
                "organization control node resolution violates TeamRun durable invariants",
            ),
            Self::ControlExecution(_) => formatter.write_str("organization control execution could not advance the graph"),
            Self::ReadySchedule(_) => formatter.write_str("organization ready nodes could not be scheduled"),
            Self::GraphReduce(_) => formatter.write_str("organization graph transition could not be applied"),
        }
    }
}

impl std::error::Error for StoreFault {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::SchemaUpgrade { cause, .. } => Some(cause.as_ref()),
            _ => None,
        }
    }
}

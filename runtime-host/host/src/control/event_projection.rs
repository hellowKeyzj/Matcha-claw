use std::time::{SystemTime, UNIX_EPOCH};

use ::cron::{CronExecutionTerminalEvent, CronExecutionTerminalStatus};
use foundation::execution::{
    EventObservation, EventReason, EventStage, ObservationRecord, ObservationSink, TraceContext,
};
use openclaw::session::events::SessionEvent;

use crate::{HostEvent, RuntimeLifecycle, RuntimeState};

use super::{
    CronExecutionId, SafeCronExecutionStatus, SafeEvent, SafeOrganizationChange, SafeRuntimeLifecycle,
};

const OPENCLAW_LIFECYCLE_EVENT: &str = "openclaw.lifecycle";
const OPENCLAW_RUNTIME_EVENT: &str = "openclaw.runtime";
const OPENCLAW_CRON_EXECUTION_EVENT: &str = "openclaw.cron.execution";
const MATCHA_LIFECYCLE_EVENT: &str = "matcha.lifecycle";

pub(crate) fn project_observed(
    event: HostEvent,
    observation: &ObservationSink,
) -> Option<SafeEvent> {
    match event {
        HostEvent::World(world_protocol::events::WorldHint::Changed { world, incarnation, resource, revision }) => project_accepted(
            observation,
            "world.changed",
            SafeEvent::WorldChanged { world, incarnation, resource, revision },
        ),
        HostEvent::World(world_protocol::events::WorldHint::ResyncRequired { world, incarnation }) => project_accepted(
            observation,
            "world.resync-required",
            SafeEvent::WorldResyncRequired { world, incarnation },
        ),
        HostEvent::CallChanged(event) => project_accepted(
            observation,
            "call.changed",
            SafeEvent::CallChanged {
                call_id: event.call_id,
                revision: event.revision,
            },
        ),
        HostEvent::CallsResync => {
            project_accepted(observation, "calls.resync", SafeEvent::CallsResync {})
        }
        HostEvent::Board(board::BoardEvent::Changed(event)) => project_accepted(
            observation,
            "board:changed",
            SafeEvent::BoardChanged {
                identity: event.identity,
                revision: event.revision,
                widget: event.widget,
            },
        ),
        HostEvent::Board(board::BoardEvent::Command(event)) => project_accepted(
            observation,
            "board:command",
            SafeEvent::BoardCommand {
                identity: event.identity,
                command: event.command,
            },
        ),
        HostEvent::BoardResync => {
            project_accepted(observation, "board:resync", SafeEvent::BoardResync {})
        }
        HostEvent::OrganizationChanged(change) => project_accepted(
            observation,
            "organization.changed",
            SafeEvent::OrganizationChanged {
                change: safe_organization_change(change),
            },
        ),
        HostEvent::OpenClaw(event) => project_openclaw_observed(event, observation),
        HostEvent::CronExecution(event) => project_cron_execution_observed(event, observation),
        HostEvent::CronChanged { endpoint } => project_accepted(
            observation,
            "cron.changed",
            SafeEvent::CronChanged { endpoint },
        ),
        HostEvent::SessionCatalogChanged { endpoint } => project_accepted(
            observation,
            "sessions.catalogChanged",
            SafeEvent::SessionCatalogChanged { endpoint },
        ),
        HostEvent::OpenClawRuntime => project_accepted(
            observation,
            OPENCLAW_RUNTIME_EVENT,
            SafeEvent::OpenClawRuntime {},
        ),
        HostEvent::MatchaLifecycle(state) => project_matcha_lifecycle_observed(state, observation),
    }
}

fn project_openclaw_observed(
    event: SessionEvent,
    observation: &ObservationSink,
) -> Option<SafeEvent> {
    if matches!(event, SessionEvent::ProgressChanged) {
        return project_accepted(
            observation,
            "openclaw.progress.changed",
            SafeEvent::OpenClawProgressChanged {},
        );
    }
    if matches!(event, SessionEvent::QuestionsChanged) {
        return project_accepted(
            observation,
            "openclaw.questions.changed",
            SafeEvent::OpenClawQuestionsChanged {},
        );
    }
    match project_openclaw(event) {
        Some(event) => project_accepted(observation, OPENCLAW_LIFECYCLE_EVENT, event),
        None => drop_unsupported(observation, OPENCLAW_LIFECYCLE_EVENT),
    }
}

fn project_openclaw(event: SessionEvent) -> Option<SafeEvent> {
    let lifecycle = event.lifecycle_event()?;
    Some(SafeEvent::OpenClawLifecycle {
        sequence: lifecycle.sequence(),
        has_run: lifecycle.has_run(),
        has_message: lifecycle.has_message(),
        has_session_activity: lifecycle.has_session_activity(),
    })
}

fn project_cron_execution_observed(
    event: CronExecutionTerminalEvent,
    observation: &ObservationSink,
) -> Option<SafeEvent> {
    let Some(job_id) = CronExecutionId::try_new(event.job_id) else {
        return drop_validation_rejected(observation, OPENCLAW_CRON_EXECUTION_EVENT);
    };
    let Some(run_id) = CronExecutionId::try_new(event.run_id) else {
        return drop_validation_rejected(observation, OPENCLAW_CRON_EXECUTION_EVENT);
    };

    observe_event(
        observation,
        OPENCLAW_CRON_EXECUTION_EVENT,
        EventStage::Validate,
        EventReason::Accepted,
    );
    project_accepted(
        observation,
        OPENCLAW_CRON_EXECUTION_EVENT,
        SafeEvent::OpenClawCronExecution {
            job_id,
            run_id,
            status: safe_cron_execution_status(event.status),
        },
    )
}

fn project_matcha_lifecycle_observed(
    state: RuntimeState,
    observation: &ObservationSink,
) -> Option<SafeEvent> {
    let lifecycle = state.lifecycle();
    project_accepted(
        observation,
        MATCHA_LIFECYCLE_EVENT,
        SafeEvent::MatchaLifecycle {
            lifecycle: safe_runtime_lifecycle(lifecycle),
            ready: lifecycle == RuntimeLifecycle::Running,
            observed_at_ms: observed_at_ms(),
        },
    )
}

fn drop_validation_rejected(
    observation: &ObservationSink,
    event_kind: &'static str,
) -> Option<SafeEvent> {
    observe_event(
        observation,
        event_kind,
        EventStage::Validate,
        EventReason::ValidationRejected,
    );
    observe_event(
        observation,
        event_kind,
        EventStage::Drop,
        EventReason::ValidationRejected,
    );
    None
}

fn drop_unsupported(observation: &ObservationSink, event_kind: &'static str) -> Option<SafeEvent> {
    observe_event(
        observation,
        event_kind,
        EventStage::Drop,
        EventReason::Unsupported,
    );
    None
}

fn project_accepted(
    observation: &ObservationSink,
    event_kind: &'static str,
    event: SafeEvent,
) -> Option<SafeEvent> {
    observe_event(
        observation,
        event_kind,
        EventStage::Project,
        EventReason::Accepted,
    );
    Some(event)
}

fn observe_event(
    observation: &ObservationSink,
    event_kind: &'static str,
    stage: EventStage,
    reason: EventReason,
) {
    observation.observe(ObservationRecord::Event(EventObservation {
        trace: TraceContext::absent(),
        event_kind,
        stage,
        reason: Some(reason),
    }));
}

fn safe_organization_change(change: organization::OrganizationChange) -> SafeOrganizationChange {
    match change {
        organization::OrganizationChange::Run {
            team_id,
            run_id,
            projections,
            idempotency_key,
        } => SafeOrganizationChange::Run {
            team_id: team_id.map(|id| id.as_str().to_owned()),
            run_id: run_id.as_str().to_owned(),
            projections,
            idempotency_key: idempotency_key.map(|key| key.as_str().to_owned()),
        },
        organization::OrganizationChange::Team {
            team_id,
            list,
            snapshot,
        } => SafeOrganizationChange::Team {
            team_id: team_id.as_str().to_owned(),
            list,
            snapshot,
        },
        organization::OrganizationChange::Resync => SafeOrganizationChange::Resync {},
    }
}

fn safe_runtime_lifecycle(lifecycle: RuntimeLifecycle) -> SafeRuntimeLifecycle {
    match lifecycle {
        RuntimeLifecycle::Unavailable => SafeRuntimeLifecycle::Unavailable,
        RuntimeLifecycle::Idle => SafeRuntimeLifecycle::Idle,
        RuntimeLifecycle::Starting => SafeRuntimeLifecycle::Starting,
        RuntimeLifecycle::Running => SafeRuntimeLifecycle::Running,
        RuntimeLifecycle::Stopping => SafeRuntimeLifecycle::Stopping,
        RuntimeLifecycle::WaitingToRestart => SafeRuntimeLifecycle::WaitingToRestart,
        RuntimeLifecycle::Failed => SafeRuntimeLifecycle::Failed,
        RuntimeLifecycle::ShutDown => SafeRuntimeLifecycle::ShutDown,
    }
}

fn safe_cron_execution_status(status: CronExecutionTerminalStatus) -> SafeCronExecutionStatus {
    match status {
        CronExecutionTerminalStatus::Succeeded => SafeCronExecutionStatus::Succeeded,
        CronExecutionTerminalStatus::Failed => SafeCronExecutionStatus::Failed,
        CronExecutionTerminalStatus::Skipped => SafeCronExecutionStatus::Skipped,
        CronExecutionTerminalStatus::Cancelled => SafeCronExecutionStatus::Cancelled,
        CronExecutionTerminalStatus::OutcomeUnknown => SafeCronExecutionStatus::OutcomeUnknown,
    }
}

fn observed_at_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|duration| u64::try_from(duration.as_millis()).ok())
        .unwrap_or(u64::MAX)
}

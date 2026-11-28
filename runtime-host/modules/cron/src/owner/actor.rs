use std::{
    panic::AssertUnwindSafe,
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
    },
};

use foundation::execution::{
    LaneRetention, ObservationSink, OperationHandle, OwnerSpec, TraceContext,
};
use futures_util::FutureExt;
use platform::call::CallStatus;
use platform::endpoint::runtime_address::RuntimeEndpoint;
use runtime_directory::RuntimeDriverIdentity;
use tokio::sync::{Mutex as AsyncMutex, OwnedSemaphorePermit, Semaphore, mpsc, oneshot};

use crate::{
    application::{
        commands::{CronCommand, CronOwnerKey, CronQuery, MutationCommand},
        results::{MutationResult, MutationResults},
    },
    call::{CronCall, ExecutionStatus, Outcome, safe_id},
    model::{
        CronCreateCommand, CronDeleteCommand, CronDeleteOutcome, CronExecutionAdmission,
        CronExecutionTerminalEvent, CronExecutionTerminalStatus, CronHistoryCommand,
        CronHistoryOutcome, CronJobMutationOutcome, CronRunHistoryFailure, CronTriggerResult,
        CronUpdateCommand,
    },
    ports::{
        CronRequestAdmission, CronRequestAdmissionClosed, CronRuntimeDirectory,
        CronSessionHistoryFailure, CronSessionHistoryPort,
    },
    projection::ListResult,
};

const CRON_EXECUTION_CAPACITY: usize = 32;
const CRON_EXECUTION_TRACE_NAME: &str = "cron.execution";

static NEXT_CRON_EXECUTION_TRACE: AtomicU64 = AtomicU64::new(1);

pub struct CronOwnerInput {
    pub admission: Arc<dyn CronRequestAdmission>,
    pub runtime_directory: Arc<dyn CronRuntimeDirectory>,
    pub session_history: Arc<dyn CronSessionHistoryPort>,
    pub events: Option<mpsc::Sender<CronExecutionTerminalEvent>>,
    pub observation: ObservationSink,
}

#[derive(Clone)]
pub(crate) struct CronShared {
    admission: Arc<dyn CronRequestAdmission>,
    runtime_directory: Arc<dyn CronRuntimeDirectory>,
    session_history: Arc<dyn CronSessionHistoryPort>,
    events: Option<mpsc::Sender<CronExecutionTerminalEvent>>,
    observation: ObservationSink,
    results: MutationResults,
    active_executions: Arc<Mutex<Vec<Arc<AsyncMutex<CronExecution>>>>>,
    execution_capacity: Arc<Semaphore>,
}

pub(crate) struct CronGlobalState;

pub(crate) struct CronLaneState;

struct CronExecution {
    handle: OperationHandle<()>,
    _capacity: OwnedSemaphorePermit,
}

enum TriggerAdmission {
    Observe {
        admission: CronExecutionAdmission,
        capacity: OwnedSemaphorePermit,
        events: Option<mpsc::Sender<CronExecutionTerminalEvent>>,
    },
    Uncorrelated(Result<CronTriggerResult, CronRequestAdmissionClosed>),
}

pub(crate) struct CronOwner {
    shared: CronShared,
}

impl CronOwner {
    pub(crate) fn new(input: CronOwnerInput, results: MutationResults) -> Self {
        Self {
            shared: CronShared {
                admission: input.admission,
                runtime_directory: input.runtime_directory,
                session_history: input.session_history,
                events: input.events,
                observation: input.observation,
                results,
                active_executions: Arc::new(Mutex::new(Vec::new())),
                execution_capacity: Arc::new(Semaphore::new(CRON_EXECUTION_CAPACITY)),
            },
        }
    }

    pub const fn lane_retention() -> LaneRetention {
        LaneRetention::LowFrequency
    }
}

impl OwnerSpec for CronOwner {
    type Command = CronCommand;
    type Query = CronQuery;
    type Key = CronOwnerKey;
    type Shared = CronShared;
    type GlobalState = CronGlobalState;
    type LaneState = CronLaneState;

    fn split(self) -> (Self::Shared, Self::GlobalState) {
        (self.shared, CronGlobalState)
    }

    fn route_command(command: &Self::Command) -> foundation::execution::CommandRoute<Self::Key> {
        command.route()
    }

    fn route_query(query: &Self::Query) -> foundation::execution::QueryRoute<Self::Key> {
        query.route()
    }

    fn open_lane(_shared: &Self::Shared, _key: &Self::Key) -> Self::LaneState {
        CronLaneState
    }

    async fn handle_keyed_command(
        shared: Self::Shared,
        _key: Self::Key,
        _lane: &mut Self::LaneState,
        command: Self::Command,
    ) {
        execute_command(&shared, command).await;
    }

    async fn handle_global_command(
        shared: Self::Shared,
        _global: &mut Self::GlobalState,
        command: Self::Command,
    ) {
        execute_command(&shared, command).await;
    }

    async fn handle_direct_query(_shared: Self::Shared, _query: Self::Query) {}

    async fn handle_keyed_query(
        shared: Self::Shared,
        _key: Self::Key,
        _lane: &mut Self::LaneState,
        query: Self::Query,
    ) {
        let CronQuery::LoadHistory {
            endpoint,
            command,
            mut call,
            mut reply,
        } = query
        else {
            unreachable!()
        };
        let outcome = match &call {
            _ if reply.is_closed() => CronHistoryOutcome::Unavailable,
            Some(call) if !call.running().await => CronHistoryOutcome::Unavailable,
            _ => tokio::select! {
                biased;
                _ = reply.closed() => CronHistoryOutcome::Unavailable,
                outcome = load_history(&shared, endpoint, command) => outcome,
            },
        };
        if let Some(call) = &mut call {
            let (status, detail_outcome) = match &outcome {
                CronHistoryOutcome::Loaded(view) => {
                    call.detail.item_count = Some(view.messages.len());
                    (CallStatus::Succeeded, Outcome::Loaded)
                }
                CronHistoryOutcome::Rejected => (CallStatus::Rejected, Outcome::Rejected),
                CronHistoryOutcome::Protocol => (CallStatus::Failed, Outcome::Protocol),
                CronHistoryOutcome::Deadline => (CallStatus::Failed, Outcome::Deadline),
                CronHistoryOutcome::Unavailable => (CallStatus::Failed, Outcome::Unavailable),
            };
            call.finish(status, detail_outcome).await;
        }
        let _ = reply.send(outcome);
    }

    async fn handle_global_query(
        shared: Self::Shared,
        _global: &mut Self::GlobalState,
        query: Self::Query,
    ) {
        match query {
            CronQuery::List {
                endpoint,
                mut call,
                reply,
            } => {
                let result = match &call {
                    Some(call) if !call.running().await => ListResult::Unavailable,
                    _ => list(&shared, &endpoint).await,
                };
                if let Some(call) = &mut call {
                    let (status, outcome) = match &result {
                        ListResult::Listed(jobs) => {
                            call.detail.item_count = Some(jobs.len());
                            (CallStatus::Succeeded, Outcome::Listed)
                        }
                        ListResult::Rejected => (CallStatus::Rejected, Outcome::Rejected),
                        ListResult::Protocol => (CallStatus::Failed, Outcome::Protocol),
                        ListResult::Unavailable => (CallStatus::Failed, Outcome::Unavailable),
                    };
                    call.finish(status, outcome).await;
                }
                let _ = reply.send(result);
            }
            CronQuery::LoadHistory { .. } => unreachable!(),
        }
    }

    async fn handle_exclusive_query(
        shared: Self::Shared,
        global: &mut Self::GlobalState,
        query: Self::Query,
    ) {
        Self::handle_global_query(shared, global, query).await;
    }

    async fn shutdown(
        shared: Self::Shared,
        _global: &mut Self::GlobalState,
        _lanes: Vec<(Self::Key, Self::LaneState)>,
    ) {
        cancel_operations(&shared).await;
    }
}

async fn execute_command(shared: &CronShared, command: CronCommand) {
    match command {
        CronCommand::Mutate {
            endpoint,
            command,
            mut call,
        } => {
            let result = if !call.running().await {
                MutationResult::Unavailable
            } else {
                match command {
                    MutationCommand::Create(command) => {
                        MutationResult::job(create(shared, &endpoint, command).await)
                    }
                    MutationCommand::Update(command) => {
                        MutationResult::job(update(shared, &endpoint, command).await)
                    }
                    MutationCommand::Delete(command) => {
                        MutationResult::deleted(delete(shared, &endpoint, command).await)
                    }
                }
            };
            let (status, outcome) = result.finish_detail(&mut call.detail);
            shared.results.complete(call.id(), result);
            call.finish(status, outcome).await;
        }
        CronCommand::Trigger {
            endpoint,
            job_id,
            mut call,
            reply,
        } => {
            let admission = if call.running().await {
                admit_trigger(shared, &endpoint, &job_id).await
            } else {
                TriggerAdmission::Uncorrelated(Err(CronRequestAdmissionClosed))
            };
            let outcome = match admission {
                TriggerAdmission::Observe {
                    admission,
                    capacity,
                    events,
                } => {
                    let recorded =
                        register_execution(shared, job_id, admission, capacity, events, call);
                    let _ = recorded.await;
                    Ok(CronTriggerResult::Accepted)
                }
                TriggerAdmission::Uncorrelated(outcome) => {
                    call.finish_trigger(&outcome).await;
                    outcome
                }
            };
            let _ = reply.send(outcome);
        }
        CronCommand::CancelOperations { reply } => {
            cancel_operations(shared).await;
            let _ = reply.send(());
        }
    }
}

async fn list(shared: &CronShared, endpoint: &RuntimeEndpoint) -> ListResult {
    if shared.admission.admit_cron_request().is_err() {
        return ListResult::Unavailable;
    }
    match shared.runtime_directory.cron_ops(endpoint) {
        Some(ops) => ListResult::project(ops.list_cron_jobs().await, endpoint),
        None => ListResult::Unavailable,
    }
}

async fn load_history(
    shared: &CronShared,
    endpoint: RuntimeEndpoint,
    command: CronHistoryCommand,
) -> CronHistoryOutcome {
    if shared.admission.admit_cron_request().is_err() {
        return CronHistoryOutcome::Unavailable;
    }
    let Some(ops) = shared.runtime_directory.cron_ops(&endpoint) else {
        return CronHistoryOutcome::Unavailable;
    };
    if let Some(history) = ops.load_cron_history(&command).await {
        return match history {
            Ok(history) => CronHistoryOutcome::Loaded(history),
            Err(CronRunHistoryFailure::Rejected) => CronHistoryOutcome::Rejected,
            Err(CronRunHistoryFailure::Protocol) => CronHistoryOutcome::Protocol,
            Err(CronRunHistoryFailure::Deadline) => CronHistoryOutcome::Deadline,
            Err(CronRunHistoryFailure::Unavailable) => CronHistoryOutcome::Unavailable,
        };
    }
    let receipts = match ops
        .cron_run_history(command.job_id().to_owned(), command.limit())
        .await
    {
        Ok(receipts) => receipts.into_iter(),
        Err(CronRunHistoryFailure::Rejected) => return CronHistoryOutcome::Rejected,
        Err(CronRunHistoryFailure::Protocol) => return CronHistoryOutcome::Protocol,
        Err(CronRunHistoryFailure::Deadline) => return CronHistoryOutcome::Deadline,
        Err(CronRunHistoryFailure::Unavailable) => return CronHistoryOutcome::Unavailable,
    };
    let session_key = match command.canonical_session_key(receipts) {
        Some(session_key) => session_key,
        None => return CronHistoryOutcome::Rejected,
    };
    match shared
        .session_history
        .load_cron_session_history(endpoint, session_key, command.limit())
        .await
    {
        Ok(history) => CronHistoryOutcome::Loaded(history),
        Err(CronSessionHistoryFailure::Rejected) => CronHistoryOutcome::Rejected,
        Err(CronSessionHistoryFailure::Protocol) => CronHistoryOutcome::Protocol,
        Err(CronSessionHistoryFailure::Unavailable) => CronHistoryOutcome::Unavailable,
        Err(CronSessionHistoryFailure::Deadline) => CronHistoryOutcome::Deadline,
    }
}

async fn create(
    shared: &CronShared,
    endpoint: &RuntimeEndpoint,
    command: CronCreateCommand,
) -> CronJobMutationOutcome {
    if shared.admission.admit_cron_request().is_err() {
        return CronJobMutationOutcome::Unavailable;
    }
    match shared.runtime_directory.cron_ops(endpoint) {
        Some(ops) => ops.add_cron_job(command).await,
        None => CronJobMutationOutcome::Unavailable,
    }
}

async fn update(
    shared: &CronShared,
    endpoint: &RuntimeEndpoint,
    command: CronUpdateCommand,
) -> CronJobMutationOutcome {
    if shared.admission.admit_cron_request().is_err() {
        return CronJobMutationOutcome::Unavailable;
    }
    match shared.runtime_directory.cron_ops(endpoint) {
        Some(ops) => {
            let job_id = command.job_id.clone();
            match ops.update_cron_job(command).await {
                CronJobMutationOutcome::Applied(job) if job.id != job_id => {
                    CronJobMutationOutcome::OutcomeUnknown
                }
                outcome => outcome,
            }
        }
        None => CronJobMutationOutcome::Unavailable,
    }
}

async fn delete(
    shared: &CronShared,
    endpoint: &RuntimeEndpoint,
    command: CronDeleteCommand,
) -> CronDeleteOutcome {
    if shared.admission.admit_cron_request().is_err() {
        return CronDeleteOutcome::Unavailable;
    }
    match shared.runtime_directory.cron_ops(endpoint) {
        Some(ops) => ops.delete_cron_job(command).await,
        None => CronDeleteOutcome::Unavailable,
    }
}

async fn admit_trigger(
    shared: &CronShared,
    endpoint: &RuntimeEndpoint,
    job_id: &str,
) -> TriggerAdmission {
    if let Err(error) = shared.admission.admit_cron_request() {
        return TriggerAdmission::Uncorrelated(Err(error));
    }
    let Some(ops) = shared.runtime_directory.cron_ops(endpoint) else {
        return TriggerAdmission::Uncorrelated(Ok(CronTriggerResult::Unavailable));
    };
    reap_active_executions(shared);
    let capacity = match shared.execution_capacity.clone().try_acquire_owned() {
        Ok(capacity) => capacity,
        Err(_) => return TriggerAdmission::Uncorrelated(Ok(CronTriggerResult::Unavailable)),
    };
    // Only OpenClaw has the legacy per-Run event. Matcha's directory uses native receipts.
    let events = if endpoint.runtime_adapter_id()
        == RuntimeDriverIdentity::open_claw().runtime_adapter_id()
    {
        let Some(events) = shared.events.clone() else {
            return TriggerAdmission::Uncorrelated(Ok(CronTriggerResult::Unavailable));
        };
        Some(events)
    } else {
        None
    };
    match ops.admit_cron_execution(job_id.to_owned()).await {
        Ok(Ok(admission)) => TriggerAdmission::Observe {
            admission,
            capacity,
            events,
        },
        Ok(Err(outcome)) => TriggerAdmission::Uncorrelated(Ok(outcome)),
        Err(_) => TriggerAdmission::Uncorrelated(Ok(CronTriggerResult::OutcomeUnknown)),
    }
}

fn register_execution(
    shared: &CronShared,
    job_id: String,
    admission: CronExecutionAdmission,
    capacity: OwnedSemaphorePermit,
    events: Option<mpsc::Sender<CronExecutionTerminalEvent>>,
    mut call: CronCall,
) -> oneshot::Receiver<()> {
    let run_id = admission.run_id().to_owned();
    call.detail.run_id = safe_id(&run_id);
    call.detail.execution_status = Some(ExecutionStatus::Waiting);
    let (reply, recorded) = oneshot::channel();
    let observe = move |cancellation| async move {
        call.finish_trigger(&Ok(CronTriggerResult::Accepted)).await;
        let _ = reply.send(());
        let status = match AssertUnwindSafe(admission.await_terminal(cancellation))
            .catch_unwind()
            .await
        {
            Ok(status) => status,
            Err(_) => {
                eprintln!("[cron] native execution observation panicked");
                CronExecutionTerminalStatus::OutcomeUnknown
            }
        };
        // Audit backpressure must not delay the legacy event.
        if let Some(events) = events {
            let _ = events.try_send(CronExecutionTerminalEvent::new(job_id, run_id, status));
        }
        call.terminal(status).await;
    };
    let handle = if shared.observation.is_enabled() {
        OperationHandle::spawn_observed(
            shared.observation.clone(),
            next_cron_execution_trace(),
            CRON_EXECUTION_TRACE_NAME,
            observe,
        )
        .0
    } else {
        OperationHandle::spawn(observe).0
    };
    // The observation owns the admitted Run even if the keyed handler loses its reply.
    shared
        .active_executions
        .lock()
        .expect("cron execution registry poisoned")
        .push(Arc::new(AsyncMutex::new(CronExecution {
            handle,
            _capacity: capacity,
        })));
    recorded
}

async fn cancel_operations(shared: &CronShared) {
    let executions = shared
        .active_executions
        .lock()
        .expect("cron execution registry poisoned")
        .clone();
    for execution in &executions {
        execution.lock().await.handle.cancel();
    }
    for execution in executions {
        // Keep the handle registered until join so shutdown can resume an interrupted drain.
        let mut operation = execution.lock().await;
        if operation.handle.join().await.is_err() {
            eprintln!("[cron] execution observation did not join successfully");
        }
        shared
            .active_executions
            .lock()
            .expect("cron execution registry poisoned")
            .retain(|active| !Arc::ptr_eq(active, &execution));
    }
}

fn reap_active_executions(shared: &CronShared) {
    // Completed tasks have already settled; a different job never waits for their audit.
    shared
        .active_executions
        .lock()
        .expect("cron execution registry poisoned")
        .retain(|execution| {
            !execution
                .try_lock()
                .is_ok_and(|execution| execution.handle.is_finished())
        });
}

fn next_cron_execution_trace() -> TraceContext {
    TraceContext::root(NEXT_CRON_EXECUTION_TRACE.fetch_add(1, Ordering::Relaxed))
}

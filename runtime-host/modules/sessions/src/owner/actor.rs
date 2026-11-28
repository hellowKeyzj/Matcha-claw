use std::{
    collections::HashMap,
    sync::{
        Arc, Mutex as StdMutex, OnceLock,
        atomic::{AtomicU64, Ordering},
    },
    time::{SystemTime, UNIX_EPOCH},
};

use super::session_ownership;
use arc_swap::ArcSwap;
use connectors::{
    ConnectorSecretRef, ConnectorSecretResolution, ConnectorSecretResolverPort,
    ConnectorSecretValue, InvalidConnectorSecretRef,
};
use foundation::execution::{CommandRoute, LaneRetention, OwnerSpec, QueryRoute, OwnerRuntimeHandle};
use super::observation::Observation;
use platform::endpoint::runtime_address::RuntimeEndpoint;
use tokio::sync::Mutex;
use tokio_util::sync::CancellationToken;

use crate::ports::{
    LifecycleOps, RuntimeDriver, RuntimeDriverIdentity, RuntimeOperationFailure,
    SessionOwnershipReader, SessionRuntimeDirectory,
};
use crate::{
    abort::SessionAbortOutcome,
    approval::{PendingApprovalsOutcome, SessionApprovalOutcome},
    command::{
        SessionCommand, SessionEnsureOutcome, SessionEvent,
        SessionEvictOutcome, SessionIngestOutcome, SessionSendRequest,
        session_identity_lane_key,
    },
    create::{SessionCreateCommand, SessionCreateOutcome},
    delete::SessionDeleteOutcome,
    events::SessionDeltaSource,
    model_selection::{
        MatchaProviderRuntimeConfig, MatchaProviderSecret, MatchaSessionModelRuntimeCommand,
        NativeEndpoint, ResolvedSessionModelSelection, SessionModelSelectionBinding,
        SessionModelSelectionDiagnostic, SessionModelSelectionOutcome,
        SessionModelSelectionRejection,
    },
    query::SessionQuery,
    rename::SessionRenameOutcome,
    send::{SessionDeliveryContext, SessionSendCommand, SessionSendOutcome, SessionSendStatus},
    session_catalog::{
        SessionCatalog, SessionCatalogCommand, SessionCatalogEntry, SessionCatalogOutcome,
    },
    session_history::{SessionHistoryCommand, SessionHistoryFailure, SessionHistoryOutcome},
    session_permission::SessionPermissionOutcome,
    state::{
        MAX_SAFE_INTEGER, RunPhase, RuntimeIssue, RuntimeView, SessionChange, SessionDelta,
        SessionEventBinding, SessionFacts, SessionIdentity, SessionProvider, SessionSourceBinding,
        SessionState, SessionView,
    },
    terminal_hook::{SessionRunTerminalSnapshot, SessionTerminalHook},
    timeline::{self, ContentCommand, ContentOutcome},
};
use provider_module::{
    ProviderHandle, ProviderSessionEndpoint, ProviderSessionModelSelection,
    ProviderSessionModelSelectionOutcome,
};

pub struct SessionSnapshot {
    pub states: HashMap<String, SessionState>,
}

pub struct SessionOwner {
    shared: SessionShared,
}

pub struct SessionOwnerInput {
    pub runtime_directory: Arc<dyn SessionRuntimeDirectory>,
    pub ownership_reader: Arc<dyn SessionOwnershipReader>,
    pub provider_handle: ProviderHandle,
    pub session_delta: Option<SessionDeltaSource>,
    pub terminal_hook: Option<Arc<dyn SessionTerminalHook>>,
}

#[derive(Clone)]
pub struct SessionShared {
    runtime_directory: Arc<dyn SessionRuntimeDirectory>,
    pub(super) ownership_reader: Arc<dyn SessionOwnershipReader>,
    pub(super) provider_handle: ProviderHandle,
    private_resolver: Arc<StdMutex<Arc<dyn ConnectorSecretResolverPort>>>,
    pub(super) snapshot: Arc<ArcSwap<SessionSnapshot>>,
    snapshot_writer: Arc<Mutex<()>>,
    pub(super) session_delta: Option<SessionDeltaSource>,
    pub(super) terminal_hook: Option<Arc<dyn SessionTerminalHook>>,
    pub(super) terminal_delivery: Arc<super::terminal::TerminalDelivery>,
    pub(super) epoch: u64,
    pub(super) observations: Arc<StdMutex<HashMap<String, Observation>>>,
    pub(super) completion_handle: Arc<OnceLock<OwnerRuntimeHandle<SessionCommand, SessionQuery>>>,
    pub(super) read_tasks: Arc<StdMutex<Vec<Arc<Mutex<foundation::execution::OwnedTask<()>>>>>>,
}

pub struct SessionLane {
    pub(super) state: Option<SessionState>,
    pub(super) terminal_permit: Option<super::terminal::TerminalPermit>,
    pub(super) completion_custody: Arc<()>,
}

#[cfg(test)]
mod tests;

static NEXT_SESSION_EPOCH: AtomicU64 = AtomicU64::new(1);
impl SessionOwner {
    pub fn new(
        runtime_directory: Arc<dyn SessionRuntimeDirectory>,
        ownership_reader: Arc<dyn SessionOwnershipReader>,
        provider_handle: ProviderHandle,
        session_delta: Option<SessionDeltaSource>,
        terminal_hook: Option<Arc<dyn SessionTerminalHook>>,
    ) -> (Self, Arc<ArcSwap<SessionSnapshot>>) {
        let snapshot = Arc::new(ArcSwap::new(Arc::new(SessionSnapshot {
            states: HashMap::new(),
        })));
        let shared = SessionShared {
            runtime_directory,
            ownership_reader,
            provider_handle,
            private_resolver: Arc::new(StdMutex::new(Arc::new(
                provider_module::Resolver::disabled(),
            ))),
            snapshot: Arc::clone(&snapshot),
            snapshot_writer: Arc::new(Mutex::new(())),
            session_delta,
            terminal_hook,
            terminal_delivery: Arc::new(super::terminal::TerminalDelivery::new()),
            epoch: next_session_epoch(),
            observations: Arc::new(StdMutex::new(HashMap::new())),
            completion_handle: Arc::new(OnceLock::new()),
            read_tasks: Arc::new(StdMutex::new(Vec::new())),
        };

        (Self { shared }, snapshot)
    }

    pub(crate) fn shared(&self) -> SessionShared {
        self.shared.clone()
    }

    pub(crate) fn completion_handle_slot(&self) -> Arc<OnceLock<OwnerRuntimeHandle<SessionCommand, SessionQuery>>> {
        Arc::clone(&self.shared.completion_handle)
    }

    pub fn lane_retention() -> LaneRetention {
        LaneRetention::LowFrequency
    }

    #[cfg(test)]
    pub fn session_epoch_for_test(&self) -> u64 {
        self.shared.epoch
    }
}

fn next_session_epoch() -> u64 {
    let micros = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| u64::try_from(duration.as_micros()).unwrap_or(MAX_SAFE_INTEGER))
        .unwrap_or(1)
        .clamp(1, MAX_SAFE_INTEGER);
    let mut current = NEXT_SESSION_EPOCH.load(Ordering::Relaxed);
    loop {
        let next = current.max(micros);
        match NEXT_SESSION_EPOCH.compare_exchange(
            current,
            next.saturating_add(1).min(MAX_SAFE_INTEGER),
            Ordering::Relaxed,
            Ordering::Relaxed,
        ) {
            Ok(_) => return next,
            Err(observed) => current = observed,
        }
    }
}

impl SessionShared {
    pub(crate) fn evict_identity(&self, session_key: &str) -> Result<SessionIdentity, SessionEvictOutcome> {
        let provider = if session_key.starts_with("matcha-agent:") {
            SessionProvider::MatchaAgent
        } else {
            SessionProvider::OpenClaw
        };
        let endpoint = crate::state::SessionEndpoint::local(provider);
        let snapshot = self.snapshot.load();
        let mut matching = snapshot.states.values().map(|state| state.identity())
            .filter(|identity| identity.endpoint == endpoint && identity.session_key == session_key);
        match (matching.next(), matching.next()) {
            (Some(identity), None) => Ok(identity.clone()),
            (None, _) => Err(SessionEvictOutcome::NotFound),
            _ => Err(SessionEvictOutcome::Failed),
        }
    }

    fn open_lane(&self, key: &str) -> SessionLane {
        SessionLane {
            state: self.snapshot.load().states.get(key).cloned(),
            terminal_permit: None,
            completion_custody: Arc::new(()),
        }
    }

    pub(super) async fn store_snapshot_state(&self, state: SessionState) {
        let _guard = self.snapshot_writer.lock().await;
        let mut states = self.snapshot.load().states.clone();
        let lane_key =
            session_identity_lane_key(state.identity());
        states.insert(lane_key, state);
        self.snapshot.store(Arc::new(SessionSnapshot { states }));
    }

    pub(super) fn terminal_snapshots(
        delta: &SessionDelta,
        state: &SessionState,
        assistant_texts: impl Fn(&str) -> Vec<String>,
    ) -> Vec<SessionRunTerminalSnapshot> {
        if !state.is_team_source() {
            return Vec::new();
        }
        let openclaw = state.identity().provider() == SessionProvider::OpenClaw;
        delta
            .changes
            .iter()
            .filter_map(|change| {
                let SessionChange::RunPhaseChanged { run_id, phase } = change else {
                    return None;
                };
                if !crate::state::terminal_run_phase(*phase)
                    || (openclaw && state.pending_terminals.iter().any(|pending| pending.snapshot.native_run_id != *run_id)) {
                    return None;
                }
                let snapshot = SessionRunTerminalSnapshot {
                    identity: state.identity().clone(),
                    source_binding: state.source_binding().clone(),
                    native_run_id: run_id.clone(),
                    delivery_context: state.run_delivery_contexts.get(run_id).cloned(),
                    execution_context: state.run_execution_contexts.get(run_id).map(|(_, context)| context.clone()),
                    native_request_id: state.run_execution_contexts.get(run_id).map(|(request, _)| request.clone()),
                    native_message_id: None,
                    measurement: crate::execution::SessionRunMeasurement::Unavailable,
                    phase: *phase,
                    assistant_texts: Ok(assistant_texts(run_id)),
                };
                crate::trace::log_unscoped("sessions.terminal.snapshot", || serde_json::json!({
                    "identity": crate::trace::identity_shape(state.identity()),
                    "nativeRunIdHash": crate::trace::fingerprint(run_id), "phase": phase,
                    "epoch": delta.epoch, "seq": delta.seq, "cursor": delta.cursor,
                    "candidateCount": snapshot.assistant_texts.as_ref().map_or(0, Vec::len),
                    "candidates": snapshot.assistant_texts.as_ref().map(|texts| texts.iter().map(|text| crate::trace::text_shape(text)).collect::<Vec<_>>()),
                    "hasDeliveryContext": snapshot.delivery_context.is_some(),
                }));
                Some(snapshot)
            })
            .take(if openclaw { 1 } else { usize::MAX })
            .collect()
    }

    pub(super) fn emit_session_delta(&self, delta: &SessionDelta, terminals: Vec<SessionRunTerminalSnapshot>) {
        if let Some(source) = &self.session_delta {
            source.publish(delta.clone());
        }
        self.emit_terminals(terminals);
    }

    pub(super) fn emit_terminals(&self, terminals: Vec<SessionRunTerminalSnapshot>) {
        if crate::trace::enabled() {
            for terminal in &terminals {
                crate::trace::log_unscoped("sessions.terminal.emit", || serde_json::json!({
                    "nativeRunIdHash": crate::trace::fingerprint(&terminal.native_run_id),
                    "phase": terminal.phase, "hookPresent": self.terminal_hook.is_some(),
                    "hasDeliveryContext": terminal.delivery_context.is_some(),
                    "candidateCount": terminal.assistant_texts.as_ref().map_or(0, Vec::len),
                    "candidates": terminal.assistant_texts.as_ref().map(|texts| texts.iter().map(|text| crate::trace::text_shape(text)).collect::<Vec<_>>()),
                }));
            }
        }
        if !terminals.is_empty() { self.terminal_delivery.notify(); }
    }

    async fn clear_snapshot_state(&self, lane_key: &str) -> bool {
        let _guard = self.snapshot_writer.lock().await;
        let mut states = self.snapshot.load().states.clone();
        let removed = states.remove(lane_key).is_some();
        self.snapshot.store(Arc::new(SessionSnapshot { states }));
        removed
    }

    async fn list_session_views(&self) -> Vec<SessionView> {
        let mut views = self
            .snapshot
            .load()
            .states
            .values()
            .map(|state| state.view())
            .collect::<Vec<_>>();
        session_ownership::enrich_views(self.ownership_reader.as_ref(), &mut views).await;
        views
    }

    async fn get_session_view(&self, session_key: &str) -> Option<SessionView> {
        let mut view = self
            .snapshot
            .load()
            .states
            .values()
            .find(|state| state.identity().session_key() == session_key)
            .map(|state| state.view())?;
        session_ownership::enrich_views(
            self.ownership_reader.as_ref(),
            std::slice::from_mut(&mut view),
        )
        .await;
        Some(view)
    }

    fn running_driver(
        &self,
        endpoint: Option<RuntimeEndpoint>,
    ) -> Result<Arc<dyn RuntimeDriver>, RuntimeOperationFailure> {
        let endpoint = endpoint.ok_or(RuntimeOperationFailure::Unsupported)?;
        let driver = self
            .runtime_directory
            .lookup(&endpoint)
            .ok_or(RuntimeOperationFailure::Unsupported)?;
        if driver.lifecycle_ops().is_some_and(LifecycleOps::readiness) {
            Ok(driver)
        } else {
            Err(RuntimeOperationFailure::Unavailable)
        }
    }

    pub(super) fn running_session_driver(
        &self,
        endpoint: Option<RuntimeEndpoint>,
    ) -> Result<Arc<dyn RuntimeDriver>, RuntimeOperationFailure> {
        let driver = self.running_driver(endpoint)?;
        if driver.session_ops().is_some() {
            Ok(driver)
        } else {
            Err(RuntimeOperationFailure::Unsupported)
        }
    }

    pub(super) fn resolve_matcha_session_id(
        &self,
        identity: &SessionIdentity,
        endpoint_session_id: Option<&str>,
        resident: Option<&SessionState>,
    ) -> Result<String, timeline::UnavailableReason> {
        use timeline::UnavailableReason::{MatchaIdentityInvalid, MatchaMissingNativeSessionId};
        if identity.validate().is_err() || identity.endpoint.kind != "native-runtime"
            || identity.provider() != SessionProvider::MatchaAgent
            || resident.is_some_and(|state| state.identity() != identity)
        {
            return Err(MatchaIdentityInvalid);
        }
        let snapshot = self.snapshot.load();
        let stored = snapshot.states.get(&session_identity_lane_key(identity));
        if stored.is_some_and(|state| state.identity() != identity) {
            return Err(MatchaIdentityInvalid);
        }
        let resident_id = resident.and_then(SessionState::native_session_id);
        let stored_id = stored.and_then(SessionState::native_session_id);
        let session_id = endpoint_session_id.or(resident_id).or(stored_id)
            .ok_or(MatchaMissingNativeSessionId)?;
        if resident_id.is_some_and(|id| id != session_id) || stored_id.is_some_and(|id| id != session_id) {
            return Err(MatchaIdentityInvalid);
        }
        let endpoint = identity_endpoint(identity).ok_or(MatchaIdentityInvalid)?;
        let driver = self.runtime_directory.lookup(&endpoint).ok_or(MatchaIdentityInvalid)?;
        let ops = driver.session_ops().ok_or(MatchaIdentityInvalid)?;
        if ops.agent_scoped_session_key(&identity.agent_id, session_id).as_deref() != Some(identity.session_key()) {
            return Err(MatchaIdentityInvalid);
        }
        Ok(session_id.to_owned())
    }

    fn bind_matcha_model_selection_command(
        &self,
        command: crate::model_selection::SessionModelSelectionCommand,
    ) -> Result<crate::model_selection::SessionModelSelectionCommand, SessionModelSelectionOutcome>
    {
        if command.endpoint != NativeEndpoint::MatchaAgentLocal {
            return Ok(command);
        }
        // The key supplies only the agent address; the native ID comes from the request or snapshot.
        let session_id = command.session_key.strip_prefix("matcha-agent:")
            .and_then(|key| key.split_once(':'))
            .and_then(|(agent, _)| SessionIdentity::new(&command.session_key, command.endpoint.provider(), agent.to_owned()))
            .and_then(|identity| self.resolve_matcha_session_id(&identity, command.endpoint_session_id.as_deref(), None).ok())
            .ok_or_else(|| SessionModelSelectionOutcome::target_rejected(
                SessionModelSelectionRejection::InvalidSessionKey,
            ))?;
        command.with_endpoint_session_id(session_id).map_err(|_| {
            SessionModelSelectionOutcome::target_rejected(
                SessionModelSelectionRejection::InvalidSessionKey,
            )
        })
    }

    pub(super) async fn read_run(
        &self,
        mut command: crate::execution::SessionRunReadCommand,
    ) -> crate::execution::SessionRunReadOutcome {
        use crate::execution::{SessionRunReadOutcome, SessionRunSelector};
        if !command.valid() { return SessionRunReadOutcome::Rejected; }
        let bound = self.snapshot.load().states.get(&session_identity_lane_key(&command.identity))
            .and_then(SessionState::native_session_id).map(str::to_owned);
        if let Some(bound) = bound {
            if command.endpoint_session_id.as_ref().is_some_and(|value| value != &bound) {
                return SessionRunReadOutcome::Rejected;
            }
            command.endpoint_session_id = Some(bound);
        }
        let driver = match self.running_session_driver(identity_endpoint(&command.identity)) {
            Ok(driver) => driver,
            Err(RuntimeOperationFailure::Unsupported) => return SessionRunReadOutcome::Unsupported,
            Err(RuntimeOperationFailure::Unavailable | RuntimeOperationFailure::HistoryRetryPending) => return SessionRunReadOutcome::Unavailable,
            Err(RuntimeOperationFailure::TargetRejected) => return SessionRunReadOutcome::Rejected,
            Err(RuntimeOperationFailure::Unknown) => return SessionRunReadOutcome::Unknown,
        };
        let Some(ops) = driver.session_ops() else { return SessionRunReadOutcome::Unsupported; };
        let outcome = ops.read_session_run(command.clone()).await;
        if let SessionRunReadOutcome::Found(record) = &outcome {
            let valid_id = |value: &str| !value.is_empty() && value.len() <= 4096
                && value.trim() == value && !value.chars().any(char::is_control);
            let exact = match &command.selector {
                SessionRunSelector::RequestId(id) => record.request_id.as_ref() == Some(id),
                SessionRunSelector::RunId(id) => &record.run_id == id,
            };
            if !exact || !valid_id(&record.run_id) || !valid_id(&record.message_id)
                || record.request_id.as_deref().is_some_and(|id| !valid_id(id) || id.len() > 256)
                || record.assistant_texts.len() > crate::state::MAX_ITEMS
                || record.assistant_texts.iter().any(|text| text.contains('\0'))
                || record.assistant_texts.iter().map(String::len).sum::<usize>()
                    > crate::state::MAX_ITEMS * crate::state::MAX_TEXT_BYTES
            { return SessionRunReadOutcome::Unknown; }
        }
        outcome
    }

    async fn handle_execution_result(
        &self,
        mut command: crate::execution::SessionRunReadCommand,
    ) -> Option<crate::execution::SessionExecutionResult> {
        if !command.valid() { return None; }
        let bound = self.snapshot.load().states.get(&session_identity_lane_key(&command.identity))
            .and_then(SessionState::native_session_id).map(str::to_owned);
        if let Some(bound) = bound {
            if command.endpoint_session_id.as_ref().is_some_and(|value| value != &bound) {
                return None;
            }
            command.endpoint_session_id = Some(bound);
        }
        let driver = self.running_session_driver(identity_endpoint(&command.identity)).ok()?;
        let result = driver.session_ops()?.read_execution_result(command.clone()).await?;
        result.valid_for(&command).then_some(result)
    }

    async fn handle_pending_approvals(
        &self,
        command: crate::approval::PendingApprovalsCommand,
    ) -> PendingApprovalsOutcome {
        let driver = match self.running_session_driver(command.endpoint.runtime_endpoint()) {
            Ok(driver) => driver,
            Err(RuntimeOperationFailure::Unsupported) => {
                return PendingApprovalsOutcome::Unsupported;
            }
            Err(RuntimeOperationFailure::Unavailable | RuntimeOperationFailure::HistoryRetryPending) => {
                return PendingApprovalsOutcome::Unavailable;
            }
            Err(RuntimeOperationFailure::TargetRejected | RuntimeOperationFailure::Unknown) => {
                return PendingApprovalsOutcome::Unavailable;
            }
        };
        let Some(ops) = driver.session_ops() else {
            return PendingApprovalsOutcome::Unsupported;
        };
        ops.pending_approvals(command).await
    }

    async fn handle_timeline(&self, command: timeline::Command) -> timeline::Outcome {
        let driver = match self.running_session_driver(identity_endpoint(command.identity())) {
            Ok(driver) => driver,
            Err(failure) => {
                return timeline::Outcome::unavailable(timeline_driver_failure(failure));
            }
        };
        let Some(ops) = driver.session_ops() else {
            return timeline::Outcome::unavailable(
                timeline::UnavailableReason::SessionOpsUnavailable,
            );
        };
        let outcome = ops.load_session_timeline(command.clone(), self.epoch).await;
        if command.operation() != timeline::Operation::Load {
            return outcome;
        }
        let Some(open_ops) = ops.open_session_ops() else {
            return outcome;
        };
        match outcome {
            timeline::Outcome::Unavailable(failure) => timeline::Outcome::Unavailable(failure),
            timeline::Outcome::Complete(view) => timeline::Outcome::Complete(
                open_ops
                    .on_load_session_timeline(&command, view)
                    .await,
            ),
            timeline::Outcome::Incomplete(view) => timeline::Outcome::Incomplete(
                open_ops
                    .on_load_session_timeline(&command, view)
                    .await,
            ),
        }
    }

    pub(super) async fn handle_content(&self, command: ContentCommand) -> ContentOutcome {
        let driver = match self.running_session_driver(identity_endpoint(command.identity())) {
            Ok(driver) => driver,
            Err(failure) => {
                return ContentOutcome::unavailable(timeline_driver_failure(failure));
            }
        };
        let Some(ops) = driver.session_ops() else {
            return ContentOutcome::unavailable(timeline::UnavailableReason::SessionOpsUnavailable);
        };
        let offset = command.offset();
        let limit = command.limit();
        let content_ref = command.content_ref().to_owned();
        match ops.load_session_content(command).await {
            ContentOutcome::Complete(chunk) if !chunk.matches_request(&content_ref, offset, limit) => {
                ContentOutcome::unavailable(timeline::UnavailableReason::RuntimeUnknown)
            }
            outcome => outcome,
        }
    }

    async fn handle_session_catalog(
        &self,
        command: SessionCatalogCommand,
    ) -> SessionCatalogOutcome {
        let endpoint = command.endpoint().clone();
        let driver = match self.running_session_driver(Some(endpoint.clone())) {
            Ok(driver) => driver,
            Err(_) => return SessionCatalogOutcome::Unavailable,
        };
        let Some(ops) = driver.session_ops() else {
            return SessionCatalogOutcome::Unavailable;
        };
        let mut catalog = match ops.load_session_catalog(command).await {
            SessionCatalogOutcome::Listed(catalog) => catalog,
            SessionCatalogOutcome::Unavailable => return SessionCatalogOutcome::Unavailable,
        };
        if endpoint == RuntimeDriverIdentity::matcha_agent().endpoint() {
            self.store_catalog_bindings(&catalog).await;
        }
        session_ownership::enrich_catalog(self.ownership_reader.as_ref(), &mut catalog).await;
        SessionCatalogOutcome::Listed(catalog)
    }

    async fn store_catalog_bindings(&self, catalog: &SessionCatalog) {
        let states = catalog
            .sessions
            .iter()
            .filter(|session| session.endpoint == RuntimeDriverIdentity::matcha_agent().endpoint())
            .filter_map(|session| catalog_state(session, self.epoch))
            .collect::<Vec<_>>();
        if states.is_empty() {
            return;
        }

        let _guard = self.snapshot_writer.lock().await;
        let mut snapshot = self.snapshot.load().states.clone();
        for state in states {
            let lane_key =
                session_identity_lane_key(state.identity());
            let endpoint_session_id = state.native_session_id().map(str::to_owned);
            let state = match snapshot.remove(&lane_key) {
                Some(existing) if existing.native_session_id().is_some() => existing,
                Some(existing) => existing
                    .with_endpoint_session_id(endpoint_session_id)
                    .unwrap_or(state),
                None => state,
            };
            snapshot.insert(lane_key, state);
        }
        self.snapshot
            .store(Arc::new(SessionSnapshot { states: snapshot }));
    }

    async fn handle_session_history(
        &self,
        command: SessionHistoryCommand,
    ) -> SessionHistoryOutcome {
        let driver = match self.running_session_driver(Some(command.endpoint().clone())) {
            Ok(driver) => driver,
            Err(_) => {
                return SessionHistoryOutcome::Failed(SessionHistoryFailure::Unavailable);
            }
        };
        let Some(ops) = driver.session_ops() else {
            return SessionHistoryOutcome::Failed(SessionHistoryFailure::Unavailable);
        };
        ops.load_session_history(command).await
    }

    async fn resolve_matcha_session_model_runtime(
        &self,
        command: MatchaSessionModelRuntimeCommand,
    ) -> Result<ResolvedSessionModelSelection, SessionModelSelectionOutcome> {
        crate::trace::log("runtime.matcha.model-selection.prepare.start", command.trace_id.as_deref(), || serde_json::json!({
            "sessionHash": crate::trace::fingerprint(&command.session_key),
            "modelHash": command.model.as_deref().map(crate::trace::fingerprint),
            "selectionHash": command.model_selection_id.as_deref().map(crate::trace::fingerprint),
        }));
        let outcome = self
            .provider_handle
            .select_matcha_session_model_runtime(
                command.session_key,
                command.endpoint_session_id,
                command.model,
                command.model_selection_id,
                command.provider_fingerprint,
                command.trace_id,
            )
            .await
            .map_err(|_| SessionModelSelectionOutcome::Unavailable)?;
        self.provider_selection_outcome(outcome).await
    }

    async fn resolve_session_model_selection(
        &self,
        command: crate::model_selection::SessionModelSelectionCommand,
    ) -> Result<ResolvedSessionModelSelection, SessionModelSelectionOutcome> {
        if command.endpoint == NativeEndpoint::MatchaAgentLocal {
            crate::trace::log("runtime.matcha.model-selection.prepare.start", command.trace_id.as_deref(), || serde_json::json!({
                "sessionHash": crate::trace::fingerprint(&command.session_key),
                "selectionHash": crate::trace::fingerprint(&command.model_selection_id),
            }));
        }
        let outcome = self
            .provider_handle
            .select_session_model(
                provider_session_endpoint(command.endpoint),
                command.session_key,
                command.endpoint_session_id,
                command.model_selection_id,
                command.trace_id,
            )
            .await
            .map_err(|_| SessionModelSelectionOutcome::Unavailable)?;
        self.provider_selection_outcome(outcome).await
    }

    async fn provider_selection_outcome(
        &self,
        outcome: ProviderSessionModelSelectionOutcome,
    ) -> Result<ResolvedSessionModelSelection, SessionModelSelectionOutcome> {
        match outcome {
            ProviderSessionModelSelectionOutcome::Selected(selection) => {
                self.resolved_provider_selection(selection).await
            }
            ProviderSessionModelSelectionOutcome::Unsupported => {
                Err(SessionModelSelectionOutcome::Unsupported)
            }
            ProviderSessionModelSelectionOutcome::Rejected => {
                Err(SessionModelSelectionOutcome::target_rejected(
                    SessionModelSelectionRejection::ModelSelectionNotFound,
                ))
            }
            ProviderSessionModelSelectionOutcome::Unavailable => {
                Err(SessionModelSelectionOutcome::Unavailable)
            }
        }
    }

    async fn resolved_provider_selection(
        &self,
        selection: ProviderSessionModelSelection,
    ) -> Result<ResolvedSessionModelSelection, SessionModelSelectionOutcome> {
        let diagnostic = Some(SessionModelSelectionDiagnostic::new(
            selection.account_id.clone(),
            selection.model_id.clone(),
            selection.protocol,
            selection.auth_mode,
        ));
        let binding = match selection.endpoint {
            ProviderSessionEndpoint::OpenClawLocal => {
                SessionModelSelectionBinding::OpenClaw(selection.runtime_model_ref)
            }
            ProviderSessionEndpoint::MatchaAgentLocal => {
                let provider_runtime =
                    matcha_provider_runtime_config(&selection, &self.private_resolver).await?;
                SessionModelSelectionBinding::Matcha {
                    model: selection.model_id.clone(),
                    provider_fingerprint: selection.provider_fingerprint.clone(),
                    provider_runtime,
                }
            }
        };
        Ok(ResolvedSessionModelSelection {
            endpoint: host_session_endpoint(selection.endpoint),
            session_key: selection.session_key,
            endpoint_session_id: selection.endpoint_session_id,
            model_selection_id: selection.model_selection_id,
            binding,
            diagnostic,
            trace_id: selection.trace_id,
        })
    }

    pub(crate) async fn prepare_matcha_session_model_runtime(
        &self,
        identity: &SessionIdentity,
        endpoint_session_id: Option<&str>,
        trace_id: Option<&str>,
        cancellation: &CancellationToken,
    ) -> Result<(), SessionSendOutcome> {
        if identity.provider() != SessionProvider::MatchaAgent {
            return Ok(());
        }
        let driver = self
            .running_session_driver(identity_endpoint(identity))
            .map_err(send_driver_failure)?;
        let Some(ops) = driver.session_ops() else {
            return Err(SessionSendOutcome::Unsupported);
        };
        let Some(model_runtime) = ops.session_model_runtime_command_cancellable(
            identity, endpoint_session_id, trace_id, cancellation.clone(),
        ).await? else {
            return Ok(());
        };
        if cancellation.is_cancelled() { return Err(SessionSendOutcome::Unavailable); }
        let model_runtime = self.resolve_matcha_session_model_runtime(model_runtime).await;
        if cancellation.is_cancelled() { return Err(SessionSendOutcome::Unavailable); }
        let model_runtime = model_runtime.map_err(session_model_runtime_failure)?;
        match ops.select_session_model_cancellable(model_runtime, cancellation.clone()).await {
            SessionModelSelectionOutcome::Succeeded { .. } => Ok(()),
            outcome => Err(session_model_runtime_failure(outcome)),
        }
    }

    async fn handle_global_command(&self, command: SessionCommand) {
        let Ok((command, call, _producer)) = crate::call::command_parts(command).await else { return; };
        match command {
            SessionCommand::ConfigurePrivateResolver { resolver, reply } => {
                *self
                    .private_resolver
                    .lock()
                    .expect("Session private resolver lock poisoned") = resolver;
                crate::call::reply(call.as_ref(), reply, ()).await;
            }
            command => command.send_unavailable(),
        }
    }

    async fn handle_global_query(&self, query: SessionQuery) {
        let Ok((query, call, _producer)) = crate::call::query_parts(query).await else {
            return;
        };
        match query {
            SessionQuery::BoundaryOutcome { outcome, reply, .. } => {
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            SessionQuery::EventsSubscribed { reply } => {
                crate::call::reply(call.as_ref(), reply, ()).await;
            }
            SessionQuery::ListSessions { reply } => {
                crate::call::reply(call.as_ref(), reply, self.list_session_views().await).await;
            }
            SessionQuery::GetSession { session_key, reply } => {
                crate::call::reply(call.as_ref(), reply, self.get_session_view(&session_key).await).await;
            }
            query => query.send_unavailable(),
        }
    }
}

impl SessionLane {
    async fn handle_command(
        &mut self,
        shared: &SessionShared,
        key: String,
        command: SessionCommand,
    ) {
        use SessionCommand::*;
        let Ok((command, call, _producer)) = crate::call::command_parts(command).await else {
            return;
        };
        match command {
            Ensure {
                identity,
                endpoint_session_id,
                source_binding,
                reply,
            } => {
                let outcome = self
                    .handle_ensure(shared, &key, identity, endpoint_session_id, source_binding)
                    .await;
                let _ = reply.send(outcome);
            }
            Ingest { identity, event, permit, reply } => {
                let current = event.binding.identity() == &identity
                    && event.binding.generation().is_none_or(|generation| shared.observation_generation(&identity) == Some(generation));
                if current && event.changes.len() <= crate::state::MAX_CHANGE_COUNT {
                    if let Err(count) = self.admit_terminals(shared, &identity, event.changes.iter().filter_map(|change| match change {
                        SessionChange::RunPhaseChanged { run_id, phase } if crate::state::terminal_run_phase(*phase) => Some(run_id.as_str()),
                        _ => None,
                    }), permit) {
                        let _ = reply.send(Err((event, count)));
                        return;
                    }
                } else { drop(permit); }
                let outcome = self.handle_ingest(shared, &key, identity, event).await;
                self.terminal_permit.take();
                shared.terminal_delivery.notify();
                let _ = reply.send(Ok(outcome));
            }
            SendCompleted { command, goal_demand, receive_demand_added, outcome, reply, call } => {
                let outcome = super::goal::validate_start_outcome(&command, outcome);
                if let Some((lease, native_session_id)) = &goal_demand {
                    let received = match &outcome {
                        SessionSendOutcome::Succeeded { goal: Some(receipt), .. } => Some(receipt.session_id.as_str()),
                        _ => native_session_id.as_deref(),
                    };
                    if !self.goal_completion_matches(&command.identity, native_session_id.as_deref(), received) {
                        self.finish_goal_receive(shared, &command.identity, lease, None);
                        self.close_if_idle(shared, &command.identity);
                        crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Unknown).await;
                        return;
                    }
                }
                self.complete_send(shared, command, goal_demand, receive_demand_added, &outcome).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            SyncTerminals { identity, generation, terminals, publish, permit, reply } => {
                if shared.observation_generation(&identity) == Some(generation) {
                    if let Err(count) = self.admit_terminals(shared, &identity,
                        terminals.iter().map(|(terminal, _)| terminal.run_id.as_str()), permit) {
                        let _ = reply.send(Err((terminals, count)));
                        return;
                    }
                } else { drop(permit); }
                let accepted = self.sync_terminals(shared, &identity, generation, terminals, publish).await;
                self.terminal_permit.take();
                shared.terminal_delivery.notify();
                let _ = reply.send(Ok(accepted));
            }
            RecoverTerminalRead { identity, run_id, permit, reply } => {
                self.recover_terminal_read(shared, identity, &run_id, permit, reply).await;
            }
            TerminalReadCompleted { identity, run_id, permit, result, reply } => {
                let accepted = self.complete_terminal_read(shared, &identity, &run_id, &permit, result).await;
                let _ = reply.send(accepted);
            }
            TerminalDelivered { identity, run_id, request_id, permit, reply } => {
                let current = self.state.as_ref().is_some_and(|state| state.identity() == &identity
                    && state.pending_terminals.iter().any(|pending| pending.snapshot.native_run_id == run_id
                        && Arc::ptr_eq(&pending.permit, &permit)));
                let delivered = current && self.terminal_delivered(shared, identity, run_id, request_id).await;
                let _ = reply.send(delivered);
            }
            Goal { command, reply } => self.start_goal(shared, command, reply, call).await,
            GoalCompleted { command, demand_lease, outcome, reply, call } => {
                let outcome = self.complete_goal(shared, &command, &demand_lease, outcome).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            ObservationFailed { identity, binding, failure, reply } => {
                let accepted = self.observation_failed(shared, &identity, &binding, failure).await;
                let _ = reply.send(accepted);
            }
            ObserveReplyCompleted { identity, generation, waiter_id, acquired } => {
                self.observe_reply_completed(shared, identity, generation, waiter_id, acquired).await;
            }
            WorkCheckReady { identity, generation, check_id, reply } => {
                let _ = reply.send(self.work_check_ready(shared, &identity, generation, check_id));
            }
            WorkCheckCompleted { identity, generation, check_id, result, permit, reply } => {
                let result = self.work_check_completed(shared, identity, generation, check_id, result, permit).await;
                let _ = reply.send(result);
            }
            SyncCompleted { identity, generation, result } => self.sync_completed(shared, identity, generation, result).await,
            ObservationClosed { identity, generation, restarted } => self.observation_closed(shared, identity, generation, restarted).await,
            Release { identity, lease_id, reply } => {
                let outcome = self.release(shared, identity, lease_id).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            Evict { reply, .. } => {
                let outcome = self.handle_evict(shared, key).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            Create { command, reply } => {
                let outcome = self.handle_create(shared, &key, command).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            Send { request } => match request {
                SessionSendRequest::Session { command, cancellation, reply } => {
                    self.start_send(shared, command, cancellation, reply, call).await;
                }
            },
            Delete { command, reply } => {
                let outcome = self.handle_delete(shared, &key, command).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            Rename { command, reply } => {
                let outcome = self.handle_rename(shared, command).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            Approval { command, reply } => {
                let outcome = self.handle_approval(shared, command).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            Question { command, reply } => {
                let outcome = self.handle_question(shared, command).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            ModelSelection { command, reply } => {
                let outcome = self.handle_model_selection(shared, command).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            Permission { command, reply } => {
                let outcome = self.handle_permission(shared, command).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            SetThinking { command, reply } => {
                let outcome = if matches!(
                    command.action,
                    crate::thinking::SessionThinkingAction::Set { .. }
                ) {
                    shared
                        .handle_thinking(command, self.state.as_ref(), self.has_pending_completions())
                        .await
                } else {
                    crate::thinking::SessionThinkingOutcome::Rejected(command.runtime())
                };
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            ConfigurePrivateResolver { reply, .. } => {
                let _ = reply.send(());
            }
            command @ (Audited { .. } | Producing { .. }) => command.send_unavailable(),
        }
    }

    async fn handle_ensure(
        &mut self,
        shared: &SessionShared,
        key: &str,
        identity: SessionIdentity,
        endpoint_session_id: Option<String>,
        source_binding: SessionSourceBinding,
    ) -> SessionEnsureOutcome {
        if session_identity_lane_key(&identity) != key {
            return SessionEnsureOutcome::Failed;
        }
        if self.state.is_none() {
            self.state = shared.snapshot.load().states.get(key).cloned();
        }
        let existing = self.state.is_some();
        let mut state = if let Some(state) = &self.state {
            state.clone()
        } else {
            let Some(endpoint) = identity_endpoint(&identity) else {
                return SessionEnsureOutcome::RuntimeNotFound;
            };
            let Some(runtime) = shared.runtime_directory.lookup(&endpoint) else {
                return SessionEnsureOutcome::RuntimeNotFound;
            };
            if runtime.session_ops().is_none() {
                return SessionEnsureOutcome::RuntimeNoSessionSupport;
            }
            let Ok(state) = SessionState::new(identity.clone(), shared.epoch) else {
                return SessionEnsureOutcome::Failed;
            };
            state
        };
        if state.identity() != &identity || !state.bind_source(source_binding) {
            return SessionEnsureOutcome::Failed;
        }
        if let (SessionProvider::MatchaAgent, Some(session_id)) = (identity.provider(), endpoint_session_id.as_deref()) {
            let Ok(session_id) = shared.resolve_matcha_session_id(&identity, Some(session_id), self.state.as_ref()) else {
                return SessionEnsureOutcome::Failed;
            };
            if state.bind_endpoint_session_id(&session_id).is_err() {
                return SessionEnsureOutcome::Failed;
            }
        }
        self.state = Some(state.clone());
        shared.store_snapshot_state(state.clone()).await;
        if existing { SessionEnsureOutcome::Existing(state) } else { SessionEnsureOutcome::Created(state) }
    }

    async fn handle_ingest(
        &mut self,
        shared: &SessionShared,
        key: &str,
        identity: SessionIdentity,
        event: SessionEvent,
    ) -> SessionIngestOutcome {
        let session_key = event.binding.session_key().to_owned();
        if crate::trace::enabled() {
            crate::trace::log_unscoped("sessions.ingest.input", || serde_json::json!({
                "identity": crate::trace::identity_shape(&identity),
                "bindingIdentity": crate::trace::identity_shape(event.binding.identity()),
                "generation": event.binding.generation(), "currentGeneration": shared.observation_generation(&identity),
                "sourceEpoch": event.binding.source_epoch(), "nativeCursor": event.cursor,
                "contiguous": event.binding.source_cursor_contiguous(), "historyRefresh": event.history_refresh,
                "runHash": event.run_id.as_deref().map(crate::trace::fingerprint),
                "changes": crate::trace::changes_shape(&event.changes),
                "before": self.state.as_ref().map(|state| crate::trace::view_shape(&state.view())),
            }));
        }
        if session_identity_lane_key(&identity) != key || event.binding.identity() != &identity
            || event.binding.generation().is_some_and(|generation| shared.observation_generation(&identity) != Some(generation)) {
            if crate::trace::enabled() {
                crate::trace::log_unscoped("sessions.ingest.reject", || serde_json::json!({
                    "identity": crate::trace::identity_shape(&identity), "reason": "identity_or_generation_mismatch",
                    "laneMatches": session_identity_lane_key(&identity) == key,
                    "bindingMatches": event.binding.identity() == &identity,
                    "generation": event.binding.generation(), "currentGeneration": shared.observation_generation(&identity),
                }));
            }
            return SessionIngestOutcome::Rejected {
                reason: "Session key mismatch".to_owned(),
            };
        }
        let provider = identity.endpoint.provider();
        let history_refresh = event.history_refresh;
        let receive_changes = event.changes.clone();
        let work_pending = self.effective_work_pending(shared, event.work_pending, &event.changes, None);

        if let Some(state) = &self.state {
            if state.identity().provider() != provider {
                if crate::trace::enabled() {
                    crate::trace::log_unscoped("sessions.ingest.reject", || serde_json::json!({
                        "identity": crate::trace::identity_shape(&identity), "reason": "provider_mismatch",
                    }));
                }
                return SessionIngestOutcome::Rejected {
                    reason: "Provider mismatch".to_owned(),
                };
            }
        }

        if history_refresh && event.binding.generation().is_some() && event.cursor.is_none()
            && event.changes.is_empty() && work_pending.is_none() {
            self.sync_after_terminal(shared, &identity, true);
            return SessionIngestOutcome::Consumed { cursor: self.state.as_ref().map_or(0, SessionState::cursor) };
        }

        if let [SessionChange::RecoveryRequired { reason }] = event.changes.as_slice() {
            let result = self
                .apply_recovery_to_state(
                    shared,
                    &session_key,
                    provider,
                    &identity,
                    &SessionSourceBinding::ordinary(),
                    event.binding,
                    event.run_id,
                    event.cursor,
                    *reason,
                )
                .await;
            self.recover_observation(shared, &identity);
            return Self::map_apply_result(&identity, result);
        }

        if let Some(state) = &self.state {
            if state.native_source_epoch_changed(&event.binding) {
                if crate::trace::enabled() {
                    crate::trace::log_unscoped("sessions.ingest.source_boundary", || serde_json::json!({
                        "identity": crate::trace::identity_shape(&identity), "reason": "source_epoch_changed",
                        "generation": event.binding.generation(), "sourceEpoch": event.binding.source_epoch(),
                        "nativeCursor": event.cursor, "before": crate::trace::view_shape(&state.view()),
                    }));
                }
                let recovery_result = self
                    .apply_recovery_to_state(
                        shared,
                        &session_key,
                        provider,
                        &identity,
                        &SessionSourceBinding::ordinary(),
                        event.binding.clone(),
                        event.run_id.clone(),
                        event.cursor,
                        crate::state::RecoveryReason::EpochChanged,
                    )
                    .await;
                if !matches!(
                    recovery_result,
                    crate::state::SessionApplyResult::Applied(_)
                ) {
                    return Self::map_apply_result(&identity, recovery_result);
                }
            }
        }

        let trace_source = crate::trace::enabled().then(|| (event.binding.generation(), event.binding.source_epoch(), event.cursor));
        let result = self
            .apply_changes_to_state(
                shared,
                &session_key,
                provider,
                &identity,
                &SessionSourceBinding::ordinary(),
                event.binding,
                event.run_id,
                event.cursor,
                event.changes,
                None,
                work_pending,
            )
            .await;
        match &result {
            crate::state::SessionApplyResult::Applied(_) | crate::state::SessionApplyResult::Consumed { .. } => {
                shared.receive_event(&identity, &receive_changes);
                if let Some(state) = &self.state { shared.receive_state(state, work_pending); }
                shared.terminal_delivery.retry_pending();
                let refresh = history_refresh || work_pending == Some(true)
                    || receive_changes.iter().any(|change| matches!(change, SessionChange::RunPhaseChanged { phase, .. } if crate::state::terminal_run_phase(*phase)));
                if let Some((generation, source_epoch, native_cursor)) = trace_source.filter(|_| refresh) {
                    crate::trace::log_unscoped("sessions.ingest.history_refresh", || serde_json::json!({
                        "identity": crate::trace::identity_shape(&identity), "historyRefresh": history_refresh,
                        "generation": generation, "sourceEpoch": source_epoch, "nativeCursor": native_cursor,
                        "applyResult": if matches!(&result, crate::state::SessionApplyResult::Applied(_)) { "applied" } else { "consumed" },
                        "syncRequested": refresh,
                    }));
                }
                self.sync_after_terminal(shared, &identity, history_refresh);
            }
            crate::state::SessionApplyResult::Gap { .. } | crate::state::SessionApplyResult::Rejected { .. } => self.recover_observation(shared, &identity),
            _ => {}
        }
        Self::map_apply_result(&identity, result)
    }

    async fn apply_changes_to_state(
        &mut self,
        shared: &SessionShared,
        session_key: &str,
        provider: SessionProvider,
        identity: &SessionIdentity,
        source_binding: &SessionSourceBinding,
        binding: SessionEventBinding,
        run_id: Option<String>,
        native_cursor: Option<u64>,
        changes: Vec<SessionChange>,
        delivery_context: Option<SessionDeliveryContext>,
        work_pending: Option<bool>,
    ) -> crate::state::SessionApplyResult {
        let state = match self.event_state(shared, session_key, provider, identity, source_binding)
        {
            Ok(state) => state,
            Err(result) => return result,
        };

        let request_pending = state.request_pending();
        let mut next = state;
        let evicted = if binding.generation().is_some() {
            let observation_changes = next.observation_changes(&binding, run_id.as_deref(), &changes);
            match next.reserve_observation_capacity(&observation_changes) {
                Ok(evicted) => evicted,
                Err(_) => return crate::state::SessionApplyResult::Rejected { reason: crate::state::SessionApplyRejection::InvalidInput },
            }
        } else { false };
        if let (Some(run_id), Some(context)) = (&run_id, delivery_context) {
            next.run_delivery_contexts.insert(run_id.clone(), context);
        }
        let mut result = next.apply_native_bound_with_work(binding, run_id, native_cursor, changes, work_pending);

        match &mut result {
            crate::state::SessionApplyResult::Applied(delta) => {
                let terminals = SessionShared::terminal_snapshots(delta, &next, |run_id| next.assistant_texts_for_run_id(run_id));
                if !self.retain_terminals(shared, &mut next, &terminals)
                    || !next.project_request_pending(request_pending, delta) {
                    return crate::state::SessionApplyResult::Rejected { reason: crate::state::SessionApplyRejection::InvalidInput };
                }
                self.state = Some(next.clone());
                shared.store_snapshot_state(next).await;
                if evicted {
                    shared.emit_terminals(terminals);
                    if let Some(source) = &shared.session_delta {
                        let mut terminal_delta = delta.clone();
                        terminal_delta.changes.retain(|change| matches!(change, SessionChange::RunPhaseChanged { phase, .. } if crate::state::terminal_run_phase(*phase)));
                        if !terminal_delta.changes.is_empty() { source.publish(terminal_delta); }
                        source.resync(delta.identity.clone(), delta.epoch, delta.seq);
                    }
                } else { shared.emit_session_delta(delta, terminals); }
            }
            crate::state::SessionApplyResult::Consumed { .. } => {
                self.state = Some(next.clone()); shared.store_snapshot_state(next).await;
            }
            _ => {}
        }

        if crate::trace::enabled() {
            crate::trace::log_unscoped("sessions.ingest.after", || serde_json::json!({
                "identity": crate::trace::identity_shape(identity), "evicted": evicted,
                "committed": matches!(&result, crate::state::SessionApplyResult::Applied(_) | crate::state::SessionApplyResult::Consumed { .. }),
                "after": self.state.as_ref().map(|state| crate::trace::view_shape(&state.view())),
            }));
        }
        result
    }

    async fn apply_recovery_to_state(
        &mut self,
        shared: &SessionShared,
        session_key: &str,
        provider: SessionProvider,
        identity: &SessionIdentity,
        source_binding: &SessionSourceBinding,
        binding: SessionEventBinding,
        run_id: Option<String>,
        native_cursor: Option<u64>,
        reason: crate::state::RecoveryReason,
    ) -> crate::state::SessionApplyResult {
        let state = match self.event_state(shared, session_key, provider, identity, source_binding)
        {
            Ok(state) => state,
            Err(result) => return result,
        };

        let mut next = state;
        let result = next.apply_native_recovery_bound(binding, run_id, native_cursor, reason);

        if let crate::state::SessionApplyResult::Applied(delta) = &result {
            let terminals = SessionShared::terminal_snapshots(delta, &next, |run_id| next.assistant_texts_for_run_id(run_id));
            self.state = Some(next.clone());
            shared.store_snapshot_state(next).await;
            shared.emit_session_delta(delta, terminals);
        }
        if crate::trace::enabled() {
            crate::trace::log_unscoped("sessions.ingest.recovery_after", || serde_json::json!({
                "identity": crate::trace::identity_shape(identity), "reason": reason,
                "committed": matches!(&result, crate::state::SessionApplyResult::Applied(_)),
                "after": self.state.as_ref().map(|state| crate::trace::view_shape(&state.view())),
            }));
        }

        result
    }

    fn event_state(
        &self,
        shared: &SessionShared,
        session_key: &str,
        provider: SessionProvider,
        identity: &SessionIdentity,
        source_binding: &SessionSourceBinding,
    ) -> Result<SessionState, crate::state::SessionApplyResult> {
        match &self.state {
            Some(state) if state.identity() == identity => {
                let mut state = state.clone();
                if state.bind_source(source_binding.clone()) {
                    Ok(state)
                } else {
                    Err(crate::state::SessionApplyResult::Rejected {
                        reason: crate::state::SessionApplyRejection::InvalidInput,
                    })
                }
            }
            Some(_) => Err(crate::state::SessionApplyResult::Rejected {
                reason: crate::state::SessionApplyRejection::InvalidInput,
            }),
            None => {
                if identity.session_key() != session_key || identity.provider() != provider {
                    return Err(crate::state::SessionApplyResult::Rejected {
                        reason: crate::state::SessionApplyRejection::InvalidInput,
                    });
                }
                SessionState::new(identity.clone(), shared.epoch)
                    .map(|state| state.with_source_binding(source_binding.clone()))
                    .map_err(|_| crate::state::SessionApplyResult::Rejected {
                        reason: crate::state::SessionApplyRejection::InvalidInput,
                    })
            }
        }
    }

    fn map_apply_result(identity: &SessionIdentity, result: crate::state::SessionApplyResult) -> SessionIngestOutcome {
        if crate::trace::enabled() {
            use crate::state::{SessionApplyRejection, SessionApplyResult};
            let summary = match &result {
                SessionApplyResult::Applied(delta) => serde_json::json!({
                    "outcome": "applied", "identity": crate::trace::identity_shape(&delta.identity),
                    "epoch": delta.epoch, "seq": delta.seq, "cursor": delta.cursor,
                    "changes": crate::trace::changes_shape(&delta.changes),
                }),
                SessionApplyResult::Consumed { cursor } => serde_json::json!({ "outcome": "consumed", "nativeCursor": cursor }),
                SessionApplyResult::Duplicate { cursor } => serde_json::json!({ "outcome": "duplicate", "nativeCursor": cursor }),
                SessionApplyResult::Stale { cursor, received } => serde_json::json!({ "outcome": "stale", "nativeCursor": cursor, "receivedNativeCursor": received }),
                SessionApplyResult::Gap { expected, received } => serde_json::json!({ "outcome": "gap", "expectedNativeCursor": expected, "receivedNativeCursor": received }),
                SessionApplyResult::Rejected { reason } => serde_json::json!({ "outcome": "rejected", "reason": match reason {
                    SessionApplyRejection::InvalidInput => "invalid_input",
                    SessionApplyRejection::InvalidChange => "invalid_change",
                    SessionApplyRejection::CursorConflict { .. } => "cursor_conflict",
                    SessionApplyRejection::SequenceExhausted => "sequence_exhausted",
                    SessionApplyRejection::EventBackpressure => "event_backpressure",
                    SessionApplyRejection::EventSinkUnavailable => "event_sink_unavailable",
                } }),
            };
            crate::trace::log_unscoped("sessions.ingest.outcome", || serde_json::json!({
                "identity": crate::trace::identity_shape(identity), "result": summary,
            }));
        }
        match result {
            crate::state::SessionApplyResult::Applied(delta) => {
                SessionIngestOutcome::Applied(delta)
            }
            crate::state::SessionApplyResult::Consumed { cursor } => SessionIngestOutcome::Consumed { cursor },
            crate::state::SessionApplyResult::Duplicate { cursor } => {
                SessionIngestOutcome::Duplicate { cursor }
            }
            crate::state::SessionApplyResult::Stale { cursor, received } => {
                SessionIngestOutcome::Stale { cursor, received }
            }
            crate::state::SessionApplyResult::Gap { expected, received } => {
                SessionIngestOutcome::Gap { expected, received }
            }
            crate::state::SessionApplyResult::Rejected { reason } => {
                SessionIngestOutcome::Rejected {
                    reason: format!("{:?}", reason),
                }
            }
        }
    }

    async fn handle_evict(
        &mut self,
        shared: &SessionShared,
        session_key: String,
    ) -> SessionEvictOutcome {
        if let Some(state) = &self.state { self.retire_deleted_receive(shared, state.identity()); }
        let had_lane_state = self.state.take().is_some();
        let had_snapshot_state = shared.clear_snapshot_state(&session_key).await;
        if had_lane_state || had_snapshot_state {
            SessionEvictOutcome::Evicted
        } else {
            SessionEvictOutcome::NotFound
        }
    }

    pub(super) async fn bind_matcha_session(
        &mut self,
        shared: &SessionShared,
        identity: &SessionIdentity,
        endpoint_session_id: Option<&str>,
    ) -> Result<String, timeline::UnavailableReason> {
        let session_id = shared.resolve_matcha_session_id(identity, endpoint_session_id, self.state.as_ref())?;
        if self.state.is_none() {
            self.state = shared.snapshot.load().states.get(&session_identity_lane_key(identity)).cloned();
        }
        if self.state.is_none() {
            self.state = SessionState::new(identity.clone(), shared.epoch).ok();
        }
        let state = self.state.as_mut().ok_or(timeline::UnavailableReason::MatchaIdentityInvalid)?;
        if state.native_session_id().is_none() {
            state.bind_endpoint_session_id(&session_id).map_err(|_| timeline::UnavailableReason::MatchaIdentityInvalid)?;
            shared.store_snapshot_state(state.clone()).await;
        }
        Ok(session_id)
    }

    async fn bind_matcha_send_command(
        &mut self,
        shared: &SessionShared,
        command: crate::send::SessionSendCommand,
    ) -> Result<crate::send::SessionSendCommand, SessionSendOutcome> {
        if command.identity.provider() != SessionProvider::MatchaAgent {
            return Ok(command);
        }
        let session_id = self.bind_matcha_session(shared, &command.identity, command.endpoint_session_id.as_deref())
            .await.map_err(|_| SessionSendOutcome::Rejected)?;
        command
            .with_endpoint_session_id(session_id)
            .map_err(|_| SessionSendOutcome::Rejected)
    }

    async fn bind_matcha_timeline_command(
        &mut self,
        shared: &SessionShared,
        command: timeline::Command,
    ) -> Result<timeline::Command, timeline::Outcome> {
        if command.provider() != timeline::Provider::Matcha {
            return Ok(command);
        }
        let session_id = self.bind_matcha_session(shared, command.identity(), command.endpoint_session_id())
            .await.map_err(timeline::Outcome::unavailable)?;
        command.with_endpoint_session_id(session_id).ok_or_else(|| {
            timeline::Outcome::unavailable(timeline::UnavailableReason::MatchaIdentityInvalid)
        })
    }

    async fn bind_matcha_content_command(
        &mut self,
        shared: &SessionShared,
        command: ContentCommand,
    ) -> Result<ContentCommand, ContentOutcome> {
        if command.provider() != timeline::Provider::Matcha {
            return Ok(command);
        }
        let session_id = self.bind_matcha_session(shared, command.identity(), command.endpoint_session_id())
            .await.map_err(ContentOutcome::unavailable)?;
        command.with_endpoint_session_id(session_id).ok_or_else(|| {
            ContentOutcome::unavailable(timeline::UnavailableReason::MatchaIdentityInvalid)
        })
    }

    async fn handle_create(
        &mut self,
        shared: &SessionShared,
        key: &str,
        command: SessionCreateCommand,
    ) -> SessionCreateOutcome {
        if session_identity_lane_key(&command.identity()) != key {
            return SessionCreateOutcome::Unknown;
        }
        let driver = match shared.running_session_driver(Some(command.endpoint().clone())) {
            Ok(driver) => driver,
            Err(RuntimeOperationFailure::Unsupported | RuntimeOperationFailure::Unavailable | RuntimeOperationFailure::HistoryRetryPending) => {
                return SessionCreateOutcome::Unknown;
            }
            Err(RuntimeOperationFailure::TargetRejected) => {
                return SessionCreateOutcome::TargetRejected;
            }
            Err(RuntimeOperationFailure::Unknown) => return SessionCreateOutcome::Unknown,
        };
        let Some(ops) = driver.session_ops() else {
            return SessionCreateOutcome::Unknown;
        };
        let identity = command.identity();
        match ops.create_session(command, shared.epoch).await {
            SessionCreateOutcome::Succeeded(mut view) => {
                if view.identity != identity { return SessionCreateOutcome::Unknown; }
                let Some(state) = state_from_view(&view) else {
                    return SessionCreateOutcome::Unknown;
                };
                self.state = Some(state.clone());
                shared.store_snapshot_state(state).await;
                session_ownership::enrich_views(
                    shared.ownership_reader.as_ref(),
                    std::slice::from_mut(&mut view),
                )
                .await;
                SessionCreateOutcome::Succeeded(view)
            }
            outcome => outcome,
        }
    }

    pub(super) async fn publish_work_pending(&mut self, shared: &SessionShared, pending: bool) -> bool {
        let Some(state) = &mut self.state else { return false; };
        if state.work_pending() == pending { return true; }
        let Ok(delta) = state.set_work_pending(pending) else { return false; };
        shared.store_snapshot_state(state.clone()).await;
        if let Some(delta) = delta { shared.emit_session_delta(&delta, Vec::new()); }
        true
    }

    pub(super) async fn resume_send(
        &mut self,
        shared: &SessionShared,
        command: crate::send::SessionSendCommand,
        cancellation: CancellationToken,
        reply: tokio::sync::oneshot::Sender<SessionSendOutcome>,
        call: Option<crate::call::SessionCall>,
    ) {
        if shared.terminal_delivery.is_stopping() {
            crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Unavailable).await;
            return;
        }
        if cancellation.is_cancelled() {
            crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Unavailable).await;
            return;
        }
        if command.identity.provider() == SessionProvider::OpenClaw && !self.request_send_allowed(shared, &command) {
            crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Rejected).await;
            return;
        }
        if command.execution_context.as_ref().is_some_and(|context| {
            !context.valid() || command.intent.is_some()
                || !command.idempotency_key.as_deref().is_some_and(|key| !key.is_empty() && key.len() <= 256
                    && key.trim() == key && !key.chars().any(char::is_control))
                || command.run_id.is_some()
        }) {
            crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Rejected).await;
            return;
        }
        if let Some(intent) = &command.intent {
            if command.clone().with_intent(intent.clone()).is_err() {
                crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Rejected).await;
                return;
            }
            match shared.running_session_driver(identity_endpoint(&command.identity)) {
                Ok(driver) if driver.session_ops().is_some_and(|ops| ops.supports_goal()) => {},
                Ok(_) => { crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Unsupported).await; return; },
                Err(failure) => { crate::call::reply(call.as_ref(), reply, send_driver_failure(failure)).await; return; },
            }
        }
        if let Some(context) = &command.execution_context {
            match shared.running_session_driver(identity_endpoint(&command.identity)) {
                Ok(driver) if driver.session_ops().is_some_and(|ops| ops.unsupported_task_budget(&context.budget).is_empty()) => {},
                Ok(_) => { crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Unsupported).await; return; },
                Err(failure) => { crate::call::reply(call.as_ref(), reply, send_driver_failure(failure)).await; return; },
            }
        }
        let provider = command.identity.provider();
        let session_key = command.identity.session_key.clone();
        let source_binding = command.source_binding.clone();
        let requested_run_id = command.request_run_identity().map(str::to_owned);
        let failure_run_id = if provider == SessionProvider::MatchaAgent { requested_run_id.clone() } else { None };
        let identity = Some(command.identity.clone());
        let binding = SessionEventBinding::new(command.identity.clone(), None);
        let command = match self.bind_matcha_send_command(shared, command).await {
            Ok(command) => command,
            Err(outcome) => {
                self.apply_send_outcome(
                    shared,
                    &session_key,
                    provider,
                    identity,
                    &source_binding,
                    binding,
                    &outcome,
                    failure_run_id,
                    None,
                )
                .await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
                return;
            }
        };

        let receive_identity = command.identity.clone();
        if crate::trace::enabled() {
            crate::trace::log_unscoped("sessions.send.receive_demand", || serde_json::json!({
                "identity": crate::trace::identity_shape(&receive_identity),
                "traceIdHash": command.trace_id().map(crate::trace::fingerprint),
                "requestedRunHash": requested_run_id.as_deref().map(crate::trace::fingerprint),
                "generation": shared.observation_generation(&receive_identity),
            }));
        }
        let (goal_demand, receive_demand_added) = if command.intent.is_some() {
            match self.prepare_goal_receive(shared, &receive_identity, command.endpoint_session_id.as_deref()) {
                Ok(demand) => (Some(demand), false),
                Err(failure) => { crate::call::reply(call.as_ref(), reply, send_driver_failure(failure)).await; return; }
            }
        } else {
            match self.prepare_send_receive(shared, &receive_identity, requested_run_id.as_deref()) {
                Ok(added) => (None, added),
                Err(failure) => { crate::call::reply(call.as_ref(), reply, send_driver_failure(failure)).await; return; }
            }
        };
        let Some(sender) = shared.completion_handle.get().cloned() else {
            if let Some((lease, _)) = &goal_demand {
                self.finish_goal_receive(shared, &receive_identity, lease, None);
            } else {
                self.send_receive_outcome(shared, &receive_identity, requested_run_id.as_deref(), receive_demand_added, &SessionSendOutcome::Unavailable);
            }
            self.close_if_idle(shared, &receive_identity);
            crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Unavailable).await;
            return;
        };
        let mut next = match self.event_state(shared, &session_key, provider, &receive_identity, &source_binding) {
            Ok(state) => state,
            Err(_) => {
                if let Some((lease, _)) = &goal_demand {
                    self.finish_goal_receive(shared, &receive_identity, lease, None);
                } else {
                    self.send_receive_outcome(shared, &receive_identity, requested_run_id.as_deref(), receive_demand_added, &SessionSendOutcome::Rejected);
                }
                self.close_if_idle(shared, &receive_identity);
                crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Rejected).await;
                return;
            }
        };
        let retain_context = requested_run_id.as_deref().is_none_or(|run_id|
            !next.has_terminal_run(run_id)
                || next.pending_terminals.iter().any(|pending| pending.snapshot.native_run_id == run_id));
        if retain_context && let (Some(run_id), Some(context)) = (&requested_run_id, &command.delivery_context) {
            next.run_delivery_contexts.entry(run_id.clone()).or_insert_with(|| context.clone());
        }
        if retain_context && let (Some(request_id), Some(context)) = (&requested_run_id, &command.execution_context) {
            if next.run_execution_contexts.get(request_id).is_some_and(|(_, existing)| existing != context) {
                self.send_receive_outcome(shared, &receive_identity, Some(request_id), receive_demand_added, &SessionSendOutcome::Rejected);
                self.close_if_idle(shared, &receive_identity);
                crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Rejected).await;
                return;
            }
            next.run_execution_contexts.insert(request_id.clone(), (request_id.clone(), context.clone()));
        }
        self.state = Some(next.clone());
        shared.store_snapshot_state(next).await;
        if provider == SessionProvider::OpenClaw && receive_demand_added
            && !self.publish_work_pending(shared, true).await {
            self.complete_send(shared, command, goal_demand, receive_demand_added, &SessionSendOutcome::Rejected).await;
            crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Rejected).await;
            return;
        }
        let producer = match self.completion_producer(shared) {
            Ok(producer) => producer,
            Err(()) => {
                self.complete_send(shared, command, goal_demand, receive_demand_added, &SessionSendOutcome::Rejected).await;
                crate::call::reply(call.as_ref(), reply, SessionSendOutcome::Rejected).await;
                return;
            }
        };
        let shared_for_tasks = shared.clone();
        let shared = shared.clone();
        let (task, _) = foundation::execution::OwnedTask::spawn(move |cancel| async move {
            let outcome = {
                let send = async {
                    if cancellation.is_cancelled() { return SessionSendOutcome::Unavailable; }
                    match shared.prepare_matcha_session_model_runtime(
                        &command.identity, command.endpoint_session_id.as_deref(), command.trace_id(), &cancellation,
                    ).await {
                        Ok(()) if cancellation.is_cancelled() => SessionSendOutcome::Unavailable,
                        Ok(()) => match shared.running_session_driver(identity_endpoint(&command.identity)) {
                            Ok(driver) => match driver.session_ops() {
                                Some(ops) => ops.send_session_cancellable(command.clone(), cancellation.clone()).await,
                                None => SessionSendOutcome::Unsupported,
                            },
                            Err(failure) => send_driver_failure(failure),
                        },
                        Err(outcome) => outcome,
                    }
                };
                tokio::pin!(send);
                tokio::select! {
                    outcome = &mut send => outcome,
                    _ = cancel.cancelled() => { cancellation.cancel(); send.await },
                }
            };
            match sender.reserve_control().await {
                Ok(permit) => {
                    let _ = permit.send(SessionCommand::Producing {
                        producer,
                        command: Box::new(SessionCommand::SendCompleted { command, goal_demand, receive_demand_added, outcome, reply, call }),
                    });
                }
                Err(_) => crate::call::reply(call.as_ref(), reply, outcome).await,
            }
        });
        let mut tasks = shared_for_tasks.read_tasks.lock().expect("session read tasks lock");
        tasks.retain(|task| task.try_lock().map_or(true, |task| !task.is_finished()));
        tasks.push(Arc::new(Mutex::new(task)));
    }

    async fn complete_send(&mut self, shared: &SessionShared, command: SessionSendCommand, goal_demand: Option<(String, Option<String>)>, receive_demand_added: bool, outcome: &SessionSendOutcome) {
        let identity = command.identity.clone();
        let requested = command.request_run_identity().map(str::to_owned);
        if let SessionSendOutcome::Queued { run_id } | SessionSendOutcome::Succeeded { run_id, .. } = outcome {
            if let Some(state) = &mut self.state {
                let retain_context = !state.has_terminal_run(run_id)
                    || state.pending_terminals.iter().any(|pending| &pending.snapshot.native_run_id == run_id);
                if retain_context {
                    if let Some(context) = &command.delivery_context {
                        state.run_delivery_contexts.entry(run_id.clone()).or_insert_with(|| context.clone());
                    }
                    if let (Some(requested), Some(context)) = (&requested, &command.execution_context) {
                        state.run_execution_contexts.insert(run_id.clone(), (requested.clone(), context.clone()));
                    }
                    for pending in &mut state.pending_terminals {
                        if &pending.snapshot.native_run_id == run_id {
                            if pending.snapshot.delivery_context.is_none() {
                                pending.snapshot.delivery_context = state.run_delivery_contexts.get(run_id).cloned();
                            }
                            pending.snapshot.native_request_id = requested.clone();
                            if let Some(context) = &command.execution_context {
                                pending.snapshot.execution_context = Some(context.clone());
                            }
                        }
                    }
                    shared.store_snapshot_state(state.clone()).await;
                }
            }
        }
        if let Some(requested) = &requested {
            let remove = receive_demand_added
                && !self.state.as_ref().is_some_and(|state| state.pending_terminals.iter().any(|pending| pending.snapshot.native_run_id == *requested)
                    || (identity.provider() == SessionProvider::OpenClaw
                        && matches!(outcome, SessionSendOutcome::Queued { run_id } | SessionSendOutcome::Succeeded { run_id, .. } if run_id == requested)))
                && !matches!(outcome, SessionSendOutcome::Unknown)
                && self.send_receive_run(&identity, outcome) != Some(requested.as_str())
                && self.state.as_ref().and_then(SessionState::active_run_id) != Some(requested.as_str());
            if remove && let Some(state) = &mut self.state {
                let delivery_removed = state.run_delivery_contexts.remove(requested).is_some();
                let execution_removed = state.run_execution_contexts.remove(requested).is_some();
                if delivery_removed || execution_removed {
                    shared.store_snapshot_state(state.clone()).await;
                }
            }
        }
        let replayed_goal = matches!(outcome, SessionSendOutcome::Succeeded { goal: Some(receipt), .. } if receipt.replayed == Some(true));
        let receive_outcome = if replayed_goal { &SessionSendOutcome::Rejected } else { outcome };
        if let Some((lease, _)) = &goal_demand {
            self.finish_goal_receive(shared, &identity, lease, Some(receive_outcome));
        } else {
            self.send_receive_outcome(shared, &identity, requested.as_deref(), receive_demand_added, receive_outcome);
        }
        if let Some(state) = &self.state { shared.receive_state(state, None); }
        if crate::trace::enabled() {
            crate::trace::log_unscoped("sessions.send.completed", || serde_json::json!({
                "identity": crate::trace::identity_shape(&identity), "traceIdHash": command.trace_id().map(crate::trace::fingerprint),
                "requestedRunHash": requested.as_deref().map(crate::trace::fingerprint),
                "returnedRunHash": match outcome {
                    SessionSendOutcome::Queued { run_id } | SessionSendOutcome::Succeeded { run_id, .. } => Some(crate::trace::fingerprint(run_id)),
                    _ => None,
                },
                "outcome": match outcome {
                    SessionSendOutcome::Queued { .. } => "queued", SessionSendOutcome::Succeeded { .. } => "succeeded",
                    SessionSendOutcome::Rejected => "rejected", SessionSendOutcome::Unavailable => "unavailable",
                    SessionSendOutcome::Unsupported => "unsupported", SessionSendOutcome::Unknown => "unknown",
                },
                "generation": shared.observation_generation(&identity),
            }));
        }
        if !replayed_goal {
            let other_execution = identity.provider() == SessionProvider::OpenClaw
                && self.state.as_ref().is_some_and(|state|
                    state.active_run_id().is_some_and(|run_id| Some(run_id) != requested.as_deref()));
            if !other_execution {
                self.apply_send_outcome(shared, identity.session_key(), identity.provider(), Some(identity.clone()), &command.source_binding,
                    SessionEventBinding::new(identity.clone(), None), outcome,
                    if identity.provider() == SessionProvider::MatchaAgent { requested } else { None }, command.delivery_context).await;
            }
        }
        if identity.provider() == SessionProvider::OpenClaw && receive_demand_added
            && matches!(outcome, SessionSendOutcome::Rejected | SessionSendOutcome::Unsupported)
            && !shared.session_execution_pending(&identity) {
            self.publish_work_pending(shared, false).await;
        }
        if command.intent.is_some() && matches!(outcome, SessionSendOutcome::Succeeded { .. } | SessionSendOutcome::Unknown) {
            self.refresh_goal(shared, &identity);
        } else if identity.provider() == SessionProvider::OpenClaw {
            self.sync_after_terminal(shared, &identity, false);
        } else {
            self.close_if_idle(shared, &identity);
        }
    }

    pub(super) async fn apply_send_outcome(
        &mut self,
        shared: &SessionShared,
        session_key: &str,
        provider: SessionProvider,
        identity: Option<SessionIdentity>,
        source_binding: &SessionSourceBinding,
        binding: Option<SessionEventBinding>,
        outcome: &SessionSendOutcome,
        failure_run_id: Option<String>,
        delivery_context: Option<SessionDeliveryContext>,
    ) {
        let (Some(identity), Some(binding)) = (identity, binding) else {
            return;
        };
        if provider == SessionProvider::OpenClaw
            && matches!(outcome, SessionSendOutcome::Succeeded { status: SessionSendStatus::Started, .. })
            && self.state.as_ref().and_then(SessionState::active_run_id).is_some()
        {
            return;
        }
        let (run_id, mut runtime) = match send_outcome_runtime(outcome, failure_run_id) {
            Some(projection) => projection,
            None => return,
        };
        if matches!(outcome, SessionSendOutcome::Queued { .. } | SessionSendOutcome::Succeeded { .. })
            && run_id.as_deref().is_some_and(|run_id| shared.received_terminal(&identity, run_id)) {
            return;
        }
        if !crate::state::terminal_run_phase(runtime.phase)
            && shared.observation_failure(&identity).is_some()
        {
            runtime.issue = Some(RuntimeIssue::Unknown);
            runtime.run_progress = None;
            runtime.runtime_activity = None;
        }
        let delivery_context = match outcome {
            SessionSendOutcome::Queued { .. } | SessionSendOutcome::Succeeded { .. } => {
                delivery_context
            }
            _ => None,
        };
        let _ = self
            .apply_changes_to_state(
                shared,
                session_key,
                provider,
                &identity,
                source_binding,
                binding,
                run_id,
                None,
                vec![SessionChange::RuntimeChanged { runtime }],
                delivery_context,
                None,
            )
            .await;
    }

    async fn handle_delete(
        &mut self,
        shared: &SessionShared,
        lane_key: &str,
        command: crate::delete::SessionDeleteCommand,
    ) -> SessionDeleteOutcome {
        if command.identity.validate().is_err()
            || command.identity.endpoint
                != crate::state::SessionEndpoint::local(command.identity.provider())
        {
            return SessionDeleteOutcome::TargetRejected;
        }
        let Some(endpoint) = identity_endpoint(&command.identity) else {
            return SessionDeleteOutcome::TargetRejected;
        };
        let driver = match shared.running_session_driver(Some(endpoint)) {
            Ok(driver) => driver,
            Err(_) => return SessionDeleteOutcome::Unknown,
        };
        let Some(ops) = driver.session_ops() else {
            return SessionDeleteOutcome::Unknown;
        };
        let identity = command.identity.clone();
        let outcome = ops.delete_session(command).await;
        if outcome == SessionDeleteOutcome::Succeeded {
            self.retire_deleted_receive(shared, &identity);
            self.state = None;
            shared.clear_snapshot_state(lane_key).await;
        }
        outcome
    }

    async fn handle_rename(
        &mut self,
        shared: &SessionShared,
        command: crate::rename::SessionRenameCommand,
    ) -> SessionRenameOutcome {
        if command.identity.validate().is_err()
            || command.identity.endpoint
                != crate::state::SessionEndpoint::local(command.identity.provider())
        {
            return SessionRenameOutcome::TargetRejected;
        }
        let Some(endpoint) = identity_endpoint(&command.identity) else {
            return SessionRenameOutcome::TargetRejected;
        };
        let driver = match shared.running_session_driver(Some(endpoint)) {
            Ok(driver) => driver,
            Err(_) => return SessionRenameOutcome::Unknown,
        };
        let Some(ops) = driver.session_ops() else {
            return SessionRenameOutcome::Unknown;
        };
        ops.rename_session(command).await
    }

    async fn handle_approval(
        &mut self,
        shared: &SessionShared,
        command: crate::approval::SessionApprovalCommand,
    ) -> SessionApprovalOutcome {
        let driver = match shared.running_session_driver(command.endpoint.runtime_endpoint()) {
            Ok(driver) => driver,
            Err(RuntimeOperationFailure::Unsupported) => {
                return SessionApprovalOutcome::Unsupported;
            }
            Err(RuntimeOperationFailure::Unavailable | RuntimeOperationFailure::HistoryRetryPending) => {
                return SessionApprovalOutcome::Unavailable;
            }
            Err(RuntimeOperationFailure::TargetRejected | RuntimeOperationFailure::Unknown) => {
                return SessionApprovalOutcome::Unavailable;
            }
        };
        let Some(ops) = driver.session_ops() else {
            return SessionApprovalOutcome::Unsupported;
        };
        ops.respond_to_approval(command).await
    }

    async fn handle_permission(
        &mut self,
        shared: &SessionShared,
        command: crate::session_permission::SessionPermissionCommand,
    ) -> SessionPermissionOutcome {
        let Some(endpoint) = command.endpoint.runtime_endpoint() else {
            return SessionPermissionOutcome::unsupported();
        };
        let driver = match shared.running_session_driver(Some(endpoint)) {
            Ok(driver) => driver,
            Err(RuntimeOperationFailure::Unsupported) => {
                return SessionPermissionOutcome::unsupported();
            }
            Err(RuntimeOperationFailure::Unavailable | RuntimeOperationFailure::HistoryRetryPending) => {
                return SessionPermissionOutcome::Unavailable;
            }
            Err(RuntimeOperationFailure::TargetRejected) => {
                return SessionPermissionOutcome::Rejected;
            }
            Err(RuntimeOperationFailure::Unknown) => {
                return SessionPermissionOutcome::Unknown;
            }
        };
        let Some(ops) = driver.session_ops() else {
            return SessionPermissionOutcome::unsupported();
        };
        ops.session_permission(command).await
    }

    async fn handle_model_selection(
        &mut self,
        shared: &SessionShared,
        command: crate::model_selection::SessionModelSelectionCommand,
    ) -> SessionModelSelectionOutcome {
        let trace_context = (crate::trace::enabled() && command.endpoint == NativeEndpoint::MatchaAgentLocal)
            .then(|| (command.trace_id.clone(), command.session_key.clone(), command.model_selection_id.clone()));
        let trace = |stage, category| {
            if let Some((trace_id, session_key, selection_id)) = &trace_context {
                crate::trace::log(stage, trace_id.as_deref(), || serde_json::json!({
                    "sessionHash": crate::trace::fingerprint(session_key),
                    "selectionHash": crate::trace::fingerprint(selection_id),
                    "category": category,
                }));
            }
        };
        let trace_outcome = |stage, outcome: &SessionModelSelectionOutcome| {
            trace(stage, match outcome {
                SessionModelSelectionOutcome::Succeeded { .. } => "succeeded",
                SessionModelSelectionOutcome::TargetRejected { reason, .. } => match reason {
                    SessionModelSelectionRejection::MatchaProviderRuntimeUnavailable => "provider_runtime_unavailable",
                    _ => reason.as_str(),
                },
                SessionModelSelectionOutcome::OutcomeUnknown => "outcome_unknown",
                SessionModelSelectionOutcome::Unsupported => "unsupported",
                SessionModelSelectionOutcome::Unavailable => "unavailable",
            });
        };
        trace("runtime.matcha.model-selection.bind.start", "binding");
        let command = match shared.bind_matcha_model_selection_command(command) {
            Ok(command) => command,
            Err(outcome) => {
                trace_outcome("runtime.matcha.model-selection.bind.failed", &outcome);
                return outcome;
            }
        };
        let Some(endpoint) = command.endpoint.runtime_endpoint() else {
            trace("runtime.matcha.model-selection.driver.failed", "endpoint_unsupported");
            return SessionModelSelectionOutcome::Unsupported;
        };
        trace("runtime.matcha.model-selection.driver.start", "checking");
        if let Err(failure) = shared
            .running_session_driver(Some(endpoint.clone()))
            .map(|_| ())
        {
            trace("runtime.matcha.model-selection.driver.failed", match failure {
                RuntimeOperationFailure::Unsupported => "unsupported",
                RuntimeOperationFailure::Unavailable => "unavailable",
                RuntimeOperationFailure::HistoryRetryPending => "history_retry_pending",
                RuntimeOperationFailure::TargetRejected => "target_rejected",
                RuntimeOperationFailure::Unknown => "outcome_unknown",
            });
            return match failure {
                RuntimeOperationFailure::Unsupported => SessionModelSelectionOutcome::Unsupported,
                RuntimeOperationFailure::Unavailable | RuntimeOperationFailure::HistoryRetryPending => SessionModelSelectionOutcome::Unavailable,
                RuntimeOperationFailure::TargetRejected => {
                    SessionModelSelectionOutcome::target_rejected(
                        SessionModelSelectionRejection::RuntimeTargetRejected,
                    )
                }
                RuntimeOperationFailure::Unknown => SessionModelSelectionOutcome::OutcomeUnknown,
            };
        }
        trace("runtime.matcha.model-selection.resolve.start", "resolving");
        let command = match shared.resolve_session_model_selection(command).await {
            Ok(command) => command,
            Err(outcome) => {
                trace_outcome("runtime.matcha.model-selection.resolve.failed", &outcome);
                return outcome;
            }
        };
        let diagnostic = command.diagnostic.clone();
        let driver = match shared.running_session_driver(Some(endpoint)) {
            Ok(driver) => driver,
            Err(RuntimeOperationFailure::Unsupported) => {
                trace("runtime.matcha.model-selection.dispatch.failed", "unsupported");
                return SessionModelSelectionOutcome::Unsupported;
            }
            Err(RuntimeOperationFailure::Unavailable | RuntimeOperationFailure::HistoryRetryPending) => {
                trace("runtime.matcha.model-selection.dispatch.failed", "unavailable");
                return SessionModelSelectionOutcome::Unavailable;
            }
            Err(RuntimeOperationFailure::TargetRejected) => {
                trace("runtime.matcha.model-selection.dispatch.failed", "target_rejected");
                return SessionModelSelectionOutcome::target_rejected(
                    SessionModelSelectionRejection::RuntimeTargetRejected,
                );
            }
            Err(RuntimeOperationFailure::Unknown) => {
                trace("runtime.matcha.model-selection.dispatch.failed", "outcome_unknown");
                return SessionModelSelectionOutcome::OutcomeUnknown;
            }
        };
        let Some(ops) = driver.session_ops() else {
            trace("runtime.matcha.model-selection.dispatch.failed", "session_ops_unsupported");
            return SessionModelSelectionOutcome::Unsupported;
        };
        trace("runtime.matcha.model-selection.dispatch.start", "dispatching");
        let outcome = ops.select_session_model(command)
            .await
            .with_diagnostic(diagnostic);
        trace_outcome("runtime.matcha.model-selection.dispatch.result", &outcome);
        outcome
    }

    async fn handle_query(&mut self, shared: &SessionShared, query: SessionQuery) {
        let Ok((query, call, _producer)) = crate::call::query_parts(query).await else {
            return;
        };
        match query {
            SessionQuery::BoundaryOutcome { outcome, reply, .. } => {
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            SessionQuery::EventsSubscribed { reply } => {
                crate::call::reply(call.as_ref(), reply, ()).await;
            }
            SessionQuery::ListSessions { reply } => {
                crate::call::reply(call.as_ref(), reply, shared.list_session_views().await).await;
            }
            SessionQuery::GetSession { session_key, reply } => {
                crate::call::reply(call.as_ref(), reply, shared.get_session_view(&session_key).await).await;
            }
            SessionQuery::PendingApprovals { command, reply } => {
                let outcome = shared.handle_pending_approvals(command).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            SessionQuery::PendingQuestions { command, reply } => {
                let outcome = self.handle_pending_questions(shared, command).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            SessionQuery::Observe { command, reply } => self.observe(shared, command, reply, call).await,
            SessionQuery::Timeline { command, mut reply } => {
                let command = match self.bind_matcha_timeline_command(shared, command).await {
                    Ok(command) => command,
                    Err(outcome) => { crate::call::reply(call.as_ref(), reply, outcome).await; return; }
                };
                if command.direction() == timeline::Direction::Latest {
                    self.latest_timeline(shared, command, reply, call).await;
                } else {
                    let shared_for_tasks = shared.clone();
                    let shared = shared.clone();
                    // Pagination is a read, never a replacement for the latest running state.
                    let identity = command.identity().clone();
                    let watermark = |state: &SessionState| (state.epoch(), state.seq(), state.cursor());
                    let committed = self.state.as_ref().map(watermark);
                    let (task, _) = foundation::execution::OwnedTask::spawn(move |cancel| async move {
                        let read = async {
                            let mut outcome = shared.handle_timeline(command).await;
                            if let timeline::Outcome::Complete(view) | timeline::Outcome::Incomplete(view) = &mut outcome {
                                let snapshot = shared.snapshot.load();
                                if let Some(current) = snapshot.states.get(&session_identity_lane_key(&identity)).map(watermark).or(committed) {
                                    (view.epoch, view.seq, view.cursor) = current;
                                }
                            }
                            session_ownership::enrich_timeline(shared.ownership_reader.as_ref(), &mut outcome).await;
                            outcome
                        };
                        let outcome = tokio::select! {
                            biased;
                            _ = cancel.cancelled() => return,
                            _ = reply.closed() => timeline::Outcome::unavailable(timeline::UnavailableReason::RuntimeUnavailable),
                            outcome = read => outcome,
                        };
                        crate::call::reply(call.as_ref(), reply, outcome).await;
                    });
                    let mut tasks = shared_for_tasks.read_tasks.lock().expect("session read tasks lock");
                    tasks.retain(|task| task.try_lock().map_or(true, |task| !task.is_finished()));
                    tasks.push(Arc::new(Mutex::new(task)));
                }
            }
            SessionQuery::Content { command, mut reply } => {
                let outcome = match self.bind_matcha_content_command(shared, command).await {
                    Ok(command) => tokio::select! {
                        biased;
                        _ = reply.closed() => ContentOutcome::unavailable(timeline::UnavailableReason::RuntimeUnavailable),
                        outcome = shared.handle_content(command) => outcome,
                    },
                    Err(outcome) => outcome,
                };
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            SessionQuery::History { command, mut reply } => {
                let outcome = tokio::select! {
                    biased;
                    _ = reply.closed() => SessionHistoryOutcome::Failed(SessionHistoryFailure::Unavailable),
                    outcome = shared.handle_session_history(command) => outcome,
                };
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            SessionQuery::Catalog { command, mut reply } => {
                let outcome = tokio::select! {
                    biased;
                    _ = reply.closed() => SessionCatalogOutcome::Unavailable,
                    outcome = shared.handle_session_catalog(command) => outcome,
                };
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            query @ (SessionQuery::ReadRun { .. } | SessionQuery::ExecutionResult { .. } | SessionQuery::Abort { .. } | SessionQuery::Thinking { .. } | SessionQuery::Audited { .. } | SessionQuery::Producing { .. }) => query.send_unavailable(),
        }
    }
}

impl OwnerSpec for SessionOwner {
    const PENDING_LIFECYCLE: bool = true;

    type Command = SessionCommand;
    type Query = SessionQuery;
    type Key = String;
    type Shared = SessionShared;
    type GlobalState = ();
    type LaneState = SessionLane;

    fn split(self) -> (Self::Shared, Self::GlobalState) {
        (self.shared, ())
    }

    fn route_command(command: &Self::Command) -> CommandRoute<Self::Key> {
        command.route()
    }

    fn route_query(query: &Self::Query) -> QueryRoute<Self::Key> {
        query.route()
    }

    fn open_lane(shared: &Self::Shared, key: &Self::Key) -> Self::LaneState {
        shared.open_lane(key)
    }

    fn keyed_command_ready(
        shared: &Self::Shared,
        key: &Self::Key,
        lane: &Self::LaneState,
        command: &Self::Command,
    ) -> bool {
        let _ = key;
        !command.requires_terminal_settlement() || (!lane.has_pending_completions()
            && !lane.state.as_ref().is_some_and(|state| {
                !state.pending_terminals.is_empty() || shared.terminal_sync_pending(state.identity())
            }))
    }

    fn lane_has_pending(
        shared: &Self::Shared,
        _key: &Self::Key,
        lane: &Self::LaneState,
    ) -> bool {
        lane.has_pending_completions() || lane.state.as_ref().is_some_and(|state| {
            !state.pending_terminals.is_empty() || shared.terminal_sync_pending(state.identity())
        }) || shared.read_tasks.lock().expect("session read tasks lock").iter()
            .any(|task| task.try_lock().map_or(true, |task| !task.is_finished()))
    }

    async fn handle_keyed_command(
        shared: Self::Shared,
        key: Self::Key,
        lane: &mut Self::LaneState,
        command: Self::Command,
    ) {
        lane.handle_command(&shared, key, command).await;
    }

    async fn handle_global_command(
        shared: Self::Shared,
        _state: &mut Self::GlobalState,
        command: Self::Command,
    ) {
        shared.handle_global_command(command).await;
    }

    async fn handle_direct_query(shared: Self::Shared, query: Self::Query) {
        let Ok((query, call, _producer)) = crate::call::query_parts(query).await else {
            return;
        };
        match query {
            SessionQuery::BoundaryOutcome { outcome, reply, .. } => {
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            SessionQuery::EventsSubscribed { reply } => {
                crate::call::reply(call.as_ref(), reply, ()).await;
            }
            SessionQuery::ListSessions { reply } => {
                crate::call::reply(call.as_ref(), reply, shared.list_session_views().await).await;
            }
            SessionQuery::GetSession { session_key, reply } => {
                crate::call::reply(call.as_ref(), reply, shared.get_session_view(&session_key).await).await;
            }
            SessionQuery::ReadRun { command, mut reply } => {
                let outcome = tokio::select! {
                    biased;
                    _ = reply.closed() => crate::execution::SessionRunReadOutcome::Unavailable,
                    outcome = shared.read_run(command) => outcome,
                };
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            SessionQuery::ExecutionResult { command, mut reply } => {
                let outcome = tokio::select! {
                    biased;
                    _ = reply.closed() => None,
                    outcome = shared.handle_execution_result(command) => outcome,
                };
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            SessionQuery::Abort { command, reply } => {
                let outcome: SessionAbortOutcome = shared.handle_abort(command).await;
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            SessionQuery::Thinking { command, reply } => {
                let outcome = if matches!(command.action, crate::thinking::SessionThinkingAction::Get) {
                    let state = command.scope.identity().and_then(|identity| {
                        shared
                            .snapshot
                            .load()
                            .states
                            .get(&session_identity_lane_key(identity))
                            .cloned()
                    });
                    shared.handle_thinking(command, state.as_ref(), false).await
                } else {
                    crate::thinking::SessionThinkingOutcome::Rejected(command.runtime())
                };
                crate::call::reply(call.as_ref(), reply, outcome).await;
            }
            query => query.send_unavailable(),
        }
    }

    async fn handle_keyed_query(
        shared: Self::Shared,
        _key: Self::Key,
        lane: &mut Self::LaneState,
        query: Self::Query,
    ) {
        lane.handle_query(&shared, query).await;
    }

    async fn handle_global_query(
        shared: Self::Shared,
        _state: &mut Self::GlobalState,
        query: Self::Query,
    ) {
        shared.handle_global_query(query).await;
    }

    async fn handle_exclusive_query(
        shared: Self::Shared,
        state: &mut Self::GlobalState,
        query: Self::Query,
    ) {
        Self::handle_global_query(shared, state, query).await;
    }

    async fn shutdown(
        shared: Self::Shared,
        _state: &mut Self::GlobalState,
        lanes: Vec<(Self::Key, Self::LaneState)>,
    ) {
        shared.shutdown_observations().await;
        let tasks = shared.read_tasks.lock().expect("session read tasks lock").clone();
        for task in tasks { let _ = task.lock().await.cancel_and_join().await; }
        shared.read_tasks.lock().expect("session read tasks lock").clear();
        let mut terminal = shared.terminal_delivery.task.lock().await;
        if let Some(task) = terminal.as_mut() { let _ = task.cancel_and_join().await; }
        terminal.take();
        for (_key, lane) in lanes {
            if let Some(state) = lane.state {
                shared.store_snapshot_state(state).await;
            }
        }
    }
}

fn send_driver_failure(failure: RuntimeOperationFailure) -> SessionSendOutcome {
    match failure {
        RuntimeOperationFailure::Unsupported => SessionSendOutcome::Unsupported,
        RuntimeOperationFailure::Unavailable | RuntimeOperationFailure::HistoryRetryPending => SessionSendOutcome::Unavailable,
        RuntimeOperationFailure::TargetRejected => SessionSendOutcome::Rejected,
        RuntimeOperationFailure::Unknown => SessionSendOutcome::Unknown,
    }
}

fn provider_session_endpoint(endpoint: NativeEndpoint) -> ProviderSessionEndpoint {
    match endpoint {
        NativeEndpoint::OpenClawLocal | NativeEndpoint::Unsupported => {
            ProviderSessionEndpoint::OpenClawLocal
        }
        NativeEndpoint::MatchaAgentLocal => ProviderSessionEndpoint::MatchaAgentLocal,
    }
}

fn host_session_endpoint(endpoint: ProviderSessionEndpoint) -> NativeEndpoint {
    match endpoint {
        ProviderSessionEndpoint::OpenClawLocal => NativeEndpoint::OpenClawLocal,
        ProviderSessionEndpoint::MatchaAgentLocal => NativeEndpoint::MatchaAgentLocal,
    }
}

async fn matcha_provider_runtime_config(
    selection: &ProviderSessionModelSelection,
    private_resolver: &StdMutex<Arc<dyn ConnectorSecretResolverPort>>,
) -> Result<MatchaProviderRuntimeConfig, SessionModelSelectionOutcome> {
    trace_matcha_selection("runtime.matcha.model-selection.prepare.selected", selection, "selected");
    let api_key = match selection.auth_mode {
        "local" => None,
        "api_key" => Some(matcha_provider_api_key(selection, private_resolver).await?),
        _ => {
            trace_matcha_selection("runtime.matcha.model-selection.prepare.failed", selection, "auth_unsupported");
            return Err(
                SessionModelSelectionOutcome::target_rejected_with_diagnostic(
                    SessionModelSelectionRejection::MatchaProviderRuntimeUnavailable,
                    Some(selection_diagnostic(selection)),
                ),
            );
        }
    };
    let base_url = selection.account_endpoint.clone();
    let result = match selection.protocol {
        Some("anthropic_messages") => {
            Ok(MatchaProviderRuntimeConfig::AnthropicMessages { base_url, api_key })
        }
        Some("google_generative_ai") => {
            Ok(MatchaProviderRuntimeConfig::GoogleGenerativeAi { base_url, api_key })
        }
        Some("open_ai_completions") => {
            Ok(MatchaProviderRuntimeConfig::OpenAiChatCompletions { base_url, api_key })
        }
        Some("open_ai_responses") => {
            Ok(MatchaProviderRuntimeConfig::OpenAiResponses { base_url, api_key })
        }
        _ => {
            trace_matcha_selection("runtime.matcha.model-selection.prepare.failed", selection, "protocol_unsupported");
            Err(
                SessionModelSelectionOutcome::target_rejected_with_diagnostic(
                    SessionModelSelectionRejection::MatchaProviderRuntimeUnavailable,
                    Some(selection_diagnostic(selection)),
                ),
            )
        }
    };
    if result.is_ok() {
        trace_matcha_selection("runtime.matcha.model-selection.prepare.succeeded", selection, "prepared");
    }
    result
}

async fn matcha_provider_api_key(
    selection: &ProviderSessionModelSelection,
    private_resolver: &StdMutex<Arc<dyn ConnectorSecretResolverPort>>,
) -> Result<MatchaProviderSecret, SessionModelSelectionOutcome> {
    let diagnostic = Some(selection_diagnostic(selection));
    let reference = selection.credential_ref.as_ref().ok_or_else(|| {
        trace_matcha_selection("runtime.matcha.model-selection.prepare.failed", selection, "credential_reference_missing");
        SessionModelSelectionOutcome::target_rejected_with_diagnostic(
            SessionModelSelectionRejection::MatchaProviderRuntimeUnavailable,
            diagnostic.clone(),
        )
    })?;
    let reference =
        ConnectorSecretRef::try_new(reference.as_str()).map_err(|InvalidConnectorSecretRef| {
            trace_matcha_selection("runtime.matcha.model-selection.prepare.failed", selection, "credential_reference_invalid");
            SessionModelSelectionOutcome::target_rejected_with_diagnostic(
                SessionModelSelectionRejection::MatchaProviderRuntimeUnavailable,
                diagnostic.clone(),
            )
        })?;
    let resolver = private_resolver
        .lock()
        .expect("Session private resolver lock poisoned")
        .clone();
    trace_matcha_selection("runtime.matcha.model-selection.credential.resolve.start", selection, "credential_reference_valid");
    let resolved = resolver.resolve(&reference).await.map_err(|_| {
        trace_matcha_selection("runtime.matcha.model-selection.credential.resolve.failed", selection, "credential_resolver_error");
        SessionModelSelectionOutcome::target_rejected_with_diagnostic(
            SessionModelSelectionRejection::MatchaProviderRuntimeUnavailable,
            diagnostic.clone(),
        )
    })?;
    trace_matcha_selection("runtime.matcha.model-selection.credential.resolve.result", selection, match &resolved {
        ConnectorSecretResolution::Resolved { .. } => "resolved",
        ConnectorSecretResolution::NotFound { .. } => "credential_not_found",
        ConnectorSecretResolution::Unavailable { .. } => "credential_unavailable",
    });
    let ConnectorSecretResolution::Resolved { value, .. } = resolved else {
        return Err(
            SessionModelSelectionOutcome::target_rejected_with_diagnostic(
                SessionModelSelectionRejection::MatchaProviderRuntimeUnavailable,
                diagnostic,
            ),
        );
    };
    let secret = connector_secret_to_string(&value).map_err(|outcome| {
        trace_matcha_selection("runtime.matcha.model-selection.prepare.failed", selection, "invalid_utf8");
        outcome
    })?;
    let secret = MatchaProviderSecret::new(secret).map_err(|_| {
        trace_matcha_selection("runtime.matcha.model-selection.prepare.failed", selection, "credential_secret_invalid");
        SessionModelSelectionOutcome::target_rejected_with_diagnostic(
            SessionModelSelectionRejection::MatchaProviderRuntimeUnavailable,
            Some(selection_diagnostic(selection)),
        )
    })?;
    trace_matcha_selection("runtime.matcha.model-selection.credential.validated", selection, "valid");
    Ok(secret)
}

fn trace_matcha_selection(
    stage: &'static str,
    selection: &ProviderSessionModelSelection,
    category: &'static str,
) {
    crate::trace::log(stage, selection.trace_id.as_deref(), || serde_json::json!({
        "category": category,
        "sessionHash": crate::trace::fingerprint(&selection.session_key),
        "endpointSessionIdHash": selection.endpoint_session_id.as_deref().map(crate::trace::fingerprint),
        "selectionHash": crate::trace::fingerprint(&selection.model_selection_id),
        "accountHash": crate::trace::fingerprint(&selection.account_id),
        "modelHash": crate::trace::fingerprint(&selection.model_id),
        "credentialReferencePresent": selection.credential_ref.is_some(),
        "credentialReferenceHash": selection.credential_ref.as_deref().map(crate::trace::fingerprint),
        "credentialReferenceValid": match category {
            "credential_reference_missing" | "credential_reference_invalid" => Some(false),
            "credential_reference_valid" | "credential_resolver_error" | "resolved"
                | "credential_not_found" | "credential_unavailable" | "invalid_utf8"
                | "credential_secret_invalid" | "valid" => Some(true),
            _ => None,
        },
        "protocol": match selection.protocol {
            Some(value @ ("anthropic_messages" | "google_generative_ai" | "open_ai_completions" | "open_ai_responses")) => value,
            None => "missing",
            _ => "unknown",
        },
        "authMode": match selection.auth_mode {
            value @ ("api_key" | "token" | "cli_reuse" | "oauth_browser" | "oauth_device" | "local") => value,
            _ => "unknown",
        },
    }));
}

fn selection_diagnostic(
    selection: &ProviderSessionModelSelection,
) -> SessionModelSelectionDiagnostic {
    SessionModelSelectionDiagnostic::new(
        selection.account_id.clone(),
        selection.model_id.clone(),
        selection.protocol,
        selection.auth_mode,
    )
}

fn connector_secret_to_string(
    value: &ConnectorSecretValue,
) -> Result<String, SessionModelSelectionOutcome> {
    let mut secret = None;
    value.with_private_bytes(|bytes| {
        secret = std::str::from_utf8(bytes).ok().map(str::to_owned);
    });
    secret.ok_or(SessionModelSelectionOutcome::Unavailable)
}

fn session_model_runtime_failure(outcome: SessionModelSelectionOutcome) -> SessionSendOutcome {
    match outcome {
        SessionModelSelectionOutcome::Succeeded { .. } => SessionSendOutcome::Unknown,
        SessionModelSelectionOutcome::TargetRejected {
            reason: SessionModelSelectionRejection::MatchaProviderRuntimeUnavailable,
            ..
        } => SessionSendOutcome::Unavailable,
        SessionModelSelectionOutcome::TargetRejected { .. } => SessionSendOutcome::Rejected,
        SessionModelSelectionOutcome::OutcomeUnknown => SessionSendOutcome::Unknown,
        SessionModelSelectionOutcome::Unsupported => SessionSendOutcome::Unsupported,
        SessionModelSelectionOutcome::Unavailable => SessionSendOutcome::Unavailable,
    }
}

fn send_outcome_runtime(
    outcome: &SessionSendOutcome,
    failure_run_id: Option<String>,
) -> Option<(Option<String>, RuntimeView)> {
    let (run_id, phase, issue) = match outcome {
        SessionSendOutcome::Queued { run_id } => (Some(run_id.clone()), RunPhase::Queued, None),
        SessionSendOutcome::Succeeded { run_id, status: SessionSendStatus::Started, .. } => {
            (Some(run_id.clone()), RunPhase::Started, None)
        }
        SessionSendOutcome::Succeeded { status: SessionSendStatus::InFlight | SessionSendStatus::Ok, .. } => return None,
        SessionSendOutcome::Rejected => (
            failure_run_id,
            RunPhase::Failed,
            Some(RuntimeIssue::Rejected),
        ),
        SessionSendOutcome::Unavailable => (
            failure_run_id,
            RunPhase::Failed,
            Some(RuntimeIssue::Unavailable),
        ),
        SessionSendOutcome::Unknown => return None,
        SessionSendOutcome::Unsupported => return None,
    };
    let active_run_id = match phase {
        RunPhase::Cancelled | RunPhase::Completed | RunPhase::Failed | RunPhase::Interrupted => {
            None
        }
        _ => run_id.clone(),
    };
    Some((
        run_id.clone(),
        RuntimeView {
            phase,
            active_run_id,
            issue,
            run_progress: None,
            runtime_activity: None,
            error_detail: None,
        },
    ))
}

fn timeline_driver_failure(failure: RuntimeOperationFailure) -> timeline::UnavailableReason {
    match failure {
        RuntimeOperationFailure::Unsupported => timeline::UnavailableReason::RuntimeUnsupported,
        RuntimeOperationFailure::Unavailable | RuntimeOperationFailure::HistoryRetryPending => timeline::UnavailableReason::RuntimeUnavailable,
        RuntimeOperationFailure::TargetRejected => {
            timeline::UnavailableReason::RuntimeTargetRejected
        }
        RuntimeOperationFailure::Unknown => timeline::UnavailableReason::RuntimeUnknown,
    }
}

fn identity_endpoint(identity: &SessionIdentity) -> Option<RuntimeEndpoint> {
    RuntimeEndpoint::try_new(identity.provider().as_str(), &identity.endpoint.runtime_instance_id).ok()
}

fn state_from_view(view: &SessionView) -> Option<SessionState> {
    let facts = SessionFacts {
        run_timings: view.run_timings.clone(),
        items: view.items.clone(),
        tools: view.tools.clone(),
        approvals: view.approvals.clone(),
        runtime: view.runtime.clone(),
        window: view.window.clone(),
        completeness: view.completeness.clone(),
    };
    SessionState::from_view_parts(view.identity.clone(), view.epoch, view.seq, view.cursor, facts)
        .ok()?
        .with_endpoint_session_id(view.endpoint_session_id.clone())
        .ok()?
        .with_goal(view.goal.clone())
        .ok()
}

fn catalog_state(entry: &SessionCatalogEntry, epoch: u64) -> Option<SessionState> {
    let endpoint = NativeEndpoint::from_runtime_endpoint(entry.endpoint.clone());
    let identity = SessionIdentity::new(
        entry.key.clone(),
        endpoint.provider(),
        entry.agent_id.clone(),
    )?;
    SessionState::new(identity, epoch)
        .ok()?
        .with_endpoint_session_id(Some(entry.endpoint_session_id.clone()))
        .ok()
}

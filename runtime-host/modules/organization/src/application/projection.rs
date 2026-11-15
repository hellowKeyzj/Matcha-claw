use std::collections::HashMap;

use organization::{GraphRunId, OrganizationStore, RoleSessionIdentityResolver, RoleSessionReceipt, TeamId};
use platform::endpoint::runtime_address::SessionIdentity;

pub(crate) fn session_ownership(
    receipts: Vec<RoleSessionReceipt>,
    queries: Vec<(SessionIdentity, String)>,
    resolver: &dyn RoleSessionIdentityResolver,
) -> Option<HashMap<SessionIdentity, RoleSessionReceipt>> {
    let mut bindings = HashMap::with_capacity(receipts.len());
    for receipt in receipts {
        bindings.insert(resolver.ownership_receipt_key(&receipt)?, receipt);
    }
    let mut ownership = HashMap::new();
    for (identity, endpoint_session_id) in queries {
        let key = resolver.ownership_query_key(&identity, &endpoint_session_id);
        if let Some(receipt) = bindings.get(&key) {
            ownership.insert(identity, receipt.clone());
        }
    }
    Some(ownership)
}

pub(crate) fn team_public_projection(
    store: &OrganizationStore,
    team_id: &TeamId,
    run_id: &GraphRunId,
) -> organization::run::public_projection::TeamPublicQueryOutcome {
    organization::run::public_projection::query_team_public_projection(
        store.facts(),
        team_id,
        run_id,
    )
}

pub(crate) fn team_node_review_history(
    store: &OrganizationStore,
    team_id: &TeamId,
    run_id: &GraphRunId,
    node_id: &crate::NodeId,
    query: &crate::run::public_projection::TeamNodeReviewHistoryQuery,
) -> Option<crate::run::public_projection::TeamNodeReviewHistoryResult> {
    crate::run::public_projection::query_team_node_review_history(
        store.facts(), team_id, run_id, node_id, query,
    )
}

pub(crate) fn team_run_public_snapshot(
    store: &OrganizationStore,
    team_id: Option<TeamId>,
    run_id: GraphRunId,
    event_cursor: Option<u64>,
    event_limit: Option<u64>,
    include_messages: bool,
    message_cursor: Option<crate::run::public_projection::TeamRunMessageCursor>,
    message_projection: &mut crate::run::public_projection::TeamRunMessageProjectionCache,
) -> (
    Option<organization::run::public_projection::TeamRunPublicSnapshotQueryOutcome>,
    Option<Vec<RoleSessionReceipt>>,
) {
    use crate::run::public_projection::{
        TeamRunPublicSnapshotQueryOutcome, TeamRunPublicSnapshotRequest, TeamRunPublicSnapshotUnavailable,
        produce_team_run_public_snapshot,
    };
    let facts = store.facts();
    let Some(team_id) = team_id.or_else(|| facts.run(&run_id).map(|run| run.team().clone())) else {
        message_projection.clear();
        return (Some(TeamRunPublicSnapshotQueryOutcome::Unavailable(TeamRunPublicSnapshotUnavailable::MissingRun)), None);
    };
    let Ok(request) = TeamRunPublicSnapshotRequest::try_new(team_id, run_id.clone(), event_cursor.unwrap_or_default(), event_limit) else {
        message_projection.clear();
        return (None, None);
    };
    let request = request.with_messages(include_messages, message_cursor);
    let snapshot = Some(produce_team_run_public_snapshot(facts, &request, message_projection));
    let role_sessions = match &snapshot {
        Some(organization::run::public_projection::TeamRunPublicSnapshotQueryOutcome::Available(_)) => {
            store.facts().run(&run_id)
                .and_then(|run| crate::run::query::query_run_role_sessions(store.facts(), run.team(), run.run_id()))
        }
        _ => None,
    };
    (snapshot, role_sessions)
}

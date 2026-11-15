use std::sync::Arc;

use platform::trace::{identifier_hash, session_trace};
use serde_json::json;

use crate::{
    OrganizationHandle, RoleSessionIdentityResolver, StartGatePromptPlan,
    StartGateRuntimeBindingLookup,
};

#[derive(Clone)]
pub struct StartGateSendHook {
    organization: OrganizationHandle,
    resolver: Arc<dyn RoleSessionIdentityResolver>,
}

impl StartGateSendHook {
    pub fn new(
        organization: OrganizationHandle,
        resolver: Arc<dyn RoleSessionIdentityResolver>,
    ) -> Self {
        Self {
            organization,
            resolver,
        }
    }

    pub async fn prepare(
        &self,
        request: StartGateSendRequest,
    ) -> Result<Option<StartGatePromptPlan>, ()> {
        session_trace("runtime.start-gate.input", || json!({
            "identityKind": "agent_scoped",
            "sessionKeyHash": identifier_hash(&request.lookup.session_key),
            "endpointSessionIdHash": request.endpoint_session_id.as_deref().map(identifier_hash),
        }));
        self.organization
            .start_gate_prompt_plan(
                request.lookup,
                Arc::clone(&self.resolver),
                !request.has_delivery_context,
                request.request_id,
            )
            .await
            .map_err(|_| {
                eprintln!("[organization] phase=start-gate-prompt error=owner-request-failed");
            })
    }
}

pub struct StartGateSendRequest {
    lookup: StartGateRuntimeBindingLookup,
    endpoint_session_id: Option<String>,
    has_delivery_context: bool,
    request_id: String,
}

impl StartGateSendRequest {
    pub fn new(
        lookup: StartGateRuntimeBindingLookup,
        endpoint_session_id: Option<String>,
        has_delivery_context: bool,
        request_id: String,
    ) -> Self {
        Self {
            lookup,
            endpoint_session_id,
            has_delivery_context,
            request_id,
        }
    }
}

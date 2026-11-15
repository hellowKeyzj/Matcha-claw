use serde::{Deserialize, Serialize};

/// Organization-owned input binding, carried outside model arguments by both peer runtimes.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TeamToolBinding {
    pub team_id: String,
    pub run_id: String,
    pub role_id: String,
    pub session_ref: String,
    pub endpoint: String,
    pub agent_id: String,
    pub endpoint_session_id: String,
    pub request_id: String,
    pub scope: TeamToolScope,
}

impl TeamToolBinding {
    pub fn from_session(
        session: &crate::RoleSessionReceipt,
        request_id: String,
        scope: TeamToolScope,
    ) -> Self {
        Self {
            team_id: session.team().as_str().to_owned(),
            run_id: session.team_run().as_str().to_owned(),
            role_id: session.role().as_str().to_owned(),
            session_ref: session.session_ref().as_str().to_owned(),
            endpoint: session.endpoint().as_str().to_owned(),
            agent_id: session.agent().as_str().to_owned(),
            endpoint_session_id: session.endpoint_session_id().as_str().to_owned(),
            request_id,
            scope,
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum TeamToolScope {
    Observation,
    Design {
        #[serde(rename = "designEpoch")]
        design_epoch: String,
        #[serde(rename = "promptGeneration")]
        prompt_generation: String,
    },
    Node {
        #[serde(rename = "nodeId")]
        node_id: String,
        #[serde(rename = "nodeExecutionId")]
        node_execution_id: String,
        #[serde(rename = "deliveryId")]
        delivery_id: String,
    },
}

/// Native execution identity is attached by the tool executor, never read from arguments.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TeamMcpInvocation {
    pub binding: TeamToolBinding,
    pub session_key: String,
    pub session_id: String,
    pub native_run_id: String,
    pub tool_call_id: String,
}

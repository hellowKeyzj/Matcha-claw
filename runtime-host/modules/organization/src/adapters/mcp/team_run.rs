use platform::mcp::{ToolCallError, ToolCallFuture, ToolCallOutcome};
use serde::Deserialize;
use serde_json::{Map, Value};

use crate::TeamMcpInvocation;

/// The stdio adapter submits all Team operations to the Host's single Organization owner.
pub struct TeamRunMcpFacade {
    call: Box<
        dyn for<'a> Fn(&'a str, &'a Map<String, Value>, TeamMcpInvocation) -> ToolCallFuture<'a>
            + Send
            + Sync,
    >,
}

impl TeamRunMcpFacade {
    pub fn new(
        call: Box<
            dyn for<'a> Fn(&'a str, &'a Map<String, Value>, TeamMcpInvocation) -> ToolCallFuture<'a>
                + Send
                + Sync,
        >,
    ) -> Self {
        Self { call }
    }

    pub(super) async fn call_host(
        &self,
        name: &str,
        arguments: &Map<String, Value>,
        meta: Option<&Map<String, Value>>,
    ) -> ToolCallOutcome {
        let invocation = meta
            .and_then(|meta| meta.get("matcha/teamInvocation"))
            .ok_or(ToolCallError::InvalidParams)?;
        let invocation =
            TeamMcpInvocation::deserialize(invocation).map_err(|_| ToolCallError::InvalidParams)?;
        let result = (self.call)(name, arguments, invocation).await?;
        if result.get("success").and_then(Value::as_bool) == Some(false) {
            Err(ToolCallError::Execution(result))
        } else {
            Ok(result)
        }
    }
}

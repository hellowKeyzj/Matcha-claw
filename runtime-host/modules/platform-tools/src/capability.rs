use serde_json::{Value, json};

pub fn listed() -> Vec<Value> {
    Vec::new()
}

pub fn describe(id: &str, scope: &Value) -> Option<Value> {
    if id != "tool.invoke" || scope.get("kind")?.as_str()? != "session" {
        return None;
    }
    let endpoint = scope.pointer("/identity/endpoint")?;
    if endpoint.get("kind")?.as_str()? != "native-runtime" {
        return None;
    }
    let adapter = endpoint.get("runtimeAdapterId")?.as_str()?;
    let instance = endpoint.get("runtimeInstanceId")?.as_str()?;
    runtime_directory::HostRuntimeDirectory::declared_driver_identities()
        .into_iter()
        .any(|identity| {
            adapter == identity.runtime_adapter_id() && instance == identity.runtime_instance_id()
        })
        .then(|| tool_invoke_descriptor(scope.clone()))
}

pub fn tool_invoke_descriptor(scope: Value) -> Value {
    let endpoint = &scope["identity"]["endpoint"];
    // Dedicated gateway tool calls do not expose a generic session tool executor.
    json!({
        "id": "tool.invoke",
        "kind": "tool",
        "scopeKind": "session",
        "scope": scope,
        "targetKinds": [],
        "runtimeAdapterId": endpoint["runtimeAdapterId"],
        "runtimeInstanceId": endpoint["runtimeInstanceId"],
        "supportLevel": "unsupported",
        "availability": "unavailable",
        "operations": [],
        "policyScope": "tool.invoke",
        "ownerModuleId": "tool",
        "routeOwnerId": endpoint["runtimeAdapterId"],
    })
}

use crate::rpc;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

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

pub struct TeamInput {
    pub binding: TeamToolBinding,
    pub session_key: String,
    pub native_run_id: String,
}

pub enum NativeMessage {
    Result(Value),
    ControlRequest { request_id: String, request: Value },
    ControlResponse { request_id: String, response: Value },
    ControlCancel { request_id: String },
    Message(Value),
}

pub fn decode(bytes: &[u8]) -> rpc::Result<NativeMessage> {
    let mut message: Value = serde_json::from_slice(bytes).map_err(|error| {
        rpc::Error::new(
            -32004,
            if error.is_eof() {
                "native_json_incomplete"
            } else {
                "native_json_invalid"
            },
            "Native CLI output is not a complete JSON message",
        )
        .with_data(json!({ "line": error.line(), "column": error.column() }))
        .with_source(error)
    })?;
    if !message.is_object() {
        return Err(field_error("message", "invalid"));
    }
    match text(&message, "type", "message_type")? {
        "control_request" => {
            let request_id = text(&message, "request_id", "control_request_request_id")?.to_owned();
            check(
                &message,
                "request",
                "control_request_request",
                Value::is_object,
            )?;
            let request = &message["request"];
            match text(request, "subtype", "control_request_subtype")? {
                "can_use_tool" => {
                    text(request, "tool_name", "can_use_tool_tool_name")?;
                    text(request, "tool_use_id", "can_use_tool_tool_use_id")?;
                    check(request, "input", "can_use_tool_input", Value::is_object)?;
                }
                "hook_callback" => {
                    text(request, "callback_id", "hook_callback_callback_id")?;
                    check(request, "input", "hook_callback_input", Value::is_object)?;
                }
                "elicitation" => {
                    text(request, "mcp_server_name", "elicitation_mcp_server_name")?;
                    text(request, "message", "elicitation_message")?;
                }
                _ => {}
            }
            Ok(NativeMessage::ControlRequest {
                request_id,
                request: message["request"].take(),
            })
        }
        "control_response" => {
            check(
                &message,
                "response",
                "control_response_response",
                Value::is_object,
            )?;
            let response = &message["response"];
            let request_id =
                text(response, "request_id", "control_response_request_id")?.to_owned();
            match text(response, "subtype", "control_response_subtype")? {
                "success" => {
                    if response.get("response").is_some() {
                        check(
                            response,
                            "response",
                            "control_response_payload",
                            Value::is_object,
                        )?;
                    }
                }
                "error" => {
                    text(response, "error", "control_response_error")?;
                    if response.get("pending_permission_requests").is_some() {
                        check(
                            response,
                            "pending_permission_requests",
                            "control_response_pending_permission_requests",
                            Value::is_array,
                        )?;
                    }
                }
                _ => return Ok(NativeMessage::Message(message)),
            }
            // Keep the inner envelope: its subtype distinguishes an ACK from an error.
            Ok(NativeMessage::ControlResponse {
                request_id,
                response: message["response"].take(),
            })
        }
        "control_cancel_request" => Ok(NativeMessage::ControlCancel {
            request_id: text(&message, "request_id", "control_cancel_request_id")?.to_owned(),
        }),
        "result" => {
            optional_uuid(&message, "request_message_id", "result_request_message_id")?;
            match text(&message, "subtype", "result_subtype")? {
                "success" => {
                    text(&message, "result", "result_result")?;
                }
                "error_during_execution"
                | "error_max_turns"
                | "error_max_budget_usd"
                | "error_max_structured_output_retries" => {
                    check(&message, "errors", "result_errors", |value| {
                        value
                            .as_array()
                            .is_some_and(|errors| errors.iter().all(Value::is_string))
                    })?;
                }
                _ => return Ok(NativeMessage::Message(message)),
            }
            check(&message, "is_error", "result_is_error", Value::is_boolean)?;
            text(&message, "session_id", "result_session_id")?;
            text(&message, "uuid", "result_uuid")?;
            for name in [
                "duration_ms",
                "duration_api_ms",
                "num_turns",
                "total_cost_usd",
            ] {
                check(&message, name, &format!("result_{name}"), Value::is_number)?;
            }
            check(&message, "stop_reason", "result_stop_reason", |value| {
                value.is_null() || value.is_string()
            })?;
            check(&message, "usage", "result_usage", Value::is_object)?;
            check(
                &message,
                "modelUsage",
                "result_model_usage",
                Value::is_object,
            )?;
            check(
                &message,
                "permission_denials",
                "result_permission_denials",
                Value::is_array,
            )?;
            optional_uuid(&message, "input_message_id", "result_input_message_id")?;
            if message.get("native_measurement").is_some() {
                check(
                    &message,
                    "native_measurement",
                    "result_native_measurement",
                    valid_measurement,
                )?;
            }
            // A result is a turn observation, not an OS exit; success may still have is_error=true.
            Ok(NativeMessage::Result(message))
        }
        "user" => {
            check(&message, "message", "user_message", Value::is_object)?;
            let user = &message["message"];
            if text(user, "role", "user_message_role")? != "user" {
                return Err(field_error("user_message_role", "invalid"));
            }
            check(user, "content", "user_message_content", |value| {
                value.is_string()
                    || value.as_array().is_some_and(|blocks| {
                        blocks
                            .iter()
                            .all(|block| block.get("type").is_some_and(Value::is_string))
                    })
            })?;
            check(
                &message,
                "parent_tool_use_id",
                "user_parent_tool_use_id",
                |value| value.is_null() || value.is_string(),
            )?;
            for name in ["uuid", "session_id"] {
                if message.get(name).is_some() {
                    text(&message, name, &format!("user_{name}"))?;
                }
            }
            optional_uuid(&message, "request_message_id", "user_request_message_id")?;
            for name in ["source_tool_use_id", "source_task_id"] {
                if message.get(name).is_some() {
                    check(&message, name, &format!("user_{name}"), |value| {
                        value.as_str().is_some_and(|id| !id.is_empty())
                    })?;
                }
            }
            Ok(NativeMessage::Message(message))
        }
        "system" => {
            if matches!(
                message["subtype"].as_str(),
                Some("task_started" | "task_progress" | "task_notification")
            ) {
                text(&message, "task_id", "task_id")?;
                if message.get("tool_use_id").is_some() {
                    text(&message, "tool_use_id", "task_tool_use_id")?;
                }
                optional_uuid(&message, "request_message_id", "task_request_message_id")?;
            }
            Ok(NativeMessage::Message(message))
        }
        _ => Ok(NativeMessage::Message(message)),
    }
}

/// Content is a native string or content-block array, never a prompt control request.
pub fn user_message(
    session_id: &str,
    message_id: &str,
    content: Value,
    max_turns: Option<u64>,
    native_execution: Option<Value>,
    team_input: Option<TeamInput>,
    system_provenance_receipt: Option<String>,
) -> Value {
    let mut message = json!({
        "type": "user",
        "session_id": session_id,
        "uuid": message_id,
        "message": { "role": "user", "content": content },
        "parent_tool_use_id": null,
    });
    if let Some(max_turns) = max_turns {
        message["native_budget"] = json!({"maxTurns": max_turns});
    }
    if let Some(native_execution) = native_execution {
        message["native_execution"] = native_execution;
    }
    if let Some(system_provenance_receipt) = system_provenance_receipt {
        message["system_provenance_receipt"] = json!(system_provenance_receipt);
    }
    if let Some(team_input) = team_input {
        message["team_tool_binding"] = json!(team_input.binding);
        message["session_key"] = json!(team_input.session_key);
        message["native_run_id"] = json!(team_input.native_run_id);
    }
    message
}

pub fn control_request(request_id: &str, request: Value) -> Value {
    json!({ "type": "control_request", "request_id": request_id, "request": request })
}

/// Expects an inner {subtype:"success",response?:object} or {subtype:"error",error:string} envelope.
pub fn control_response(request_id: &str, mut response: Value) -> Value {
    response["request_id"] = Value::String(request_id.to_owned());
    json!({ "type": "control_response", "response": response })
}

fn valid_measurement(value: &Value) -> bool {
    value["scope"] == "native_query"
        && value["coverage"] == "foreground_query_responses"
        && value["complete"].is_boolean()
        && [
            "elapsed_ms",
            "input_tokens",
            "output_tokens",
            "cache_read_input_tokens",
            "cache_creation_input_tokens",
            "cost",
            "model_calls",
            "steps",
            "source_reads",
            "rows",
            "bytes",
        ]
        .iter()
        .all(|field| {
            let metric = &value[*field];
            metric["provenance"]
                .as_str()
                .is_some_and(|value| !value.is_empty())
                && match metric["availability"].as_str() {
                    Some("available") if *field != "cost" => metric["value"]
                        .as_u64()
                        .is_some_and(|value| value <= 9_007_199_254_740_991),
                    Some("unavailable") => {
                        metric.get("value").is_none()
                            && metric["reason"]
                                .as_str()
                                .is_some_and(|value| !value.is_empty())
                    }
                    _ => false,
                }
        })
}

fn optional_uuid(value: &Value, name: &str, field: &str) -> rpc::Result<()> {
    if value.get(name).is_some() && uuid::Uuid::parse_str(text(value, name, field)?).is_err() {
        return Err(field_error(field, "invalid"));
    }
    Ok(())
}

fn required<'a>(value: &'a Value, name: &str, field: &str) -> rpc::Result<&'a Value> {
    value.get(name).ok_or_else(|| field_error(field, "missing"))
}

fn text<'a>(value: &'a Value, name: &str, field: &str) -> rpc::Result<&'a str> {
    required(value, name, field)?
        .as_str()
        .ok_or_else(|| field_error(field, "invalid"))
}

fn check(value: &Value, name: &str, field: &str, valid: fn(&Value) -> bool) -> rpc::Result<()> {
    if valid(required(value, name, field)?) {
        Ok(())
    } else {
        Err(field_error(field, "invalid"))
    }
}

fn field_error(field: &str, reason: &str) -> rpc::Error {
    rpc::Error::new(
        -32004,
        &format!("native_{field}_{reason}"),
        format!("Native CLI message field is {reason}: {field}"),
    )
}

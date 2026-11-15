use platform::mcp::{ToolCallFuture, ToolProvider};
use serde_json::{Map, Value, json};

use super::team_run::TeamRunMcpFacade;

impl ToolProvider for TeamRunMcpFacade {
    fn tools(&self) -> Vec<Value> {
        vec![
            node_event_tool(),
            approval_resolve_tool(),
            graph_patch_tool(),
            graph_context_tool(),
            decision_submit_tool(),
            evidence_record_tool(),
        ]
    }

    fn call<'a>(
        &'a self,
        name: &'a str,
        arguments: &'a Map<String, Value>,
    ) -> Option<ToolCallFuture<'a>> {
        if !is_team_tool(name) {
            return None;
        }
        Some(Box::pin(self.call_host(name, arguments, None)))
    }

    fn call_with_meta<'a>(
        &'a self,
        name: &'a str,
        arguments: &'a Map<String, Value>,
        meta: Option<&'a Map<String, Value>>,
    ) -> Option<ToolCallFuture<'a>> {
        if !is_team_tool(name) {
            return None;
        }
        Some(Box::pin(self.call_host(name, arguments, meta)))
    }
}

pub fn is_team_tool(name: &str) -> bool {
    matches!(
        name,
        "team_graph_context"
            | "team_graph_patch"
            | "team_node_event"
            | "team_approval_resolve"
            | "team_run_decision_submit"
            | "team_evidence_record"
    )
}

fn schema(properties: Value, required: &[&str]) -> Value {
    json!({
        "type": "object", "additionalProperties": false,
        "properties": properties, "required": required,
    })
}

fn identifier() -> Value {
    json!({ "type": "string", "minLength": 1 })
}

fn graph_patch_tool() -> Value {
    let description = r#"修改当前 TeamRun 的流程或任务正文；保存不会启动 Run 或执行节点。

调用前：
- 设计时用 team_graph_context({"view":"graph_summary"}) 读取 graph、roles 和 graphVersion。
- 节点执行中用 team_graph_context({"view":"run_prompts"}) 读取现有任务。
- 最终设计须有 start/end，每个节点沿非 rework 路径从 start 可达且能到 end。activate/gate/finish 连线不能形成环：如果目标节点已能沿这些连线到达源节点，就不能再从源节点连回目标节点。局部修改保留无关节点与边。

当前图仅有 start，且 context.roles 确有 analyst/rs0 绑定时的格式示例（版本取实际 graphVersion，新增节点与边 ID 须未占用）：
{"expectedGraphVersion":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef","operations":[{"op":"add_node","node":{"nodeId":"analysis","title":"分析资料","kind":"work","roleId":"analyst","config":{"prompt":"读取任务指定资料，交付有依据的分析结论。","sessionRef":"rs0"}}},{"op":"add_node","node":{"nodeId":"end","title":"结束","kind":"end"}},{"op":"add_edge","edge":{"edgeId":"start-analysis","sourceNodeId":"start","sourcePort":"completed","targetNodeId":"analysis","targetPort":"input","action":"activate"}},{"op":"add_edge","edge":{"edgeId":"analysis-end","sourceNodeId":"analysis","sourcePort":"completed","targetNodeId":"end","targetPort":"input","action":"finish"}}]}
已有节点直接复用，不重复 add_node。

结果处理：
- 设计改图以 success=true 确认；直接核对该响应中的完整 graph、roles 和 graphVersion，无需再次调用 context。
- 运行中改正文以 success=true 且 outcome=applied/replayed 确认；响应不含正文，仍用 run_prompts 回读核对。
- 创建会话以 success=true 并返回 roleId/sessionRef 确认；随后用 graph_summary 回读 roles，再用 add_node/replace_node 绑定节点。
- 版本冲突时重读并重新计算修改；结果未知时先回读，仍无法确认则报告未确认，不自动重复提交；设计或执行失效时停止，等待新任务上下文。"#;
    let mut input_schema = schema(
        json!({
            "operations": {
                "type": "array", "minItems": 1,
                "description": "每项必须是下列结构之一的操作对象，不混入字符串或占位项。设计期使用 set_node_prompt 以外的操作；节点执行中只用 set_node_prompt，两类操作不能混批。图修改按数组顺序一起保存。",
                "items": { "oneOf": [
                    schema(json!({
                        "op": { "enum": ["add_node", "replace_node"], "description": "设计期新增节点，或用 replace_node 完整替换已有节点（含任务正文）；替换时 kind 不变，保留仍需使用的任务、会话和返工设置。" },
                        "node": node_schema()
                    }), &["op", "node"]),
                    schema(json!({ "op": { "const": "remove_node", "description": "删除节点及其关联连线，无需再逐条删除这些边。" }, "nodeId": identifier() }), &["op", "nodeId"]),
                    schema(json!({
                        "op": { "enum": ["add_edge", "replace_edge"], "description": "新增连线，或完整替换已有连线；替换时保留仍需使用的材料传递与依赖配置。两端节点须已存在或在本批前序操作中添加。" },
                        "edge": edge_schema()
                    }), &["op", "edge"]),
                    schema(json!({ "op": { "const": "remove_edge", "description": "删除仍存在的连线，edgeId 取自当前图或本批前序操作。" }, "edgeId": identifier() }), &["op", "edgeId"]),
                    schema(json!({
                        "op": { "const": "set_rework_limit", "description": "调整已有节点的返工预算。运行中额度耗尽须由负责人增额并继续。" },
                        "nodeId": identifier(),
                        "sourcePort": { "enum": ["rework", "rejected", "aborted", "failed"], "description": "要调整的来源端口，允许组合见节点的 reworkLimits。" },
                        "maxReworks": { "type": "integer", "minimum": 0, "maximum": u32::MAX, "description": "替换该来源端口的 reworkLimits 值。" }
                    }), &["op", "nodeId", "sourcePort", "maxReworks"]),
                    schema(json!({
                        "op": { "const": "set_metadata", "description": "逐键设置图元数据，不修改节点配置。值为标识字符串、布尔值或非负整数；不支持用 null 删除键。" },
                        "metadata": { "type": "object", "minProperties": 1, "additionalProperties": { "oneOf": [{ "type": "string" }, { "type": "boolean" }, { "type": "integer", "minimum": 0 }] } }
                    }), &["op", "metadata"]),
                    schema(json!({
                        "op": { "const": "set_node_prompt", "description": "仅节点执行中使用：替换已有 work/review 正文，不改拓扑、角色、会话或返工预算。新正文仅供后续新派发使用，已派发任务及其重试不变，不触发重跑。" },
                        "nodeId": { "type": "string", "minLength": 1, "description": "要修改的节点，取自 run_prompts 返回的 nodes。" },
                        "prompt": { "type": "string", "minLength": 1, "description": "替换后的非空白完整正文，保留仍有效的要求；不是修改说明或增量片段。" }
                    }), &["op", "nodeId", "prompt"]),
                    schema(json!({
                        "op": { "const": "create_role_session", "description": "优先复用已有会话；确需隔离上下文时为已有角色创建会话。必须单项单独调用，不传 expectedGraphVersion；创建本身不改图。" },
                        "roleId": { "type": "string", "minLength": 1, "description": "当前设计 context.roles 中的角色标识。" }
                    }), &["op", "roleId"])
                ] }
            }
        }),
        &["operations"],
    );
    input_schema["properties"]["expectedGraphVersion"] = json!({
        "type": "string", "pattern": "^[0-9a-f]{64}$",
        "description": "修改图或正文时必填，值为计算本次修改所依据的 graphVersion，取自 context 或上次成功 patch。"
    });
    input_schema["if"] = json!({
        "properties": { "operations": { "contains": {
            "type": "object", "properties": { "op": { "const": "create_role_session" } }, "required": ["op"]
        } } },
        "required": ["operations"]
    });
    input_schema["then"] = json!({
        "properties": {
            "expectedGraphVersion": false,
            "operations": { "maxItems": 1, "items": { "properties": { "op": { "const": "create_role_session" } } } }
        }
    });
    input_schema["else"] = json!({ "required": ["expectedGraphVersion"] });
    json!({
        "name": "team_graph_patch",
        "description": description,
        "inputSchema": input_schema
    })
}

fn node_schema() -> Value {
    let prompt = json!({ "type": "string", "minLength": 1, "description": "非空白的完整任务正文，写清目标、可用输入、交付物和完成或审核标准；成员不会自动看到设计对话。" });
    let session_ref = json!({ "type": "string", "minLength": 1, "pattern": "^rs[0-9]+$", "description": "取 context.roles 中与 roleId 对应的会话；恰有一个时可省略，多个时须明确选择，零候选时不能保存该分配。" });
    let rework_limit = json!({ "type": "integer", "minimum": 0, "maximum": u32::MAX });
    let mut node = schema(
        json!({
            "nodeId": { "type": "string", "minLength": 1, "description": "图内唯一节点 ID；新增用未占用值，替换用 context 中的原值。" },
            "title": { "type": "string", "minLength": 1, "description": "非空节点标题；具体任务要求写入 config.prompt。" },
            "kind": { "enum": ["start", "work", "review", "human_decision", "script_review", "join", "end"], "description": "work/review 交给成员执行；human_decision 等待人工决定；script_review 按 rule 自动判断；join 仅同步上游，不做内容汇总。start/end 标记流程起止。" },
            "reworkLimits": { "type": "object", "additionalProperties": { "type": "integer", "minimum": 0, "maximum": u32::MAX }, "description": "来源端口的返工次数上限，允许 review.rework、human_decision.rejected/aborted、script_review.failed。默认 3，0 禁用；同次向多个目标返工只计一次，不是目标节点的累计执行上限。" },
            "taskId": { "type": "string", "minLength": 1, "description": "work 的任务 ID，图内不能与其他 work 重复；省略时使用 nodeId。" },
            "roleId": { "type": "string", "minLength": 1, "description": "执行 work/review 的角色，取自 context.roles 的 roleId；其他节点省略。" },
            "config": { "type": "object", "description": "仅使用当前 kind 分支定义的配置；不需要配置时省略。" }
        }),
        &["nodeId", "title", "kind"],
    );
    node["oneOf"] = json!([
        {
            "properties": {
                "kind": { "const": "start" },
                "reworkLimits": schema(json!({}), &[]),
                "config": schema(json!({ "trigger": { "oneOf": [
                    schema(json!({ "mode": { "const": "cron" }, "cron": identifier() }), &["mode", "cron"]),
                    schema(json!({ "mode": { "const": "webhook" }, "path": { "type": "string", "minLength": 1, "pattern": "\\S", "description": "webhook 必须提供非空白路径；手动 Start 不传 trigger。" } }), &["mode", "path"])
                ] } }), &[])
            }
        },
        {
            "required": ["roleId", "config"],
            "properties": {
                "kind": { "const": "work" },
                "reworkLimits": schema(json!({}), &[]),
                "config": schema(json!({
                    "prompt": prompt,
                    "sessionRef": session_ref,
                    "outputArtifactKind": { "type": "string", "minLength": 1, "description": "work 的预期产物类型；不需要时省略。" }
                }), &["prompt"])
            }
        },
        {
            "required": ["roleId", "config"],
            "properties": {
                "kind": { "const": "review" },
                "reworkLimits": schema(json!({ "rework": rework_limit }), &[]),
                "config": schema(json!({ "prompt": prompt, "sessionRef": session_ref }), &["prompt"])
            }
        },
        {
            "required": ["config"],
            "properties": {
                "kind": { "const": "script_review" },
                "reworkLimits": schema(json!({ "failed": rework_limit }), &[]),
                "config": schema(json!({
                    "rule": { "enum": ["pass_through", "assert_all_upstream_completed", "assert_no_blocking_gate", "assert_artifact_exists"], "description": "选择自动判断规则：pass_through 总是 passed；assert_all_upstream_completed 要求本次所有非返工入边均收到已完成且命中对应出口的上游结果，零输入为 failed；assert_no_blocking_gate 仅检查 gate 入边，零 gate 为 passed；assert_artifact_exists 检查本次直接上游结果是否登记过 artifact 证据引用，不检查实体文件。规则不满足时走 failed，不执行自定义脚本。" }
                }), &["rule"])
            }
        },
        {
            "properties": {
                "kind": { "const": "human_decision" },
                "reworkLimits": schema(json!({ "rejected": rework_limit, "aborted": rework_limit }), &[]),
                "config": schema(json!({ "prompt": { "type": "string", "description": "需人工确认的事项与判断标准。发起审批时保存当时正文，后续改图不会更新已有审批；省略或空白表示无正文。" } }), &[])
            }
        },
        {
            "properties": {
                "kind": { "enum": ["join", "end"] },
                "reworkLimits": schema(json!({}), &[]),
                "config": schema(json!({}), &[])
            }
        }
    ]);
    node
}

fn edge_schema() -> Value {
    use crate::NodeKind;
    let kinds = [
        ("start", NodeKind::Start),
        ("work", NodeKind::Work),
        ("review", NodeKind::Review),
        ("human_decision", NodeKind::HumanDecision),
        ("script_review", NodeKind::ScriptReview),
        ("join", NodeKind::Join),
        ("end", NodeKind::End),
    ];
    let source_ports = kinds
        .iter()
        .flat_map(|(_, kind)| kind.source_ports())
        .map(|port| port.as_str())
        .collect::<std::collections::BTreeSet<_>>();
    let target_ports = kinds
        .iter()
        .flat_map(|(_, kind)| kind.target_ports())
        .copied()
        .collect::<std::collections::BTreeSet<_>>();
    let branches = kinds
        .iter()
        .filter(|(_, kind)| kind.source_ports().len() > 1)
        .map(|(name, kind)| {
            format!(
                "{name}: {}",
                kind.source_ports()
                    .iter()
                    .map(|port| port.as_str())
                    .collect::<Vec<_>>()
                    .join(" / ")
            )
        })
        .collect::<Vec<_>>()
        .join("；");
    let source_description = format!(
        "单出口可省略；多出口按业务选择源节点 sourcePorts 中的一项。同批新增节点按类型选择：{branches}。无出口的节点不能作为连线起点。"
    );
    schema(
        json!({
            "edgeId": { "type": "string", "minLength": 1, "description": "图内唯一边 ID；新增不能复用已有 ID，替换必须使用已有 ID。" },
            "sourceNodeId": { "type": "string", "minLength": 1 },
            "sourcePort": { "enum": source_ports, "description": source_description },
            "targetNodeId": { "type": "string", "minLength": 1 },
            "targetPort": { "enum": target_ports, "description": "通常省略；显式填写时取目标节点 targetPorts 的入口。start 没有入口。" },
            "action": { "enum": ["activate", "rework", "gate", "finish"], "description": "选择连线如何推进：activate 满足此边即激活目标，不等待其他上游；gate 等全部 gate 上游完成且选中对应出口，并行任务全部完成再审核时使用 gate；finish 激活目标，通常连 end，不立即结束整个 Run；rework 启动返工，同一来源端口的多条返工边会让所有目标返工。review.rework 只用 rework；其他返工仅用于 human_decision 的 rejected/aborted 或 script_review 的 failed。join 仅接 gate。可选动作以源节点 sourcePortActions 为准，再满足目标约束；只有唯一合法动作时可省略。rejected/failed 是业务出口，不等于节点执行失败。" },
            "payload": schema(json!({ "includeUpstreamResult": { "type": "boolean", "description": "是否将上游结果交给下游；省略 payload 时为 true。" } }), &["includeUpstreamResult"]),
            "dependency": { "description": "可选任务依赖元数据，不代替连线或 gate 等待。work→work 可填 {}，省略项取两端 taskId，显式值须匹配；其他组合须同时提供 dependencyTaskId/taskId。省略或 null 表示无此元数据。", "oneOf": [
                schema(json!({ "dependencyTaskId": identifier(), "taskId": identifier() }), &[]),
                { "type": "null" }
            ] }
        }),
        &["edgeId", "sourceNodeId", "targetNodeId"],
    )
}

fn graph_context_tool() -> Value {
    json!({
        "name": "team_graph_context",
        "description": r#"读取当前 TeamRun，供改图前取依据、改图后核对或查看执行状态。
设计读取以 success=true 为成功，其余以 outcome=available 为成功；unavailable/outcome_unknown 表示未取得可用状态。pendingApprovalIds 是 Run 级待办，ID 消失不等于批准。
设计或执行失效时停止操作，等待新任务上下文。"#,
        "inputSchema": schema(json!({
            "view": { "enum": ["current_node", "graph_summary", "run_prompts"], "description": "graph_summary：设计时返回完整 graph/roles/graphVersion；其他阶段返回脱敏全图状态，也是讨论或观察时唯一可用视图。current_node：节点执行中返回当前状态、本次上游 inputs（来源、工作结果与文件或人工决定与备注）及本节点本次 approvals 的 approvalId/subject/status/decision；设计时与 graph_summary 相同。run_prompts：仅节点执行中可用，返回全图任务正文、角色、连线和 graphVersion；这是已保存定义，不是已派发任务快照。" }
        }), &["view"])
    })
}

fn approval_resolve_tool() -> Value {
    json!({
        "name": "team_approval_resolve",
        "description": r#"在取得明确人工决定后，记入本 Run 已有审批。
outcome=recorded/replayed 表示记账成功：human_decision 据此选择 approved/rejected/aborted 分支；work_node 只记录决定，仍保持等待，不自动恢复、重派或完成任务。
结果未知时，能查询该审批就读取状态；缺少查询途径或状态不足以确认时，报告未确认，不自动重复提交。"#,
        "inputSchema": schema(json!({
            "approvalId": { "type": "string", "minLength": 1, "description": "取自本 Run 已有审批信息。当前节点可用 team_graph_context 的 current_node 查看 approvals 中的 subject/status/decision；pendingApprovalIds 不说明审批类型。" },
            "decision": { "enum": ["approve", "deny", "abort"], "description": "approve 批准，deny 拒绝，abort 中止该审批。" },
            "note": { "type": ["string", "null"], "minLength": 1, "description": "随决定保存的真实说明；不需要时省略或 null。" }
        }), &["approvalId", "decision"])
    })
}

fn node_event_tool() -> Value {
    let mut input_schema = schema(
        json!({
            "event": { "enum": ["progress", "request_input", "request_approval"], "description": "progress 记录进度；request_input 使节点等待输入；request_approval 创建人工审批并使节点等待。" },
            "approvalAction": { "enum": ["continue_node", "execute_tool", "publish_result", "external_action"], "description": "仅 request_approval：选择待批准的继续节点、执行工具、发布结果或外部操作。" },
            "summary": { "type": "string", "minLength": 1, "description": "仅 request_approval：待人工批准的完整请求，具体对象、参数、待发布结果及判断标准。" },
            "risk": { "type": "string", "minLength": 1, "description": "仅 request_approval：已知真实风险；无则省略。" },
            "artifactIds": { "type": "array", "uniqueItems": true, "items": { "type": "string", "minLength": 1, "maxLength": 128 }, "description": "仅 request_approval：当前 Run 已登记的待确认产物 ID，不猜 ID 或传路径。" }
        }),
        &["event"],
    );
    input_schema["if"] = json!({ "properties": { "event": { "const": "request_approval" } }, "required": ["event"] });
    input_schema["then"] = json!({ "required": ["approvalAction", "summary"] });
    input_schema["else"] =
        json!({ "properties": { "summary": false, "risk": false, "artifactIds": false } });
    json!({
        "name": "team_node_event",
        "description": r#"报告当前节点的进度或阻塞。任务完成仍按当前节点的完成协议提交。
确认 outcome=progressed/waiting_for_input/approval_requested 后再报告相应结果。审批请求的正文与材料在发起时保存，发出请求不等于获准执行；随后可用 team_graph_context({"view":"current_node"}) 取得 approvalId 并查看决定，需记入明确人工决定时用 team_approval_resolve。
结果未知时读取当前节点状态，仍无法确认则报告未确认，不自动重复提交。"#,
        "inputSchema": input_schema
    })
}

fn decision_submit_tool() -> Value {
    json!({
        "name": "team_run_decision_submit",
        "description": r#"按任务要求记录本 Run 的决策，不代替人工审批。
outcome=recorded/replayed 及 sequence 确认已记账；这不会执行所选动作或改变 Run 状态。
这些工具不提供决策回执查询；结果未知时报告未确认，不用图状态推断记账结果，也不自动重复提交。"#,
        "inputSchema": schema(json!({
            "stageId": { "type": ["string", "null"], "minLength": 1, "description": "仅填写任务已提供的阶段标识；这些工具不列阶段，未指定阶段时省略或 null，记为 Run 级决定。" },
            "decision": { "enum": ["retry", "proceed_degraded", "abort"], "description": "要记录的决定：retry 重试，proceed_degraded 降级继续，abort 中止。" },
            "note": { "type": ["string", "null"], "minLength": 1, "description": "决定的依据或说明；不需要时省略或 null。" }
        }), &["decision"])
    })
}

fn evidence_record_tool() -> Value {
    json!({
        "name": "team_evidence_record",
        "description": r#"为当前节点登记产物证据引用，reference 须来自实际产物流程，否则不调用。
本工具不创建或上传产物、不检查实体文件，也不提交任务完成。outcome=recorded/replayed 仅确认引用记账，不证明产物内容正确。
这些工具不提供证据回执查询；结果未知时报告未确认，不自动重复提交。"#,
        "inputSchema": schema(json!({
            "reference": { "type": "string", "minLength": 1, "description": "产物引用，1–128 个字符，仅限英文字母、数字、.、-、_、:；不是文件路径、URL 或正文。" },
            "label": { "type": ["string", "null"], "minLength": 1, "description": "可选标识，格式同 reference；不是自由说明，不需要时省略或 null。" }
        }), &["reference"])
    })
}

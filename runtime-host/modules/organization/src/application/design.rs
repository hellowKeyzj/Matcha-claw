use super::team_runtime::TeamGraphPatchDraft;
use crate::{
    GraphRunFacts, GraphRunId, OrganizationFacts, OrganizationStore, RunStartGate, StoreFault,
    TeamId, store::DesignError,
};
use platform::trace::{identifier_hash, runtime_trace};
use serde_json::{Value, json};

pub enum DesignOperation {
    Begin {
        team_id: TeamId,
        run_id: GraphRunId,
        epoch: String,
    },
    Exit {
        team_id: TeamId,
        run_id: GraphRunId,
        epoch: String,
    },
    Snapshot {
        team_id: TeamId,
        run_id: GraphRunId,
    },
    Context {
        team_id: TeamId,
        run_id: GraphRunId,
        epoch: String,
        generation: String,
    },
    Patch {
        team_id: TeamId,
        epoch: String,
        generation: Option<String>,
        version: String,
        patch: TeamGraphPatchDraft,
    },
}

impl DesignOperation {
    pub(crate) fn run_id(&self) -> &GraphRunId {
        match self {
            Self::Begin { run_id, .. }
            | Self::Exit { run_id, .. }
            | Self::Snapshot { run_id, .. }
            | Self::Context { run_id, .. } => run_id,
            Self::Patch { patch, .. } => &patch.run_id,
        }
    }
}

pub(crate) fn decode(
    operation: &str,
    input: &serde_json::Map<String, Value>,
    target: &Value,
) -> Result<super::team_runtime::TeamRuntimeCommand, super::team_runtime::TeamRuntimeDecodeError> {
    use super::team_runtime::TeamRuntimeDecodeError::InvalidInput;
    let field = |key: &str| {
        input
            .get(key)
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .map(str::to_owned)
            .ok_or(InvalidInput)
    };
    let team_id = TeamId::try_new(field("teamId")?).map_err(|_| InvalidInput)?;
    if target != &json!({"kind":"team","teamId":team_id.as_str()}) {
        return Err(InvalidInput);
    }
    let run_id = GraphRunId::new(field("runId")?);
    let allowed: &[&str] = match operation {
        "team.designSnapshot" => &["teamId", "runId"],
        "team.designExit" => &["teamId", "runId", "designEpoch"],
        "team.designStart" => &["teamId", "runId", "idempotencyKey"],
        "team.designGraphPatch" => &[
            "teamId",
            "runId",
            "designEpoch",
            "expectedGraphVersion",
            "commandId",
            "idempotencyKey",
            "operations",
        ],
        _ => return Err(InvalidInput),
    };
    if input.len() != allowed.len() || input.keys().any(|key| !allowed.contains(&key.as_str())) {
        return Err(InvalidInput);
    }
    let operation = match operation {
        "team.designSnapshot" => DesignOperation::Snapshot { team_id, run_id },
        "team.designExit" => DesignOperation::Exit {
            team_id,
            run_id,
            epoch: crate::run::event::OpaqueId::try_new(field("designEpoch")?)
                .map_err(|_| InvalidInput)?
                .as_str()
                .to_owned(),
        },
        "team.designStart" => {
            let epoch = field("idempotencyKey")?;
            crate::run::event::OpaqueId::try_new(epoch.clone()).map_err(|_| InvalidInput)?;
            DesignOperation::Begin {
                team_id,
                run_id,
                epoch,
            }
        }
        _ => {
            let opaque =
                |key| crate::run::event::OpaqueId::try_new(field(key)?).map_err(|_| InvalidInput);
            let patch = super::team_runtime::decode_team_graph_patch_value(
                &json!({"operations":input["operations"]}),
                run_id.clone(),
                crate::run::event::OpaqueId::try_new(run_id.as_str()).map_err(|_| InvalidInput)?,
                opaque("commandId")?,
                opaque("idempotencyKey")?,
            )?;
            DesignOperation::Patch {
                team_id,
                epoch: field("designEpoch")?,
                generation: None,
                version: field("expectedGraphVersion")?,
                patch,
            }
        }
    };
    Ok(super::team_runtime::TeamRuntimeCommand::Design { operation })
}

pub(crate) fn execute(
    store: &mut OrganizationStore,
    operation: DesignOperation,
    resolver: &dyn crate::RoleSessionIdentityResolver,
) -> Result<(Value, bool), StoreFault> {
    match operation {
        DesignOperation::Begin {
            team_id,
            run_id,
            epoch,
        } => {
            store.begin_design(&team_id, &run_id, epoch)?;
            Ok((json!({"success":true,"outcome":"designing"}), true))
        }
        DesignOperation::Exit {
            team_id,
            run_id,
            epoch,
        } => {
            store.exit_design(&team_id, &run_id, &epoch)?;
            Ok((json!({"success":true,"outcome":"intake"}), true))
        }
        DesignOperation::Snapshot { team_id, run_id } => {
            let result = snapshot(store.facts(), &team_id, &run_id, resolver);
            if result.is_ok() {
                runtime_trace("runtime.team_run.design_snapshot", || {
                    let run = store.facts().run(&run_id).filter(|run| run.team() == &team_id);
                    let mut counts = std::collections::BTreeMap::<&str, usize>::new();
                    if let Some(run) = run {
                        for node in run.graph().definition().nodes() {
                            if let Some(attempt) = run.graph().current_attempt(node.id()) {
                                let status = match attempt.status() {
                                    crate::AttemptStatus::Pending => "pending",
                                    crate::AttemptStatus::Ready => "ready",
                                    crate::AttemptStatus::Running => "running",
                                    crate::AttemptStatus::Waiting => "waiting",
                                    crate::AttemptStatus::Completed => "completed",
                                    crate::AttemptStatus::Failed => "failed",
                                    crate::AttemptStatus::Cancelled => "cancelled",
                                };
                                *counts.entry(status).or_default() += 1;
                            }
                        }
                    }
                    json!({
                        "runHash": identifier_hash(run_id.as_str()),
                        "outcome": "success",
                        "startGate": run.map(|run| match run.start_gate() {
                            RunStartGate::Intake => "intake",
                            RunStartGate::Designing { .. } => "designing",
                            RunStartGate::Started => "started",
                        }),
                        "nodeStateCounts": counts,
                        "graph": run.map(|run| crate::trace::graph(run.graph())),
                    })
                });
            }
            result.map(|result| (result, false))
        }
        DesignOperation::Context {
            team_id,
            run_id,
            epoch,
            generation,
        } => {
            guard(
                store.facts(),
                &team_id,
                &run_id,
                &epoch,
                Some(&generation),
            )?;
            snapshot(store.facts(), &team_id, &run_id, resolver).map(|result| (result, false))
        }
        DesignOperation::Patch {
            team_id,
            epoch,
            generation,
            version,
            patch,
        } => {
            let run_id = patch.run_id.clone();
            store.design_patch(&team_id, &epoch, generation.as_deref(), &version, patch)?;
            snapshot(store.facts(), &team_id, &run_id, resolver).map(|result| (result, true))
        }
    }
}

pub(crate) fn guard<'a>(
    facts: &'a OrganizationFacts,
    team_id: &TeamId,
    run_id: &GraphRunId,
    epoch: &str,
    generation: Option<&str>,
) -> Result<&'a GraphRunFacts, StoreFault> {
    let run = facts
        .run(run_id)
        .ok_or(StoreFault::Design(DesignError::UnknownRun))?;
    if run.team() != team_id {
        return Err(StoreFault::Design(DesignError::TeamMismatch));
    }
    if generation.is_some() {
        if !matches!(run.lifecycle().state(), crate::GraphRunLifecycleState::Active) {
            return Err(StoreFault::Design(DesignError::RunInactive));
        }
        if facts.team(team_id).is_none_or(|team| team.tombstoned()) {
            return Err(StoreFault::Design(DesignError::UnknownTeam));
        }
    }
    let (current_epoch, current_generation) = match run.start_gate() {
        RunStartGate::Designing {
            design_epoch,
            prompt_generation,
        } => (design_epoch.as_str(), prompt_generation.as_deref()),
        _ => return Err(StoreFault::Design(DesignError::NotDesigning)),
    };
    if current_epoch != epoch {
        return Err(StoreFault::Design(DesignError::StaleEpoch));
    }
    if generation.is_some_and(|value| Some(value) != current_generation) {
        return Err(StoreFault::Design(DesignError::StaleGeneration));
    }
    Ok(run)
}

pub(crate) fn validate_graph(
    facts: &OrganizationFacts,
    run: &GraphRunFacts,
) -> Result<(), StoreFault> {
    validate_definition(facts, run, run.graph().definition(), true)
}

pub(crate) fn validate_definition(
    facts: &OrganizationFacts,
    run: &GraphRunFacts,
    graph: &crate::GraphDefinition,
    complete: bool,
) -> Result<(), StoreFault> {
    graph
        .validate_ports()
        .and_then(|()| graph.validate_node_configuration())
        .map_err(|error| StoreFault::GraphPatch(crate::GraphPatchError::Definition(error)))?;
    if complete
        && (!graph
            .nodes()
            .iter()
            .any(|node| node.kind() == crate::NodeKind::Start)
            || !graph
                .nodes()
                .iter()
                .any(|node| node.kind() == crate::NodeKind::End))
    {
        return Err(StoreFault::Design(DesignError::MissingStartOrEnd));
    }
    validate_assignments(facts, run, graph, None)?;
    if complete {
        graph.validate_join_inputs()
            .map_err(|error| StoreFault::GraphPatch(crate::GraphPatchError::Definition(error)))?;
        let mut reachable = graph
            .nodes()
            .iter()
            .filter(|node| node.kind() == crate::NodeKind::Start)
            .map(|node| node.id().clone())
            .collect::<std::collections::BTreeSet<_>>();
        let mut finishing = graph
            .nodes()
            .iter()
            .filter(|node| node.kind() == crate::NodeKind::End)
            .map(|node| node.id().clone())
            .collect::<std::collections::BTreeSet<_>>();
        loop {
            let before = (reachable.len(), finishing.len());
            for edge in graph
                .edges()
                .iter()
                .filter(|edge| edge.action() != crate::EdgeAction::Rework)
            {
                if reachable.contains(edge.source_node_id()) {
                    reachable.insert(edge.target_node_id().clone());
                }
                if finishing.contains(edge.target_node_id()) {
                    finishing.insert(edge.source_node_id().clone());
                }
            }
            if before == (reachable.len(), finishing.len()) {
                break;
            }
        }
        if let Some(node) = graph
            .nodes()
            .iter()
            .find(|node| !reachable.contains(node.id()) || !finishing.contains(node.id()))
        {
            return Err(StoreFault::Design(DesignError::IncompletePath(
                node.id().clone(),
            )));
        }
    }
    Ok(())
}

pub(crate) fn validate_assignments(
    facts: &OrganizationFacts,
    run: &GraphRunFacts,
    graph: &crate::GraphDefinition,
    previous: Option<&crate::GraphDefinition>,
) -> Result<(), StoreFault> {
    let team = facts
        .team(run.team())
        .ok_or(StoreFault::Design(DesignError::UnknownTeam))?;
    let previous = previous.into_iter().flat_map(|graph| graph.nodes())
        .map(|node| (node.id(), node)).collect::<std::collections::BTreeMap<_, _>>();
    for node in graph.nodes() {
        if previous.get(node.id()).is_some_and(|prior| {
            prior.work_assignment() == node.work_assignment()
                && prior.review_assignment() == node.review_assignment()
                && prior.kind() == node.kind()
        }) {
            continue;
        }
        let assignment = node
            .work_assignment()
            .map(|work| (work.role_id(), work.session_ref(), work.prompt()))
            .or_else(|| {
                node.review_assignment()
                    .map(|review| (review.role_id(), review.session_ref(), review.prompt()))
            });
        if let Some((role, session_ref, prompt)) = assignment {
            if prompt.trim().is_empty() {
                return Err(StoreFault::Design(DesignError::EmptyPrompt(
                    node.id().clone(),
                )));
            }
            if !team
                .definition()
                .roles()
                .iter()
                .any(|item| item.role_id().as_str() == role)
            {
                return Err(StoreFault::Design(DesignError::UnknownRole(
                    node.id().clone(),
                )));
            }
            if !run.runtime().is_some_and(|runtime| {
                runtime.bindings().iter().any(|binding| {
                    binding.role().as_str() == role && binding.session_ref() == session_ref
                })
            }) {
                return Err(StoreFault::Design(DesignError::SessionBindingMismatch(
                    node.id().clone(),
                )));
            }
        } else if matches!(node.kind(), crate::NodeKind::Work | crate::NodeKind::Review) {
            return Err(StoreFault::Design(DesignError::MissingAssignment(
                node.id().clone(),
            )));
        }
    }
    Ok(())
}

pub(crate) fn snapshot(
    facts: &OrganizationFacts,
    team_id: &TeamId,
    run_id: &GraphRunId,
    resolver: &dyn crate::RoleSessionIdentityResolver,
) -> Result<Value, StoreFault> {
    let run = crate::run::public_projection::validated_public_run(facts, team_id, run_id)
        .map_err(|_| StoreFault::InvalidFacts)?;
    let public = crate::run::public_projection::graph_projection(run.graph());
    let mut graph =
        super::team_runtime_control::team_public_graph_legacy_json(run_id.as_str(), &public);
    let roles = match run.runtime() {
        Some(runtime) => super::team_runtime_control::team_role_session_receipts_legacy_json(
            runtime.bindings(),
            resolver,
        )
        .ok_or(StoreFault::InvalidFacts)?,
        None => Vec::new(),
    };
    let definition = run.graph().definition();
    for (node, projected) in definition.nodes().iter().zip(
        graph["nodes"]
            .as_array_mut()
            .expect("graph node projection"),
    ) {
        let prompt = node
            .work_assignment()
            .map(|work| work.prompt())
            .or_else(|| node.review_assignment().map(|review| review.prompt()))
            .or_else(|| node.approval_prompt());
        let config = &mut projected["config"];
        if let Some(prompt) = prompt {
            config["prompt"] = json!(prompt);
        }
        if let Some(work) = node.work_assignment() {
            if let Some(kind) = work.output_artifact_kind() {
                config["outputArtifactKind"] = json!(kind);
            }
            config["sessionRef"] = json!(work.session_ref().as_str());
        }
        if let Some(review) = node.review_assignment() {
            config["sessionRef"] = json!(review.session_ref().as_str());
        }
        if let Some(trigger) = node.trigger() {
            config["trigger"] = match trigger {
                crate::StartTrigger::Webhook { path } => json!({"mode":"webhook","path":path}),
                crate::StartTrigger::Cron { expression } => {
                    json!({"mode":"cron","cron":expression})
                }
            };
        }
        projected["roleId"] = json!(
            node.work_assignment()
                .map(|work| work.role_id())
                .or_else(|| node.review_assignment().map(|review| review.role_id()))
        );
    }
    for (edge, projected) in definition.edges().iter().zip(
        graph["edges"]
            .as_array_mut()
            .expect("graph edge projection"),
    ) {
        projected["payload"] =
            json!({"includeUpstreamResult":edge.payload().include_upstream_result()});
        projected["dependency"] = json!(edge.dependency().map(|dependency|json!({"dependencyTaskId":dependency.dependency_task_id(),"taskId":dependency.task_id()})));
    }
    let epoch = match run.start_gate() {
        RunStartGate::Designing { design_epoch, .. } => Some(design_epoch),
        _ => None,
    };
    let runtime_error = super::team_message::terminal_failure(facts, run_id)
        .map(|(node_id, code, message)| {
            json!({"success":false,"error":message,"errorCode":code,"nodeId":node_id.as_str()})
        });
    let version = crate::store::codec::graph_version(definition)?;
    let start_gate = match run.start_gate() {
        RunStartGate::Intake => json!({"status":"intake"}),
        RunStartGate::Started => json!({"status":"started"}),
        RunStartGate::Designing { design_epoch, .. } => {
            json!({"status":"designing","designEpoch":design_epoch,"graphVersion":version})
        }
    };
    Ok(
        json!({"success":true,"workspace":crate::run::public_projection::TeamRunPublicWorkspace::from_run(run),"runtimeError":runtime_error,"teamId":team_id.as_str(),"runId":run_id.as_str(),"startGate":start_gate,"graphVersion":version,"designEpoch":epoch,"graph":graph,"roles":roles}),
    )
}

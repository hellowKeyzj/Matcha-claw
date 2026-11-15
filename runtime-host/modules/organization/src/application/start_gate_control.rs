use platform::trace::session_trace;
use serde_json::json;
use sha2::{Digest, Sha256};

const LEADER_ROLE_ID: &str = "leader";

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct StartGateRuntimeBindingLookup {
    pub endpoint: organization::RuntimeEndpointReference,
    pub agent: organization::ManagedAgentReference,
    pub session_key: String,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) struct StartGateBinding {
    pub(crate) run_id: organization::GraphRunId,
    pub(crate) role_id: organization::RoleId,
    pub(crate) session: crate::RoleSessionReceipt,
    pub(crate) start_gate: organization::RunStartGate,
    pub(crate) workspace: Option<crate::RunWorkspace>,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct StartGatePromptPlan {
    run_id: organization::GraphRunId,
    protocol: Option<String>,
    workspace: Option<crate::RunWorkspace>,
    tool_binding: crate::TeamToolBinding,
    pub(crate) design: bool,
}

impl StartGatePromptPlan {
    pub fn run_id(&self) -> &organization::GraphRunId {
        &self.run_id
    }

    pub fn system_provenance_receipt(&self) -> Option<&str> {
        self.protocol.as_deref()
    }

    pub fn workspace(&self) -> Option<&crate::RunWorkspace> {
        self.workspace.as_ref()
    }

    pub fn tool_binding(&self) -> &crate::TeamToolBinding {
        &self.tool_binding
    }
}

pub(crate) fn prepare_prompt(
    store: &mut crate::OrganizationStore,
    lookup: &StartGateRuntimeBindingLookup,
    resolver: &dyn crate::RoleSessionIdentityResolver,
    inject_prompt: bool,
    request_id: &str,
) -> Result<Option<StartGatePromptPlan>, crate::StoreFault> {
    let Some(binding) = resolve_runtime_binding(store.facts(), lookup, resolver) else {
        return Ok(None);
    };
    let run = store.facts().run(&binding.run_id).ok_or(crate::StoreFault::InvalidFacts)?;
    if binding.workspace.is_some() && !run.workspace_ready() {
        return Err(crate::StoreFault::InvalidFacts);
    }
    let inject_prompt = inject_prompt
        && binding.role_id.as_str() == LEADER_ROLE_ID
        && !matches!(binding.start_gate, crate::RunStartGate::Started);
    let design = inject_prompt && matches!(binding.start_gate, crate::RunStartGate::Designing { .. });
    if inject_prompt && binding.workspace.is_some() {
        store.write_run_team_document(&binding.run_id)?;
    }
    let mut tool_scope = crate::TeamToolScope::Observation;
    let mut protocol = if !inject_prompt {
        None
    } else if design {
        let mut entropy = [0u8; 32];
        getrandom::fill(&mut entropy).map_err(|_| crate::StoreFault::InvalidFacts)?;
        let generation = format!("sgg-{:x}", Sha256::digest(entropy));
        store.register_design_prompt(&binding.run_id, generation.clone())?;
        let run = store
            .facts()
            .run(&binding.run_id)
            .ok_or(crate::StoreFault::InvalidFacts)?;
        let crate::RunStartGate::Designing { design_epoch, .. } = run.start_gate() else {
            return Err(crate::StoreFault::InvalidFacts);
        };
        tool_scope = crate::TeamToolScope::Design {
            design_epoch: design_epoch.clone(),
            prompt_generation: generation.clone(),
        };
        Some(super::design_prompt::compose(store.facts(), run, &generation))
    } else {
        Some(store.facts().team_prompts().text("discussion.body.body").to_owned())
    };
    if binding.workspace.is_some() && let Some(protocol) = &mut protocol {
        protocol.insert_str(0, "请先读取共享工作区中的 TEAM.md，了解团队成员及其职责。\n\n");
    }
    Ok(Some(StartGatePromptPlan {
        run_id: binding.run_id,
        protocol,
        workspace: binding.workspace,
        tool_binding: crate::TeamToolBinding::from_session(
            &binding.session,
            request_id.to_owned(),
            tool_scope,
        ),
        design,
    }))
}

pub(crate) fn resolve_runtime_binding(
    facts: &organization::OrganizationFacts,
    lookup: &StartGateRuntimeBindingLookup,
    resolver: &dyn crate::RoleSessionIdentityResolver,
) -> Option<StartGateBinding> {
    let mut matches = facts.runs().flat_map(|run| {
        run.runtime().into_iter().flat_map(move |receipt| {
            receipt.bindings().iter().filter_map(move |binding| {
                let matched = binding.team() == run.team()
                    && binding.team_run() == run.run_id()
                    && binding.endpoint() == &lookup.endpoint
                    && binding.agent() == &lookup.agent
                    && resolver.session_key(binding).as_deref() == Some(lookup.session_key.as_str());
                matched.then_some((run, binding))
            })
        })
    });
    let Some((run, binding)) = matches.next() else {
        session_trace("runtime.start-gate.binding", || json!({ "outcome": "unmatched" }));
        return None;
    };
    if matches.next().is_some() {
        session_trace("runtime.start-gate.binding", || json!({ "outcome": "ambiguous" }));
        return None;
    }
    session_trace("runtime.start-gate.binding", || json!({
        "outcome": "matched",
        "role": if binding.role().as_str() == LEADER_ROLE_ID { "leader" } else { "member" },
        "gate": match run.start_gate() {
            crate::RunStartGate::Intake => "intake",
            crate::RunStartGate::Designing { .. } => "designing",
            crate::RunStartGate::Started => "started",
        },
    }));
    Some(StartGateBinding {
        run_id: binding.team_run().clone(),
        role_id: binding.role().clone(),
        session: binding.clone(),
        start_gate: run.start_gate().clone(),
        workspace: run.workspace().cloned(),
    })
}

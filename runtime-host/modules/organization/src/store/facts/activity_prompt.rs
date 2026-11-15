use std::collections::BTreeSet;

use super::OrganizationFacts;
use crate::{ActivityKind, ActivityRequest, StoreFault, run::context::node_inputs};

impl OrganizationFacts {
    pub(in crate::store) fn compose_activity_prompt(
        &self,
        request: ActivityRequest,
    ) -> Result<ActivityRequest, StoreFault> {
        let ActivityKind::AgentTask {
            task_id,
            role_id,
            session_ref,
            prompt: _,
        } = &request.activity_kind
        else {
            return Ok(request);
        };
        let run = self.run(&request.run_id).ok_or(StoreFault::InvalidFacts)?;
        let graph = run.graph();
        let node = graph
            .definition()
            .node(&request.node_id)
            .ok_or(StoreFault::InvalidFacts)?;
        let attempt = graph
            .current_attempt(&request.node_id)
            .filter(|attempt| attempt.fence() == &request.fence)
            .ok_or(StoreFault::InvalidFacts)?;
        let upstream = node_inputs(self, run.run_id(), graph, attempt);
        let sources = upstream
            .iter()
            .map(|input| (input.source_node_id.as_str(), &input.source_fence))
            .collect::<BTreeSet<_>>();
        let input_artifact_ids = self
            .artifacts_for_run(run.run_id().as_str())
            .filter(|artifact| sources.contains(&(artifact.node_id(), artifact.fence())))
            .map(|artifact| artifact.artifact_id().clone())
            .collect();
        let prompt = organization::run::scheduler::compose_agent_task_prompt_with_upstream_context(
            run.team(),
            node,
            &request,
            &upstream,
            self.team_prompts(),
        )
        .ok_or(StoreFault::InvalidFacts)?;
        Ok(ActivityRequest {
            activity_kind: ActivityKind::AgentTask {
                task_id: task_id.clone(),
                role_id: role_id.clone(),
                session_ref: session_ref.clone(),
                prompt,
            },
            input_artifact_ids: Some(input_artifact_ids),
            ..request
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        ActivityTarget, EdgeAction, EdgeDefinition, EdgeId, EdgePayloadPolicy, ExecutorPolicy,
        GraphDefinition, GraphRunId, GraphState, NodeDefinition, NodeId, WorkAssignment,
        run::context::ContextInputContent,
    };

    #[test]
    fn upstream_context_respects_edge_payload_policy() {
        let source = NodeId::new("source");
        let target = NodeId::new("target");
        let disabled = EdgeDefinition::new(
            EdgeId::new("disabled"),
            source.clone(),
            "completed",
            target.clone(),
            "input",
            EdgeAction::Activate,
        )
        .with_payload(EdgePayloadPolicy::new(false));
        let enabled = EdgeDefinition::new(
            EdgeId::new("enabled"),
            source.clone(),
            "completed",
            target.clone(),
            "input",
            EdgeAction::Activate,
        );
        let definition = GraphDefinition::new(
            "graph:test",
            "plan:test",
            GraphRunId::new("run:one"),
            "upstream filter",
            vec![
                NodeDefinition::work(
                    source,
                    "source",
                    std::num::NonZeroU32::new(1).unwrap(),
                    WorkAssignment::typed(
                        "task:source",
                        "source prompt",
                        ExecutorPolicy::team_role("leader"),
                        None,
                    ),
                ),
                NodeDefinition::work(
                    target.clone(),
                    "target",
                    std::num::NonZeroU32::new(1).unwrap(),
                    WorkAssignment::typed(
                        "task:target",
                        "target prompt",
                        ExecutorPolicy::team_role("leader"),
                        None,
                    ),
                ),
            ],
            vec![disabled, enabled],
        )
        .unwrap();

        for (edge_id, expected) in [("disabled", Vec::new()), ("enabled", vec!["source result"])] {
            let definition = GraphDefinition::new(
                definition.graph_id(),
                definition.workflow_plan_id(),
                definition.run_id().clone(),
                definition.title(),
                definition.nodes().to_vec(),
                definition
                    .edges()
                    .iter()
                    .filter(|edge| edge.id().as_str() == edge_id)
                    .cloned()
                    .collect(),
            )
            .unwrap();
            let (_temp, mut store) =
                crate::owner::actor::tests::store_with_graph(GraphState::initialize(definition, 1));
            let (_claim, delivery_id, session) =
                crate::owner::actor::tests::claim_native_activity(&mut store, 3);
            store
                .accept_native_terminal_context(&delivery_id, session, "native:source".into())
                .unwrap();
            crate::owner::actor::tests::settle_native_output(
                &mut store,
                &delivery_id,
                organization::NativeTerminalStatus::Completed,
                Some(r#"<team_message>{"summary":"source result","decision":"completed"}</team_message>"#.into()),
                5,
            );
            let run_id = GraphRunId::new("run:one");
            let graph = store.facts().run(&run_id).unwrap().graph();
            let scheduled =
                organization::run::scheduler::schedule_ready_nodes(graph, 1, 0).unwrap();
            let request = scheduled[0]
                .bind_activity_target(ActivityTarget::new("rs0").unwrap(), 6, 1)
                .unwrap();
            let contexts = node_inputs(
                store.facts(),
                &run_id,
                graph,
                graph.current_attempt(&request.node_id).unwrap(),
            );
            assert_eq!(
                contexts
                    .iter()
                    .map(|input| match &input.content {
                        ContextInputContent::NodeResult { summary, .. } => summary.as_str(),
                        _ => unreachable!("expected node result"),
                    })
                    .collect::<Vec<_>>(),
                expected
            );
        }
    }
}

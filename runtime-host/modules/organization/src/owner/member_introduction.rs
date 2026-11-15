use std::{collections::BTreeMap, sync::Arc};

use futures_util::{StreamExt, stream::FuturesUnordered};
use tokio_util::sync::CancellationToken;

use crate::{
    MemberIntroductionError, OrganizationFacts, OrganizationStore, RoleMaterializationAgent,
    TeamCreationFailure, TeamCreationFailureReason, TeamCreationStage, TeamId, TeamMaterialization,
    TeamProvisionMemberStatus, TeamProvisionObserver, TeamProvisionProgress, TeamProvisionStage,
    TeamProvisionUpdate, team::LEADER_ROLE_ID,
};

const INTRODUCTION_CONCURRENCY: usize = 4;

pub(super) enum PreparationError {
    Rejected(TeamCreationFailure),
    Unavailable(TeamCreationFailure),
}

pub(super) fn prepare_manual_team(
    mut materialization: TeamMaterialization,
    facts: &OrganizationFacts,
) -> Result<TeamMaterialization, PreparationError> {
    let definition = materialization.definition();
    if definition.roles().iter().any(|role| {
        role.name().chars().any(char::is_control)
            || role.role_id().as_str().chars().any(char::is_control)
    }) {
        return Err(PreparationError::Rejected(TeamCreationFailure::new(
            TeamCreationStage::Submitting, TeamCreationFailureReason::InvalidInput,
        )));
    }
    let Some(existing) = facts.team(definition.team_id()) else { return Ok(materialization); };
    if existing.tombstoned() || existing.definition() != definition {
        return Err(PreparationError::Unavailable(TeamCreationFailure::new(
            TeamCreationStage::Submitting, TeamCreationFailureReason::StoreConflict,
        )));
    }
    let saved = facts.materialization_requests(definition.team_id()).ok_or_else(|| {
        PreparationError::Unavailable(TeamCreationFailure::new(
            TeamCreationStage::Submitting, TeamCreationFailureReason::StoreInvalid,
        ))
    })?;
    // Existing requests retain their original immutable receipt identity, not a file-write policy.
    if let Some(markdown) = saved.iter().flat_map(|request| request.intent().agents())
        .find(|agent| agent.role().as_str() == LEADER_ROLE_ID)
        .and_then(|agent| agent.agents_markdown())
    {
        materialization = materialization.with_leader_agents_markdown(markdown).map_err(|_| {
            PreparationError::Unavailable(TeamCreationFailure::new(
                TeamCreationStage::Submitting, TeamCreationFailureReason::StoreInvalid,
            ))
        })?;
    }
    if materialization.requests() != saved {
        return Err(PreparationError::Unavailable(TeamCreationFailure::new(
            TeamCreationStage::Submitting, TeamCreationFailureReason::StoreConflict,
        )));
    }
    Ok(materialization)
}

pub(super) async fn generate_missing(
    store: &mut OrganizationStore,
    shared: &super::actor::OrganizationShared,
    team_id: &TeamId,
    observer: Option<&TeamProvisionObserver>,
    cancellation: CancellationToken,
) {
    let Some(team) = store.facts().team(team_id) else { return; };
    let requests = store.facts().materialization_requests(team_id).unwrap_or_default();
    let members = team.definition().roles().iter()
        .filter(|role| role.role_id().as_str() != LEADER_ROLE_ID)
        .enumerate()
        .map(|(index, role)| {
            let binding = requests.iter().find_map(|request| {
                request.intent().agents().iter().find_map(|agent| {
                    if agent.role() != role.role_id() { return None; }
                    match agent.agent() {
                        RoleMaterializationAgent::External { agent } => Some((request.intent().endpoint().clone(), agent.clone())),
                        RoleMaterializationAgent::Managed { .. } => None,
                    }
                })
            });
            (index, role.name().to_owned(), role.role_id().clone(), binding,
                team.member_introductions().contains_key(role.role_id()))
        }).collect::<Vec<_>>();
    if let Some(observer) = observer {
        observer.report(TeamProvisionUpdate::Started(TeamProvisionProgress {
            stage: TeamProvisionStage::GeneratingIntroductions,
            members: members.iter().map(|(_, _, _, _, completed)| {
                if *completed { TeamProvisionMemberStatus::Completed } else { TeamProvisionMemberStatus::Queued }
            }).collect(),
            member_errors: BTreeMap::new(),
        })).await;
    }
    let mut pending = members.into_iter().filter(|(_, _, _, _, completed)| !completed);
    let mut active = FuturesUnordered::new();
    loop {
        while active.len() < INTRODUCTION_CONCURRENCY {
            let Some((index, name, role, binding, _)) = pending.next() else { break; };
            let introductions = shared.member_introductions.as_ref().map(Arc::clone);
            let runtime = binding.as_ref().and_then(|(endpoint, _)| shared.team_runtime_for_endpoint(endpoint));
            let observer = observer.cloned();
            let cancellation = cancellation.child_token();
            active.push(async move {
                if let Some(observer) = &observer {
                    observer.report(TeamProvisionUpdate::Member {
                        index, status: TeamProvisionMemberStatus::Running, error: None,
                    }).await;
                }
                let result = async {
                    if cancellation.is_cancelled() { return Err(MemberIntroductionError::Cancelled); }
                    let introductions = introductions.ok_or(MemberIntroductionError::Unavailable)?;
                    let runtime = runtime.ok_or(MemberIntroductionError::Unavailable)?;
                    let (_, agent) = binding.ok_or(MemberIntroductionError::Unavailable)?;
                    let mut profiles = runtime.read_team_member_profiles_cancellable(vec![agent], cancellation.clone()).await
                        .map_err(|failure| {
                            eprintln!("[organization] phase=member-profile member={index} reason={:?} file={:?}", failure.reason, failure.file);
                            match failure.reason {
                                TeamCreationFailureReason::Cancelled => MemberIntroductionError::Cancelled,
                                TeamCreationFailureReason::Unsupported => MemberIntroductionError::Unsupported,
                                _ => MemberIntroductionError::Unavailable,
                            }
                        })?;
                    if profiles.len() != 1 { return Err(MemberIntroductionError::ModelInvalidResponse); }
                    let profile = profiles.pop().expect("one requested profile");
                    let prompts = shared.team_prompt_settings()?;
                    let request = crate::application::member_introduction::prepare(&name, role.clone(), profile, &prompts);
                    let output = introductions.generate(request, cancellation).await?;
                    if !output.complete || output.text.trim().is_empty() {
                        eprintln!("[organization] phase=member-introduction member={index} reason={}",
                            if !output.complete { "incomplete_output" } else { "empty_output" });
                        return Err(MemberIntroductionError::InvalidOutput);
                    }
                    Ok(output.text.trim().to_owned())
                }.await;
                (index, role, result)
            });
        }
        let Some((index, role, result)) = active.next().await else { break; };
        let result = result.and_then(|body| store.record_member_introduction(team_id, role, body).map_err(|_| MemberIntroductionError::Unavailable));
        if let Err(error) = &result {
            eprintln!("[organization] phase=member-introduction member={index} error={error}");
        }
        if let Some(observer) = observer {
            observer.report(TeamProvisionUpdate::Member {
                index,
                status: if result.is_ok() { TeamProvisionMemberStatus::Completed } else { TeamProvisionMemberStatus::Failed },
                error: result.err(),
            }).await;
        }
    }
    let runs = store.facts().runs().filter(|run| run.team() == team_id
        && matches!(run.lifecycle().state(), crate::GraphRunLifecycleState::Active)
        && run.workspace().is_some_and(|workspace| workspace.is_prepared()))
        .map(|run| run.run_id().clone()).collect::<Vec<_>>();
    for run in runs {
        if let Err(error) = store.write_run_team_document(&run) {
            eprintln!("[organization] phase=team-document error={error:?}");
        }
    }
}

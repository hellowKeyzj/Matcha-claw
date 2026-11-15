use serde::{Deserialize, Serialize, de::DeserializeOwned};

use crate::{
    GraphRunId, IdempotencyKey, ManagedAgentReference, MaterializationReceipt,
    MaterializationRejection, MaterializationSource, MemberId, RoleAgentMaterialization,
    RoleAssignment, RoleId, RoleKind, RoleMaterializationAgent, RoleMaterializationOwnership,
    RoleMaterializationReceipt, RuntimeEndpointReference, TeamDefinition, TeamId,
    TeamMaterializationCleanup, TeamMaterializationIntent, TeamMaterializationLifecycle,
    TeamMaterializationRemoval, TeamMaterializationRequest, TeamMember, TeamRevision, TeamRole,
    TombstonedMaterialization,
    team::lifecycle::TeamMaterializationGroups,
    ports::materialization::NativeWorkspaceReceipt,
    run::{WorkflowPlan, WorkflowTask},
    store::{
        PendingWorkflowPlanAdmission, StoreFault, TeamFacts, WorkflowTemplateFacts,
        content::{ContentRef, ContentScope, ContentStore},
        facts::PurgedRunMarker,
        schema::{RecordKey, RecordKind, StoredRecord},
    },
};

pub(in crate::store) enum TeamRecord {
    Team(TeamFacts),
    Materialization(TeamMaterializationGroups),
    WorkflowTemplate(WorkflowTemplateFacts),
    WorkflowAdmission(PendingWorkflowPlanAdmission),
    PurgedRun(PurgedRunMarker),
}

fn read_text(
    content: &ContentStore,
    team: &TeamId,
    reference: &ContentRef,
) -> Result<String, StoreFault> {
    String::from_utf8(content.read(ContentScope::Team(team), reference)?)
        .map_err(|_| StoreFault::InvalidFacts)
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct TeamRow {
    team_id: String,
    name: String,
    members: Vec<(String, String)>,
    roles: Vec<(String, String, Kind)>,
    assignments: Vec<(String, String)>,
    revision: u64,
    tombstoned: bool,
    task_number_high_water_mark: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    workspace_directory_name: Option<String>,
    #[serde(default, skip_serializing_if = "std::collections::BTreeMap::is_empty")]
    member_introductions: std::collections::BTreeMap<String, ContentRef>,
}

#[derive(Serialize, Deserialize)]
enum Kind {
    Leader,
    Member,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct MaterializationRow {
    team_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    requests: Option<Vec<Request>>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    groups: Vec<Lifecycle>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    lifecycle: Option<Lifecycle>,
}

#[derive(Serialize, Deserialize)]
enum Lifecycle {
    Requested(Request),
    Rejected {
        request: Request,
        rejection: Rejection,
    },
    OutcomeUnknown(Request),
    Confirmed(Receipt),
    TombstonedNone(Request),
    TombstonedUnknown(Request),
    TombstonedConfirmed {
        receipt: Receipt,
        cleanup: Cleanup,
    },
}

#[derive(Serialize, Deserialize)]
enum Rejection {
    Permanent,
    Retryable,
}

impl From<MaterializationRejection> for Rejection {
    fn from(value: MaterializationRejection) -> Self {
        match value {
            MaterializationRejection::Permanent => Self::Permanent,
            MaterializationRejection::Retryable => Self::Retryable,
        }
    }
}

impl From<Rejection> for MaterializationRejection {
    fn from(value: Rejection) -> Self {
        match value {
            Rejection::Permanent => Self::Permanent,
            Rejection::Retryable => Self::Retryable,
        }
    }
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    endpoint: String,
    source: Source,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    source_agent: Option<String>,
    agents: Vec<Agent>,
    idempotency_key: String,
}

#[derive(Serialize, Deserialize)]
enum Source {
    Manual,
    TeamSkill,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Agent {
    role: String,
    binding: Binding,
    tools: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    skills: Vec<String>,
    agents_markdown: Option<ContentRef>,
}

#[derive(Serialize, Deserialize)]
enum Binding {
    Managed { name: String },
    External { agent: String },
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Receipt {
    endpoint: String,
    roles: Vec<RoleReceipt>,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct RoleReceipt {
    role: String,
    agent: String,
    ownership: Ownership,
    endpoint: String,
    native_workspace: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    skills: Vec<(String, [u8; 32])>,
    agents_markdown: Option<ContentRef>,
}

#[derive(Serialize, Deserialize)]
enum Ownership {
    Managed,
    External,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Removal {
    receipt: Receipt,
    idempotency_key: String,
}

#[derive(Serialize, Deserialize)]
enum Cleanup {
    Pending(Removal),
    Confirmed(Removal),
    Rejected {
        removal: Removal,
        rejection: Rejection,
    },
    OutcomeUnknown(Removal),
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct TemplateRow {
    team_id: String,
    source_identity: String,
    revision: u64,
    plan: Plan,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Plan {
    workflow_plan_id: String,
    run_id: String,
    title: String,
    status: String,
    tasks: Vec<Task>,
    idempotency_key: String,
    created_at: u64,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Task {
    task_id: String,
    role_id: String,
    title: String,
    prompt: ContentRef,
    depends_on_task_ids: Vec<String>,
    output_artifact_kind: Option<String>,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct AdmissionRow {
    team_id: String,
    run_id: String,
    creation_idempotency_key: String,
    team_revision: u64,
    source_identity: String,
    created_at: u64,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct PurgedRow {
    run_id: String,
    idempotency_key: String,
    purged_at: u64,
}

pub(in crate::store) fn encode_team(team: &TeamFacts, content: &ContentStore) -> Result<StoredRecord, StoreFault> {
    let definition = team.definition();
    store_record(
        RecordKind::Team,
        team.team_id().as_str(),
        Some(team.team_id().as_str()),
        None,
        TeamRow {
            team_id: team.team_id().as_str().to_owned(),
            name: definition.name().to_owned(),
            members: definition
                .members()
                .iter()
                .map(|member| {
                    (
                        member.member_id().as_str().to_owned(),
                        member.name().to_owned(),
                    )
                })
                .collect(),
            roles: definition
                .roles()
                .iter()
                .map(|role| {
                    (
                        role.role_id().as_str().to_owned(),
                        role.name().to_owned(),
                        match role.kind() {
                            RoleKind::Leader => Kind::Leader,
                            RoleKind::Member => Kind::Member,
                        },
                    )
                })
                .collect(),
            assignments: definition
                .assignments()
                .iter()
                .map(|assignment| {
                    (
                        assignment.member_id().as_str().to_owned(),
                        assignment.role_id().as_str().to_owned(),
                    )
                })
                .collect(),
            revision: team.revision().get(),
            tombstoned: team.tombstoned(),
            task_number_high_water_mark: team.task_number_high_water_mark(),
            workspace_directory_name: team.workspace_directory_name().map(str::to_owned),
            member_introductions: team.member_introductions().iter().map(|(role, body)| {
                content.put(ContentScope::Team(team.team_id()), body.as_bytes())
                    .map(|reference| (role.as_str().to_owned(), reference))
            }).collect::<Result<_, _>>()?,
        },
    )
}

impl crate::OrganizationStore {
    pub fn relocation_receipts(target_host: &std::path::Path) -> Result<Vec<MaterializationReceipt>, StoreFault> {
        let root = target_host.join("organization");
        if !root.join("state.sqlite").try_exists().map_err(|error| StoreFault::Read(error.kind()))? {
            return Ok(Vec::new());
        }
        let root = platform::state_dir::CanonicalStateDir::open_existing(root).map_err(|_| StoreFault::InvalidFacts)?;
        root.open_regular_file_readonly("state.sqlite").map_err(|_| StoreFault::InvalidFacts)?
            .ok_or(StoreFault::InvalidFacts)?;
        let store = Self::open_live(root.as_path().join("state.sqlite"))?;
        Ok(store.facts().materializations().cloned().collect())
    }
}

fn relocation_suffix(path: &std::path::Path, root: &std::path::Path) -> Option<std::path::PathBuf> {
    #[cfg(not(windows))]
    {
        path.strip_prefix(root).ok().map(std::path::Path::to_owned)
    }
    #[cfg(windows)]
    {
        use std::path::{Component, Prefix};

        let mut parts = path.components();
        for expected in root.components() {
            let equal = match (parts.next()?, expected) {
                (Component::Prefix(actual), Component::Prefix(expected)) => match (actual.kind(), expected.kind()) {
                    (Prefix::Disk(actual) | Prefix::VerbatimDisk(actual), Prefix::Disk(expected) | Prefix::VerbatimDisk(expected)) => {
                        actual.eq_ignore_ascii_case(&expected)
                    }
                    (Prefix::UNC(server, share) | Prefix::VerbatimUNC(server, share), Prefix::UNC(expected_server, expected_share) | Prefix::VerbatimUNC(expected_server, expected_share)) => {
                        server.to_str()?.eq_ignore_ascii_case(expected_server.to_str()?)
                            && share.to_str()?.eq_ignore_ascii_case(expected_share.to_str()?)
                    }
                    _ => false,
                },
                (Component::RootDir, Component::RootDir) => true,
                (Component::Normal(actual), Component::Normal(expected)) => {
                    actual.to_str()?.eq_ignore_ascii_case(expected.to_str()?)
                }
                _ => false,
            };
            if !equal { return None; }
        }
        Some(parts.collect())
    }
}

pub(in crate::store) fn relocate_native_workspaces(
    record: &mut StoredRecord,
    directories: &[(&std::path::Path, &std::path::Path)],
) -> Result<usize, StoreFault> {
    use std::path::{Component, Path};

    fn relocate(receipt: &mut Receipt, directories: &[(&Path, &Path)]) -> Result<usize, StoreFault> {
        let mut count = 0;
        for role in &mut receipt.roles {
            let Some(workspace) = role.native_workspace.as_mut() else { continue; };
            let path = Path::new(workspace);
            let replacement = directories.iter().find_map(|(source, target)| {
                relocation_suffix(path, source).map(|relative| target.join(relative))
            });
            let Some(replacement) = replacement else { continue; };
            if !path.is_absolute() || path.components().any(|part| matches!(part, Component::ParentDir | Component::CurDir)) {
                return Err(StoreFault::InvalidFacts);
            }
            let existing = replacement.ancestors().find(|path| std::fs::symlink_metadata(path).is_ok())
                .ok_or(StoreFault::InvalidFacts)?;
            platform::state_dir::CanonicalStateDir::open_existing(existing).map_err(|_| StoreFault::InvalidFacts)?;
            *workspace = replacement.to_str().ok_or(StoreFault::InvalidFacts)?.to_owned();
            count += 1;
        }
        Ok(count)
    }

    let mut row: MaterializationRow = serde_json::from_slice(&record.payload).map_err(|_| StoreFault::InvalidFacts)?;
    let mut count = 0;
    for lifecycle in row.groups.iter_mut().chain(row.lifecycle.iter_mut()) {
        match lifecycle {
            Lifecycle::Confirmed(receipt) => count += relocate(receipt, directories)?,
            Lifecycle::TombstonedConfirmed { receipt, cleanup } => {
                count += relocate(receipt, directories)?;
                let removal = match cleanup {
                    Cleanup::Pending(removal) | Cleanup::Confirmed(removal)
                    | Cleanup::Rejected { removal, .. } | Cleanup::OutcomeUnknown(removal) => removal,
                };
                count += relocate(&mut removal.receipt, directories)?;
            }
            _ => {}
        }
    }
    if count != 0 {
        record.payload = serde_json::to_vec(&row).map_err(|_| StoreFault::InvalidFacts)?;
    }
    Ok(count)
}

pub(in crate::store) fn encode_materialization(
    materialization: &TeamMaterializationGroups,
    content: &ContentStore,
) -> Result<StoredRecord, StoreFault> {
    let team = materialization.team().ok_or(StoreFault::InvalidFacts)?;
    let groups = materialization.groups().iter().map(|group| encode_lifecycle(group, content))
        .collect::<Result<Vec<_>, _>>()?;
    let requests = materialization.requests.as_ref().map(|requests| requests.iter()
        .map(|request| Request::encode(request, content)).collect::<Result<Vec<_>, _>>()).transpose()?;
    store_record(
        RecordKind::Materialization,
        team.as_str(),
        Some(team.as_str()),
        None,
        MaterializationRow {
            team_id: team.as_str().to_owned(),
            requests,
            groups,
            lifecycle: None,
        },
    )
}

fn encode_lifecycle(
    lifecycle: &TeamMaterializationLifecycle,
    content: &ContentStore,
) -> Result<Lifecycle, StoreFault> {
    let team = lifecycle.team().ok_or(StoreFault::InvalidFacts)?;
    let value = match lifecycle {
        TeamMaterializationLifecycle::Requested(request) => {
            Lifecycle::Requested(Request::encode(request, content)?)
        }
        TeamMaterializationLifecycle::Rejected { request, rejection } => Lifecycle::Rejected {
            request: Request::encode(request, content)?,
            rejection: (*rejection).into(),
        },
        TeamMaterializationLifecycle::OutcomeUnknown(request) => {
            Lifecycle::OutcomeUnknown(Request::encode(request, content)?)
        }
        TeamMaterializationLifecycle::Confirmed(receipt) => {
            Lifecycle::Confirmed(Receipt::encode(receipt, content)?)
        }
        TeamMaterializationLifecycle::Tombstoned(TombstonedMaterialization::None(request)) => {
            Lifecycle::TombstonedNone(Request::encode(request, content)?)
        }
        TeamMaterializationLifecycle::Tombstoned(TombstonedMaterialization::OutcomeUnknown(
            request,
        )) => Lifecycle::TombstonedUnknown(Request::encode(request, content)?),
        TeamMaterializationLifecycle::Tombstoned(TombstonedMaterialization::Confirmed {
            receipt,
            cleanup,
        }) => {
            let cleanup = match cleanup {
                TeamMaterializationCleanup::Pending(removal) => {
                    Cleanup::Pending(Removal::encode(removal, team, content)?)
                }
                TeamMaterializationCleanup::Confirmed(removal) => {
                    Cleanup::Confirmed(Removal::encode(removal, team, content)?)
                }
                TeamMaterializationCleanup::Rejected { removal, rejection } => Cleanup::Rejected {
                    removal: Removal::encode(removal, team, content)?,
                    rejection: (*rejection).into(),
                },
                TeamMaterializationCleanup::OutcomeUnknown(removal) => {
                    Cleanup::OutcomeUnknown(Removal::encode(removal, team, content)?)
                }
            };
            Lifecycle::TombstonedConfirmed {
                receipt: Receipt::encode(receipt, content)?,
                cleanup,
            }
        }
    };
    Ok(value)
}

pub(in crate::store) fn encode_template(
    template: &WorkflowTemplateFacts,
    content: &ContentStore,
) -> Result<StoredRecord, StoreFault> {
    let plan = template.plan();
    let plan = Plan {
        workflow_plan_id: plan.workflow_plan_id().to_owned(),
        run_id: plan.run_id().to_owned(),
        title: plan.title().to_owned(),
        status: plan.status().to_owned(),
        tasks: plan
            .tasks()
            .iter()
            .map(|task| {
                Ok(Task {
                    task_id: task.task_id().to_owned(),
                    role_id: task.role_id().to_owned(),
                    title: task.title().to_owned(),
                    prompt: content.put(ContentScope::Team(template.team()), task.prompt().as_bytes())?,
                    depends_on_task_ids: task.depends_on_task_ids().to_vec(),
                    output_artifact_kind: task.output_artifact_kind().map(str::to_owned),
                })
            })
            .collect::<Result<Vec<_>, StoreFault>>()?,
        idempotency_key: plan.idempotency_key().to_owned(),
        created_at: plan.created_at(),
    };
    store_record(
        RecordKind::WorkflowTemplate,
        template.team().as_str(),
        Some(template.team().as_str()),
        None,
        TemplateRow {
            team_id: template.team().as_str().to_owned(),
            source_identity: template.source_identity().to_owned(),
            revision: template.revision(),
            plan,
        },
    )
}

pub(in crate::store) fn encode_admission(
    admission: &PendingWorkflowPlanAdmission,
) -> Result<StoredRecord, StoreFault> {
    store_record(
        RecordKind::WorkflowAdmission,
        admission.run_id().as_str(),
        Some(admission.team_id().as_str()),
        Some(admission.run_id().as_str()),
        AdmissionRow {
            team_id: admission.team_id().as_str().to_owned(),
            run_id: admission.run_id().as_str().to_owned(),
            creation_idempotency_key: admission.creation_idempotency_key().to_owned(),
            team_revision: admission.team_revision().get(),
            source_identity: admission.source_identity().to_owned(),
            created_at: admission.created_at(),
        },
    )
}

pub(in crate::store) fn encode_purged(
    marker: &PurgedRunMarker,
) -> Result<StoredRecord, StoreFault> {
    store_record(
        RecordKind::PurgedRun,
        marker.run_id().as_str(),
        None,
        Some(marker.run_id().as_str()),
        PurgedRow {
            run_id: marker.run_id().as_str().to_owned(),
            idempotency_key: marker.idempotency_key().to_owned(),
            purged_at: marker.purged_at(),
        },
    )
}

pub(in crate::store) fn decode(
    record: &StoredRecord,
    content: &ContentStore,
) -> Result<TeamRecord, StoreFault> {
    match record.key.kind {
        RecordKind::Team => {
            let row: TeamRow = read_record(record)?;
            check_key(record, &row.team_id, Some(&row.team_id), None)?;
            let members = row
                .members
                .into_iter()
                .map(|(id, name)| {
                    TeamMember::try_new(
                        MemberId::try_new(id).map_err(|_| StoreFault::InvalidFacts)?,
                        name,
                    )
                    .map_err(|_| StoreFault::InvalidFacts)
                })
                .collect::<Result<Vec<_>, _>>()?;
            let roles = row
                .roles
                .into_iter()
                .map(|(id, name, kind)| {
                    TeamRole::try_new(
                        RoleId::try_new(id).map_err(|_| StoreFault::InvalidFacts)?,
                        name,
                        match kind {
                            Kind::Leader => RoleKind::Leader,
                            Kind::Member => RoleKind::Member,
                        },
                    )
                    .map_err(|_| StoreFault::InvalidFacts)
                })
                .collect::<Result<Vec<_>, _>>()?;
            let assignments = row
                .assignments
                .into_iter()
                .map(|(member, role)| {
                    Ok(RoleAssignment::new(
                        MemberId::try_new(member).map_err(|_| StoreFault::InvalidFacts)?,
                        RoleId::try_new(role).map_err(|_| StoreFault::InvalidFacts)?,
                    ))
                })
                .collect::<Result<Vec<_>, StoreFault>>()?;
            let definition = TeamDefinition::try_new(
                TeamId::try_new(row.team_id).map_err(|_| StoreFault::InvalidFacts)?,
                row.name,
                members,
                roles,
                assignments,
            )
            .map_err(|_| StoreFault::InvalidFacts)?;
            let mut team = TeamFacts::new(
                definition,
                TeamRevision::try_new(row.revision).map_err(|_| StoreFault::InvalidFacts)?,
                row.tombstoned,
            );
            team.restore_task_number_high_water_mark(row.task_number_high_water_mark).map_err(|_| StoreFault::InvalidFacts)?;
            team.restore_workspace_directory_name(row.workspace_directory_name).map_err(|_| StoreFault::InvalidFacts)?;
            let introductions = row.member_introductions.into_iter().map(|(role, reference)| {
                Ok((RoleId::try_new(role).map_err(|_| StoreFault::InvalidFacts)?, read_text(content, team.team_id(), &reference)?))
            }).collect::<Result<_, StoreFault>>()?;
            team.restore_member_introductions(introductions).map_err(|_| StoreFault::InvalidFacts)?;
            Ok(TeamRecord::Team(team))
        }
        RecordKind::Materialization => {
            let row: MaterializationRow = read_record(record)?;
            check_key(record, &row.team_id, Some(&row.team_id), None)?;
            let team = TeamId::try_new(row.team_id).map_err(|_| StoreFault::InvalidFacts)?;
            let (groups, requests) = match (row.groups.is_empty(), row.lifecycle) {
                (true, Some(lifecycle)) if row.requests.is_none() => {
                    let lifecycle = decode_lifecycle(lifecycle, &team, content)?;
                    let requests = lifecycle.request().cloned().map(|request| vec![request]);
                    (vec![lifecycle], requests)
                }
                (false, None) => {
                    let groups = row.groups.into_iter().map(|group| decode_lifecycle(group, &team, content))
                        .collect::<Result<Vec<_>, _>>()?;
                    let requests = row.requests.map(|requests| requests.into_iter()
                        .map(|request| request.decode(&team, content)).collect::<Result<Vec<_>, _>>()).transpose()?;
                    (groups, requests)
                }
                _ => return Err(StoreFault::CorruptRecord),
            };
            Ok(TeamRecord::Materialization(TeamMaterializationGroups { requests, groups }))
        }
        RecordKind::WorkflowTemplate => {
            let row: TemplateRow = read_record(record)?;
            check_key(record, &row.team_id, Some(&row.team_id), None)?;
            let team = TeamId::try_new(row.team_id).map_err(|_| StoreFault::InvalidFacts)?;
            let plan = row.plan;
            let tasks = plan
                .tasks
                .into_iter()
                .map(|task| {
                    Ok(WorkflowTask::new(
                        task.task_id,
                        task.role_id,
                        task.title,
                        read_text(content, &team, &task.prompt)?,
                        task.depends_on_task_ids,
                        task.output_artifact_kind,
                    ))
                })
                .collect::<Result<Vec<_>, StoreFault>>()?;
            Ok(TeamRecord::WorkflowTemplate(
                WorkflowTemplateFacts::from_plan(
                    team,
                    row.source_identity,
                    row.revision,
                    WorkflowPlan::new(
                        plan.workflow_plan_id,
                        plan.run_id,
                        plan.title,
                        plan.status,
                        tasks,
                        plan.idempotency_key,
                        plan.created_at,
                    ),
                )
                .map_err(|_| StoreFault::InvalidFacts)?,
            ))
        }
        RecordKind::WorkflowAdmission => {
            let row: AdmissionRow = read_record(record)?;
            check_key(record, &row.run_id, Some(&row.team_id), Some(&row.run_id))?;
            Ok(TeamRecord::WorkflowAdmission(
                PendingWorkflowPlanAdmission::try_new(
                    TeamId::try_new(row.team_id).map_err(|_| StoreFault::InvalidFacts)?,
                    GraphRunId::new(row.run_id),
                    row.creation_idempotency_key,
                    TeamRevision::try_new(row.team_revision)
                        .map_err(|_| StoreFault::InvalidFacts)?,
                    row.source_identity,
                    row.created_at,
                )
                .map_err(|_| StoreFault::InvalidFacts)?,
            ))
        }
        RecordKind::PurgedRun => {
            let row: PurgedRow = read_record(record)?;
            check_key(record, &row.run_id, None, Some(&row.run_id))?;
            Ok(TeamRecord::PurgedRun(
                PurgedRunMarker::try_new(
                    GraphRunId::new(row.run_id),
                    row.idempotency_key,
                    row.purged_at,
                )
                .map_err(|_| StoreFault::InvalidFacts)?,
            ))
        }
        _ => Err(StoreFault::CorruptRecord),
    }
}

fn decode_lifecycle(
    lifecycle: Lifecycle,
    team: &TeamId,
    content: &ContentStore,
) -> Result<TeamMaterializationLifecycle, StoreFault> {
    Ok(match lifecycle {
        Lifecycle::Requested(request) => TeamMaterializationLifecycle::Requested(request.decode(team, content)?),
        Lifecycle::Rejected { request, rejection } => TeamMaterializationLifecycle::Rejected {
            request: request.decode(team, content)?, rejection: rejection.into(),
        },
        Lifecycle::OutcomeUnknown(request) => TeamMaterializationLifecycle::OutcomeUnknown(request.decode(team, content)?),
        Lifecycle::Confirmed(receipt) => TeamMaterializationLifecycle::Confirmed(receipt.decode(team, content)?),
        Lifecycle::TombstonedNone(request) => TeamMaterializationLifecycle::Tombstoned(
            TombstonedMaterialization::None(request.decode(team, content)?),
        ),
        Lifecycle::TombstonedUnknown(request) => TeamMaterializationLifecycle::Tombstoned(
            TombstonedMaterialization::OutcomeUnknown(request.decode(team, content)?),
        ),
        Lifecycle::TombstonedConfirmed { receipt, cleanup } => {
            let receipt = receipt.decode(team, content)?;
            let cleanup = match cleanup {
                Cleanup::Pending(removal) => TeamMaterializationCleanup::Pending(removal.decode(team, content)?),
                Cleanup::Confirmed(removal) => TeamMaterializationCleanup::Confirmed(removal.decode(team, content)?),
                Cleanup::Rejected { removal, rejection } => TeamMaterializationCleanup::Rejected {
                    removal: removal.decode(team, content)?, rejection: rejection.into(),
                },
                Cleanup::OutcomeUnknown(removal) => TeamMaterializationCleanup::OutcomeUnknown(removal.decode(team, content)?),
            };
            let removal = match &cleanup {
                TeamMaterializationCleanup::Pending(removal)
                | TeamMaterializationCleanup::Confirmed(removal)
                | TeamMaterializationCleanup::Rejected { removal, .. }
                | TeamMaterializationCleanup::OutcomeUnknown(removal) => removal,
            };
            if removal.receipt() != &receipt { return Err(StoreFault::InvalidFacts); }
            TeamMaterializationLifecycle::Tombstoned(TombstonedMaterialization::Confirmed { receipt, cleanup })
        }
    })
}

impl Request {
    fn encode(
        request: &TeamMaterializationRequest,
        content: &ContentStore,
    ) -> Result<Self, StoreFault> {
        let intent = request.intent();
        let agents = intent
            .agents()
            .iter()
            .map(|agent| {
                Ok(Agent {
                    role: agent.role().as_str().to_owned(),
                    binding: match agent.agent() {
                        RoleMaterializationAgent::Managed { name } => {
                            Binding::Managed { name: name.clone() }
                        }
                        RoleMaterializationAgent::External { agent } => Binding::External {
                            agent: agent.as_str().to_owned(),
                        },
                    },
                    tools: agent.tools().to_vec(),
                    skills: agent.skills().to_vec(),
                    agents_markdown: agent
                        .agents_markdown()
                        .map(|text| content.put(ContentScope::Team(intent.team()), text.as_bytes()))
                        .transpose()?,
                })
            })
            .collect::<Result<Vec<_>, StoreFault>>()?;
        Ok(Self {
            endpoint: intent.endpoint().as_str().to_owned(),
            source_agent: intent.source_agent().map(|agent| agent.as_str().to_owned()),
            source: match intent.source() {
                MaterializationSource::Manual => Source::Manual,
                MaterializationSource::TeamSkill => Source::TeamSkill,
            },
            agents,
            idempotency_key: request.idempotency_key().as_str().to_owned(),
        })
    }

    fn decode(
        self,
        team: &TeamId,
        content: &ContentStore,
    ) -> Result<TeamMaterializationRequest, StoreFault> {
        let agents = self
            .agents
            .into_iter()
            .map(|agent| {
                let role = RoleId::try_new(agent.role).map_err(|_| StoreFault::InvalidFacts)?;
                let mut value = match agent.binding {
                    Binding::Managed { name } => RoleAgentMaterialization::managed(role, name)
                        .map_err(|_| StoreFault::InvalidFacts)?,
                    Binding::External { agent } => RoleAgentMaterialization::external(
                        role,
                        ManagedAgentReference::try_new(agent)
                            .map_err(|_| StoreFault::InvalidFacts)?,
                    ),
                }
                .with_tools(agent.tools).with_skills(agent.skills);
                if let Some(body) = agent.agents_markdown {
                    value = value.with_agents_markdown(read_text(content, team, &body)?);
                }
                Ok(value)
            })
            .collect::<Result<Vec<_>, StoreFault>>()?;
        let intent = TeamMaterializationIntent::try_new(
            team.clone(),
            RuntimeEndpointReference::try_new(self.endpoint)
                .map_err(|_| StoreFault::InvalidFacts)?,
            match self.source {
                Source::Manual => MaterializationSource::Manual,
                Source::TeamSkill => MaterializationSource::TeamSkill,
            },
            agents,
        )
        .map_err(|_| StoreFault::InvalidFacts)?
        .with_source_agent(self.source_agent.map(ManagedAgentReference::try_new).transpose().map_err(|_| StoreFault::InvalidFacts)?);
        Ok(TeamMaterializationRequest::new(
            intent,
            IdempotencyKey::try_new(self.idempotency_key).map_err(|_| StoreFault::InvalidFacts)?,
        ))
    }
}

impl Receipt {
    fn encode(
        receipt: &MaterializationReceipt,
        content: &ContentStore,
    ) -> Result<Self, StoreFault> {
        let roles = receipt
            .roles()
            .iter()
            .map(|role| {
                Ok(RoleReceipt {
                    role: role.role().as_str().to_owned(),
                    agent: role.agent().as_str().to_owned(),
                    ownership: match role.ownership() {
                        RoleMaterializationOwnership::Managed => Ownership::Managed,
                        RoleMaterializationOwnership::External => Ownership::External,
                    },
                    endpoint: role.endpoint().as_str().to_owned(),
                    skills: role.skills().to_vec(),
                    native_workspace: role
                        .native_workspace()
                        .map(|workspace| workspace.as_str().to_owned()),
                    agents_markdown: role
                        .agents_markdown()
                        .map(|text| content.put(ContentScope::Team(receipt.team()), text.as_bytes()))
                        .transpose()?,
                })
            })
            .collect::<Result<Vec<_>, StoreFault>>()?;
        Ok(Self {
            endpoint: receipt.endpoint().as_str().to_owned(),
            roles,
        })
    }

    fn decode(
        self,
        team: &TeamId,
        content: &ContentStore,
    ) -> Result<MaterializationReceipt, StoreFault> {
        let roles = self
            .roles
            .into_iter()
            .map(|role| {
                let id = RoleId::try_new(role.role).map_err(|_| StoreFault::InvalidFacts)?;
                let agent = ManagedAgentReference::try_new(role.agent)
                    .map_err(|_| StoreFault::InvalidFacts)?;
                let ownership = match role.ownership {
                    Ownership::Managed => RoleMaterializationOwnership::Managed,
                    Ownership::External => RoleMaterializationOwnership::External,
                };
                let endpoint = RuntimeEndpointReference::try_new(role.endpoint)
                    .map_err(|_| StoreFault::InvalidFacts)?;
                let mut receipt = match role.native_workspace {
                    Some(workspace) => RoleMaterializationReceipt::with_native_workspace(
                        id,
                        agent,
                        ownership,
                        endpoint,
                        NativeWorkspaceReceipt::try_new(workspace)
                            .map_err(|_| StoreFault::InvalidFacts)?,
                    ),
                    None => {
                        RoleMaterializationReceipt::with_ownership(id, agent, ownership, endpoint)
                    }
                };
                receipt = receipt.with_skills(role.skills);
                if let Some(body) = role.agents_markdown {
                    receipt = receipt.with_agents_markdown(read_text(content, team, &body)?);
                }
                Ok(receipt)
            })
            .collect::<Result<Vec<_>, StoreFault>>()?;
        MaterializationReceipt::try_new(
            team.clone(),
            RuntimeEndpointReference::try_new(self.endpoint)
                .map_err(|_| StoreFault::InvalidFacts)?,
            roles,
        )
        .map_err(|_| StoreFault::InvalidFacts)
    }
}

impl Removal {
    fn encode(
        removal: &TeamMaterializationRemoval,
        team: &TeamId,
        content: &ContentStore,
    ) -> Result<Self, StoreFault> {
        if removal.receipt().team() != team {
            return Err(StoreFault::InvalidFacts);
        }
        Ok(Self {
            receipt: Receipt::encode(removal.receipt(), content)?,
            idempotency_key: removal.idempotency_key().as_str().to_owned(),
        })
    }

    fn decode(
        self,
        team: &TeamId,
        content: &ContentStore,
    ) -> Result<TeamMaterializationRemoval, StoreFault> {
        Ok(TeamMaterializationRemoval::new(
            self.receipt.decode(team, content)?,
            IdempotencyKey::try_new(self.idempotency_key).map_err(|_| StoreFault::InvalidFacts)?,
        ))
    }
}

fn store_record<T: Serialize>(
    kind: RecordKind,
    id: &str,
    team_id: Option<&str>,
    run_id: Option<&str>,
    value: T,
) -> Result<StoredRecord, StoreFault> {
    Ok(StoredRecord {
        key: RecordKey {
            kind,
            scope: String::new(),
            id: id.to_owned(),
        },
        team_id: team_id.map(str::to_owned),
        run_id: run_id.map(str::to_owned),
        payload: serde_json::to_vec(&value).map_err(|_| StoreFault::InvalidFacts)?,
    })
}

fn read_record<T: DeserializeOwned>(record: &StoredRecord) -> Result<T, StoreFault> {
    serde_json::from_slice(&record.payload).map_err(|_| StoreFault::CorruptRecord)
}

fn check_key(
    record: &StoredRecord,
    id: &str,
    team: Option<&str>,
    run: Option<&str>,
) -> Result<(), StoreFault> {
    if !record.key.scope.is_empty()
        || record.key.id != id
        || record.team_id.as_deref() != team
        || record.run_id.as_deref() != run
    {
        return Err(StoreFault::CorruptRecord);
    }
    Ok(())
}

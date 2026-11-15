use super::*;
use crate::store::{
    StoreFault,
    content::ContentStore,
    records::{
        execution::{self, ExecutionRecord},
        run,
        team::{self, TeamRecord},
    },
    schema::{RecordChange, RecordKey, RecordKind, StoredRecord},
};

impl OrganizationFacts {
    // A failed refresh invalidates the store handle; durable.rs requires a cold reload
    // before another operation. Imported records never replay business commands.
    pub(crate) fn apply_record_changes(
        &mut self,
        changes: Vec<RecordChange>,
        contents: &ContentStore,
    ) -> Result<(), StoreFault> {
        if changes.is_empty() {
            return Ok(());
        }
        let workspace_changed = changes.iter().any(|change| {
            let key = match change {
                RecordChange::Put(record) => &record.key,
                RecordChange::Delete(key) => key,
            };
            matches!(key.kind, RecordKind::Team | RecordKind::RunHeader)
        });
        let mut graphs: BTreeMap<String, Vec<RecordChange>> = BTreeMap::new();
        let mut new_run_watermarks = BTreeMap::new();
        let mut decision_changes = Vec::new();
        let mut puts = Vec::new();
        let mut deletes = Vec::new();
        for change in changes {
            if let RecordChange::Put(record) = &change {
                if record.key.kind == RecordKind::RunHeader && !self.runs.contains_key(&record.key.scope)
                    && let Some(team) = record.team_id.as_deref().and_then(|id| self.teams.get(id))
                {
                    new_run_watermarks.insert(record.key.scope.clone(), team.task_number_high_water_mark);
                }
                if record.key.kind == RecordKind::TeamPrompts {
                    self.team_prompts = crate::store::records::prompts::decode(record)?;
                    continue;
                }
            }
            let key = match &change {
                RecordChange::Put(record) => &record.key,
                RecordChange::Delete(key) => key,
            };
            if matches!(key.kind, RecordKind::Decision | RecordKind::DecisionEvent) {
                decision_changes.push(change);
            } else if graph_record(key.kind) {
                graphs.entry(key.scope.clone()).or_default().push(change);
            } else {
                match change {
                    RecordChange::Put(record) => puts.push(record),
                    RecordChange::Delete(key) => deletes.push(key),
                }
            }
        }
        execution::decision::apply_changes(&mut self.decisions, decision_changes, contents)?;
        let mut replaced_approvals = BTreeSet::new();
        for record in &puts {
            match record.key.kind {
                RecordKind::Delivery => {
                    let id = crate::DeliveryId::new(&record.key.id)
                        .map_err(|_| StoreFault::CorruptRecord)?;
                    self.refresh_delivery_indexes(&id, None)
                        .map_err(|_| StoreFault::CorruptRecord)?;
                    self.deliveries.remove_record(&id);
                }
                RecordKind::Activity => {
                    let id =
                        ActivityId::new(&record.key.id).map_err(|_| StoreFault::CorruptRecord)?;
                    self.activities.remove_record(&id);
                }
                RecordKind::Approval => {
                    let header = run::decode_approval_header(record, contents)?;
                    if self
                        .approvals
                        .get(&header.facts.approval_id)
                        .is_some_and(|current| current.facts() != &header.facts)
                    {
                        self.remove_approval(&header.facts.approval_id);
                        replaced_approvals.insert(record.key.scope.as_str());
                    }
                }
                RecordKind::Task | RecordKind::Runner | RecordKind::Mailbox => {
                    self.remove_persisted_record(&record.key)?;
                }
                _ => {}
            }
        }
        let deleted_approvals = deletes
            .iter()
            .filter(|key| key.kind == RecordKind::Approval)
            .map(|key| key.scope.as_str())
            .collect::<BTreeSet<_>>();
        let deleted_event_runs = deletes
            .iter()
            .filter(|key| matches!(key.kind, RecordKind::Command | RecordKind::Event))
            .map(|key| key.scope.as_str())
            .collect::<BTreeSet<_>>();
        for run_id in deleted_event_runs {
            self.events.retain_without_run(run_id);
        }
        for key in &deletes {
            if matches!(key.kind, RecordKind::Command | RecordKind::Event) {
                continue;
            }
            if key.kind == RecordKind::ApprovalResolution {
                if !deleted_approvals.contains(key.scope.as_str())
                    && !replaced_approvals.contains(key.scope.as_str())
                {
                    return Err(StoreFault::CorruptRecord);
                }
                continue;
            }
            self.remove_persisted_record(key)?;
        }
        for record in puts.iter().filter(|record| team_record(record.key.kind)) {
            match team::decode(record, contents)? {
                TeamRecord::Team(value) => {
                    if self.teams.get(value.team_id().as_str()).is_some_and(|old| {
                        old.workspace_directory_name().is_some_and(|name| value.workspace_directory_name() != Some(name))
                            || old.member_introductions().iter().any(|(role, body)| value.member_introductions().get(role) != Some(body))
                            || value.task_number_high_water_mark < old.task_number_high_water_mark
                    }) {
                        return Err(StoreFault::CorruptRecord);
                    }
                    self.teams
                        .insert(value.team_id().as_str().to_owned(), value);
                }
                TeamRecord::Materialization(value) => {
                    let key = value
                        .team()
                        .ok_or(StoreFault::CorruptRecord)?
                        .as_str()
                        .to_owned();
                    self.materializations.insert(key, value);
                }
                TeamRecord::WorkflowTemplate(value) => {
                    self.templates
                        .insert(value.team().as_str().to_owned(), value);
                }
                TeamRecord::WorkflowAdmission(value) => {
                    self.pending_workflow_plan_admissions
                        .insert(value.run_id().as_str().to_owned(), value);
                }
                TeamRecord::PurgedRun(value) => {
                    self.purged_runs
                        .insert(value.run_id().as_str().to_owned(), value);
                }
            }
        }
        for record in puts.iter().filter(|record| record.key.kind == RecordKind::Materialization) {
            let team_id = TeamId::try_new(record.key.id.clone()).map_err(|_| StoreFault::CorruptRecord)?;
            let groups = self.materializations.get(team_id.as_str()).ok_or(StoreFault::CorruptRecord)?;
            validate_materialization(&self.teams, &team_id, groups).map_err(|_| StoreFault::CorruptRecord)?;
        }
        let header_runs = graphs.iter().filter(|(_, changes)| changes.iter().any(|change| {
            match change {
                RecordChange::Put(record) => record.key.kind == RecordKind::RunHeader,
                RecordChange::Delete(key) => key.kind == RecordKind::RunHeader,
            }
        })).map(|(run_id, _)| run_id.clone()).collect::<Vec<_>>();
        for run_id in &header_runs {
            self.remove_run_delivery_indexes(run_id).map_err(|_| StoreFault::CorruptRecord)?;
        }
        for (run_id, changes) in graphs {
            if changes.iter().any(|change| {
                matches!(change,
                RecordChange::Delete(key) if key.kind == RecordKind::RunHeader)
            }) {
                if changes
                    .iter()
                    .any(|change| matches!(change, RecordChange::Put(_)))
                {
                    return Err(StoreFault::CorruptRecord);
                }
                self.events.retain_without_run(&run_id);
                self.runs.remove(&run_id);
            } else if let Some(current) = self.runs.get_mut(&run_id) {
                run::apply_changes(current, &changes, contents)?;
            } else {
                let records = changes
                    .into_iter()
                    .filter_map(|change| match change {
                        RecordChange::Put(record) => Some(record),
                        RecordChange::Delete(_) => None,
                    })
                    .collect::<Vec<_>>();
                if records.is_empty() {
                    continue;
                }
                let mut restored = run::restore_runs(&records, contents)?;
                if restored.len() != 1 || restored[0].run_id().as_str() != run_id {
                    return Err(StoreFault::CorruptRecord);
                }
                let run = restored.remove(0);
                if new_run_watermarks.get(&run_id).is_some_and(|old| {
                    run.task_number().is_none_or(|number| number.get() <= *old)
                }) { return Err(StoreFault::CorruptRecord); }
                self.runs.insert(run_id, run);
            }
        }

        for run_id in &header_runs {
            self.insert_run_delivery_indexes(run_id).map_err(|_| StoreFault::CorruptRecord)?;
        }
        let mut resolutions = Vec::new();
        let mut commands = Vec::new();
        let mut events = Vec::new();
        let mut tasks = Vec::new();
        let mut runners = Vec::new();
        let mut mailbox = Vec::new();
        for record in puts
            .into_iter()
            .filter(|record| !team_record(record.key.kind))
        {
            if !matches!(
                record.key.kind,
                RecordKind::Task
                    | RecordKind::Runner
                    | RecordKind::Mailbox
            ) {
                self.validate_record_owner(&record)?;
            }
            match record.key.kind {
                RecordKind::Trigger => self.triggers.import_record(run::decode_trigger(&record)?),
                RecordKind::ControlResolution => self
                    .control_resolutions
                    .import_record(run::decode_control(&record)?),
                RecordKind::Approval => {
                    let header = run::decode_approval_header(&record, contents)?;
                    if !self.approvals.contains_key(&header.facts.approval_id) {
                        self.insert_approval(Approval::request(header.facts.clone()));
                    }
                    let approval = self.approvals.get_mut(&header.facts.approval_id)
                        .expect("imported approval exists");
                    approval
                        .import_header(header.facts, header.status)
                        .map_err(|_| StoreFault::CorruptRecord)?;
                }
                RecordKind::ApprovalResolution => {
                    resolutions.push(run::decode_approval_resolution(&record)?)
                }
                RecordKind::Command => commands.push(run::decode_command(&record, contents)?),
                RecordKind::Event => events.push(run::decode_event(&record)?),
                RecordKind::Activity
                | RecordKind::Delivery
                | RecordKind::Evidence
                | RecordKind::Artifact
                | RecordKind::Task
                | RecordKind::Runner
                | RecordKind::Mailbox => match execution::decode(&record, contents)? {
                    ExecutionRecord::Activity(value) => self
                        .activities
                        .restore_record(value)
                        .map_err(|_| StoreFault::CorruptRecord)?,
                    ExecutionRecord::Delivery(value) => {
                        self.refresh_delivery_indexes(&value.facts().delivery_id, Some(&value))
                            .map_err(|_| StoreFault::CorruptRecord)?;
                        self.deliveries
                            .restore_record(value)
                            .map_err(|_| StoreFault::CorruptRecord)?;
                    }
                    ExecutionRecord::Evidence(value) => self.evidence.restore_record(value),
                    ExecutionRecord::Artifact(value) => self.artifacts.restore_record(value),
                    ExecutionRecord::Decision(_) | ExecutionRecord::DecisionEvent(_) => {
                        return Err(StoreFault::CorruptRecord);
                    }
                    ExecutionRecord::Task { ordinal, record } => tasks.push((ordinal, record)),
                    ExecutionRecord::Runner { ordinal, record } => runners.push((ordinal, record)),
                    ExecutionRecord::Mailbox { ordinal, record } => mailbox.push((ordinal, record)),
                },
                _ => return Err(StoreFault::CorruptRecord),
            }
        }
        resolutions.sort_by(|left, right| {
            left.approval_id
                .cmp(&right.approval_id)
                .then(left.ordinal.cmp(&right.ordinal))
        });
        for entry in resolutions {
            let approval = self
                .approvals
                .get_mut(&entry.approval_id)
                .ok_or(StoreFault::CorruptRecord)?;
            if approval.facts().run_id != entry.run_id.as_str() {
                return Err(StoreFault::CorruptRecord);
            }
            approval
                .import_resolution(entry.ordinal, entry.resolution)
                .map_err(|_| StoreFault::CorruptRecord)?;
        }
        commands.sort_by(|left, right| {
            left.run_id()
                .cmp(right.run_id())
                .then(left.sequence().cmp(&right.sequence()))
        });
        for command in commands {
            self.events
                .import_command(command)
                .map_err(|_| StoreFault::CorruptRecord)?;
        }
        events.sort_by(|left, right| {
            left.run_id()
                .cmp(right.run_id())
                .then(left.sequence().cmp(&right.sequence()))
        });
        for event in events {
            self.events
                .import_event(event)
                .map_err(|_| StoreFault::CorruptRecord)?;
        }
        tasks.sort_by_key(|(ordinal, _)| *ordinal);
        for (ordinal, record) in tasks {
            self.task_board
                .restore_task(ordinal, record)
                .map_err(|_| StoreFault::CorruptRecord)?;
        }
        runners.sort_by_key(|(ordinal, _)| *ordinal);
        for (ordinal, record) in runners {
            self.task_board
                .restore_runner(ordinal, record)
                .map_err(|_| StoreFault::CorruptRecord)?;
        }
        mailbox.sort_by_key(|(ordinal, _)| *ordinal);
        for (ordinal, record) in mailbox {
            self.task_board
                .restore_mailbox(ordinal, record)
                .map_err(|_| StoreFault::CorruptRecord)?;
        }
        if workspace_changed {
            validate_task_numbers(&self.teams, &self.runs).map_err(|_| StoreFault::CorruptRecord)?;
            let mut workspace_names = BTreeSet::new();
            for team in self.teams.values() {
                if team.workspace_directory_name().is_some_and(|name| !workspace_names.insert(name.to_lowercase())) {
                    return Err(StoreFault::CorruptRecord);
                }
            }
            for run in self.runs.values() { self.validate_workspace(run).map_err(|_| StoreFault::CorruptRecord)?; }
        }
        Ok(())
    }

    fn validate_record_owner(&self, record: &StoredRecord) -> Result<(), StoreFault> {
        let run = record
            .run_id
            .as_deref()
            .and_then(|id| self.runs.get(id))
            .ok_or(StoreFault::CorruptRecord)?;
        if record.team_id.as_deref() != Some(run.team().as_str()) {
            return Err(StoreFault::CorruptRecord);
        }
        Ok(())
    }

    fn remove_persisted_record(&mut self, key: &RecordKey) -> Result<(), StoreFault> {
        match key.kind {
            RecordKind::Team => {
                self.teams.remove(&key.id);
            }
            RecordKind::Materialization => {
                self.materializations.remove(&key.id);
            }
            RecordKind::WorkflowTemplate => {
                self.templates.remove(&key.id);
            }
            RecordKind::WorkflowAdmission => {
                self.pending_workflow_plan_admissions.remove(&key.id);
            }
            RecordKind::PurgedRun => {
                self.purged_runs.remove(&key.id);
            }
            RecordKind::Approval => {
                self.remove_approval(&key.scope);
            }
            RecordKind::Trigger => self.triggers.remove_record(&key.scope, &key.id),
            RecordKind::ControlResolution => self.control_resolutions.remove_record(&key.id),
            RecordKind::Activity => self
                .activities
                .remove_record(&ActivityId::new(&key.id).map_err(|_| StoreFault::CorruptRecord)?),
            RecordKind::Delivery => {
                let id = crate::DeliveryId::new(&key.id).map_err(|_| StoreFault::CorruptRecord)?;
                self.refresh_delivery_indexes(&id, None)
                    .map_err(|_| StoreFault::CorruptRecord)?;
                self.deliveries.remove_record(&id);
            }
            RecordKind::Evidence => self.evidence.remove_record(
                &crate::EvidenceId::new(&key.id).map_err(|_| StoreFault::CorruptRecord)?,
            ),
            RecordKind::Artifact => self.artifacts.remove_record(
                &crate::run::artifact::ArtifactId::new(&key.id)
                    .map_err(|_| StoreFault::CorruptRecord)?,
            ),
            RecordKind::Task | RecordKind::Runner | RecordKind::Mailbox => {
                let (team, run) = execution::split_scope(&key.scope)?;
                match key.kind {
                    RecordKind::Task => self.task_board.remove_task(team, run, &key.id),
                    RecordKind::Runner => self.task_board.remove_runner(team, run, &key.id),
                    RecordKind::Mailbox => self.task_board.remove_mailbox(team, run, &key.id),
                    _ => unreachable!(),
                }
            }
            _ => return Err(StoreFault::CorruptRecord),
        }
        Ok(())
    }
}

fn graph_record(kind: RecordKind) -> bool {
    matches!(
        kind,
        RecordKind::RunHeader
            | RecordKind::GraphDefinition
            | RecordKind::GraphMetadata
            | RecordKind::NodePosition
            | RecordKind::Attempt
            | RecordKind::ReadyQueue
    )
}

fn team_record(kind: RecordKind) -> bool {
    matches!(
        kind,
        RecordKind::Team
            | RecordKind::Materialization
            | RecordKind::WorkflowTemplate
            | RecordKind::WorkflowAdmission
            | RecordKind::PurgedRun
    )
}

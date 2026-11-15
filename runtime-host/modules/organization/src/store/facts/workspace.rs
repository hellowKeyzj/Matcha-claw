use super::*;
use std::{fs, path::{Path, PathBuf}};
use sha2::{Digest, Sha256};
use crate::{RunWorkspace, StoreFault};

#[path = "team_document.rs"]
mod team_document;

fn task_workspace_path(run: &GraphRunFacts) -> Result<PathBuf, OrganizationFactsError> {
    let number = run.task_number().ok_or(OrganizationFactsError::InvalidGraphRun)?;
    Ok(Path::new("workspaces")
        .join(format!("team-{:x}", Sha256::digest(run.team().as_str().as_bytes())))
        .join(format!("task-{:02}", number.get())))
}

fn workspace_path(run: &GraphRunFacts, team: &TeamFacts) -> Result<PathBuf, OrganizationFactsError> {
    if run.team() != team.team_id() { return Err(OrganizationFactsError::InvalidGraphRun); }
    let path = run.workspace().ok_or(OrganizationFactsError::InvalidGraphRun)?.root();
    let task = task_workspace_path(run)?;
    if path.ends_with(&task) { return Ok(task); }
    if let Some(name) = team.workspace_directory_name() {
        let previous = Path::new("workspaces").join(name)
            .join(format!("{:x}", Sha256::digest(run.run_id().as_str().as_bytes())));
        if path.ends_with(&previous) { return Ok(previous); }
    }
    Err(OrganizationFactsError::InvalidGraphRun)
}

impl OrganizationFacts {
    // Called under the same SQLite writer transaction as the new RunHeader.
    pub(in crate::store) fn initialize_run_workspaces(&mut self, root: &Path) -> Result<(), StoreFault> {
        let inserted = self.journal.runs.iter().filter_map(|(id, undo)| {
            matches!(undo, transaction::RunUndo::Inserted).then_some(id.clone())
        }).collect::<Vec<_>>();
        if inserted.is_empty() { return Ok(()); }
        crate::store::content::check_directory(root, false).map_err(|error| StoreFault::Read(error.kind()))?;
        let root = platform::state_dir::CanonicalStateDir::open_existing(root)
            .map_err(|_| StoreFault::Read(std::io::ErrorKind::InvalidData))?.as_path().to_owned();
        for id in inserted {
            let run = self.runs.get(&id).ok_or(StoreFault::InvalidFacts)?;
            if run.workspace().is_some() { continue; }
            let team_id = run.team().clone();
            let directory = root.join(task_workspace_path(run).map_err(|_| StoreFault::InvalidFacts)?);
            match fs::symlink_metadata(&directory) {
                Ok(_) => return Err(StoreFault::Commit(std::io::ErrorKind::AlreadyExists)),
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
                Err(error) => return Err(StoreFault::Read(error.kind())),
            }
            let workspace = RunWorkspace::try_new(directory, false).map_err(|_| StoreFault::InvalidFacts)?;
            let run = self.runs.get(&id).expect("inserted run");
            let receipt = run.initial_runtime_receipt(self.materialization(&team_id).ok_or(StoreFault::InvalidFacts)?)
                .map_err(|_| StoreFault::InvalidFacts)?;
            let run = self.runs.get_mut(&id).expect("inserted run");
            run.workspace = Some(workspace);
            for (ordinal, binding) in receipt.bindings().iter().enumerate() {
                run.role_session_intents.insert(format!("initial:{ordinal:020}"), RoleSessionIntent {
                    binding: binding.clone(), phase: RoleSessionPhase::Reserved,
                });
            }
        }
        Ok(())
    }

    pub(in crate::store) fn validate_terminal_files(
        &self, target: &crate::store::NativeTerminalReceiptTarget, output: &crate::TeamNodeOutput,
        validation: Option<&(crate::run::workspace::RunFileValidationPlan, Result<(), crate::RunFileValidationError>)>,
    ) -> Result<(), crate::application::team_message::TeamMessageFailure> {
        use crate::application::team_message::TeamMessageFailure::{FileUnavailable, InvalidFiles};
        if output.files().is_empty() { return Ok(()); }
        let run = self.run(target.graph_run_id()).ok_or(FileUnavailable)?;
        let Some(workspace) = run.workspace() else { return Err(InvalidFiles); };
        let delivery = self.deliveries().delivery(target.delivery_id()).ok_or(FileUnavailable)?;
        let binding = run.runtime().and_then(|runtime| runtime.bindings().iter().find(|binding| {
            binding.endpoint_session_id() == target.correlation().endpoint_session_id()
                && binding.team() == run.team() && binding.team_run() == run.run_id()
                && binding.role().as_str() == delivery.facts().role_id
                && binding.session_ref().as_str() == delivery.facts().session_ref
        })).ok_or(FileUnavailable)?;
        let (plan, result) = validation.ok_or(FileUnavailable)?;
        if !run.workspace_ready() || plan.binding != *binding || plan.workspace != *workspace || plan.paths != output.files() {
            return Err(FileUnavailable);
        }
        result.map_err(|error| match error {
            crate::RunFileValidationError::InvalidPath | crate::RunFileValidationError::MissingFile => InvalidFiles,
            crate::RunFileValidationError::Unavailable => FileUnavailable,
        })
    }

    pub(super) fn validate_workspace(&self, run: &GraphRunFacts) -> Result<(), OrganizationFactsError> {
        let team = self.team(run.team()).ok_or(OrganizationFactsError::UnknownRunTeam)?;
        Self::validate_run_workspace(run, team)
    }

    pub(super) fn validate_run_workspace(run: &GraphRunFacts, team: &TeamFacts) -> Result<(), OrganizationFactsError> {
        let Some(workspace) = run.workspace() else { return Ok(()); };
        workspace_path(run, team)?;
        if run.runtime().is_some() && !workspace.is_prepared() {
            return Err(OrganizationFactsError::InvalidGraphRun);
        }
        Ok(())
    }
}

impl crate::OrganizationStore {
    /// Rebase copied owner records in an offline transaction, not a live execution transition.
    pub fn relocate_storage(
        source_host: &Path,
        target_host: &Path,
        native_directories: &[(&Path, &Path)],
    ) -> Result<(usize, usize), StoreFault> {
        let target_root = target_host.join("organization");
        if !target_root.join("state.sqlite").try_exists().map_err(|error| StoreFault::Read(error.kind()))? {
            return Ok((0, 0));
        }
        let source_root = source_host.join("organization");
        let target_root = platform::state_dir::CanonicalStateDir::open_existing(target_root)
            .map_err(|_| StoreFault::InvalidFacts)?;
        target_root.open_regular_file_readonly("state.sqlite").map_err(|_| StoreFault::InvalidFacts)?
            .ok_or(StoreFault::InvalidFacts)?;
        let mut database = crate::store::sqlite::Database::open(&target_root.as_path().join("state.sqlite"))?;
        if !database.initialized()? { return Err(StoreFault::MigrationRequired); }
        let mut transaction = database.begin()?;
        let mut records = transaction.read_all()?;
        let contents = crate::store::content::ContentStore::new(target_root.as_path().to_owned());
        let mut facts = crate::store::records::decode_all(&records, &contents)?;
        let (mut workspaces, mut native_workspaces) = (0, 0);
        for record in &mut records {
            let changed = match record.key.kind {
                crate::store::schema::RecordKind::RunHeader => {
                    let id = record.run_id.as_deref().ok_or(StoreFault::InvalidFacts)?;
                    let run = facts.runs.get(id).ok_or(StoreFault::InvalidFacts)?;
                    let Some(workspace) = run.workspace() else { continue; };
                    let team = facts.team(run.team()).ok_or(StoreFault::InvalidFacts)?;
                    let relative = workspace_path(run, team).map_err(|_| StoreFault::InvalidFacts)?;
                    let target = target_root.as_path().join(&relative);
                    if workspace.root() == target { continue; }
                    if workspace.root() != source_root.join(relative) {
                        return Err(StoreFault::InvalidFacts);
                    }
                    if workspace.is_prepared() {
                        platform::state_dir::CanonicalStateDir::open_existing(&target)
                            .map_err(|_| StoreFault::InvalidFacts)?;
                    }
                    let workspace = RunWorkspace::try_new(target, workspace.is_prepared())
                        .map_err(|_| StoreFault::InvalidFacts)?;
                    let run = facts.runs.get_mut(id).ok_or(StoreFault::InvalidFacts)?;
                    run.workspace = Some(workspace);
                    *record = crate::store::records::run::encode_header(run)?;
                    workspaces += 1;
                    true
                }
                crate::store::schema::RecordKind::Materialization => {
                    let count = crate::store::records::team::relocate_native_workspaces(record, native_directories)?;
                    native_workspaces += count;
                    count != 0
                }
                _ => false,
            };
            if changed { transaction.put(record)?; }
        }
        // Existing codecs validate all relationships again; immutable bodies and unrelated rows stay byte-for-byte intact.
        crate::store::records::decode_all(&records, &contents)?;
        transaction.commit()?;
        Ok((workspaces, native_workspaces))
    }

    pub(crate) fn prepare_run_workspace(&mut self, run_id: &GraphRunId) -> Result<Option<RunWorkspace>, StoreFault> {
        self.refresh()?;
        let run = self.facts().run(run_id).ok_or(StoreFault::InvalidFacts)?;
        let Some(mut workspace) = run.workspace().cloned() else { return Ok(None); };
        let root = self.path().parent().ok_or(StoreFault::InvalidFacts)?;
        crate::store::content::check_directory(root, false).map_err(|error| StoreFault::Read(error.kind()))?;
        let root = platform::state_dir::CanonicalStateDir::open_existing(root)
            .map_err(|_| StoreFault::Read(std::io::ErrorKind::InvalidData))?.as_path().to_owned();
        let team = self.facts().team(run.team()).ok_or(StoreFault::InvalidFacts)?;
        let expected = root.join(workspace_path(run, team).map_err(|_| StoreFault::InvalidFacts)?);
        if expected != workspace.root() { return Err(StoreFault::InvalidFacts); }
        let team_directory = expected.parent().ok_or(StoreFault::InvalidFacts)?;
        let used = self.facts().runs().any(|other| other.team() == run.team()
            && other.workspace().is_some_and(|workspace| workspace.is_prepared() && workspace.root().parent() == Some(team_directory)));
        for directory in [root.join("workspaces"), team_directory.to_owned()] {
            crate::store::content::check_directory(&directory, !used && !workspace.is_prepared())
                .map_err(|error| StoreFault::Commit(error.kind()))?;
        }
        if !workspace.is_prepared() && expected.file_name().and_then(|name| name.to_str()).is_some_and(|name| name.starts_with("task-")) {
            let directory = match fs::symlink_metadata(&expected) {
                Ok(_) => platform::state_dir::CanonicalStateDir::open_existing(&expected),
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => platform::state_dir::CanonicalStateDir::provision(&expected),
                Err(error) => return Err(StoreFault::Commit(error.kind())),
            }.map_err(|_| StoreFault::Commit(std::io::ErrorKind::InvalidData))?;
            // Native sessions start only after prepared commits; retries may reuse a private empty leaf.
            if directory.as_path() != expected || fs::read_dir(&expected).map_err(|error| StoreFault::Commit(error.kind()))?
                .next().transpose().map_err(|error| StoreFault::Commit(error.kind()))?.is_some() {
                return Err(StoreFault::Commit(std::io::ErrorKind::AlreadyExists));
            }
            #[cfg(not(windows))]
            fs::File::open(team_directory).and_then(|directory| directory.sync_all())
                .map_err(|error| StoreFault::Commit(error.kind()))?;
            crate::store::content::check_directory(&expected, false).map_err(|error| StoreFault::Commit(error.kind()))?;
        } else {
            crate::store::content::check_directory(&expected, !workspace.is_prepared()).map_err(|error| StoreFault::Commit(error.kind()))?;
        }
        if !workspace.is_prepared() {
            let original = workspace.clone();
            self.transact(|facts| {
                let run = facts.run(run_id).ok_or(StoreFault::InvalidFacts)?;
                if run.workspace() != Some(&original) || !matches!(run.lifecycle().state(), GraphRunLifecycleState::Active)
                    || facts.team(run.team()).is_none_or(|team| team.tombstoned()) { return Err(StoreFault::InvalidFacts); }
                facts.touch_run(run_id.as_str());
                facts.runs.get_mut(run_id.as_str()).expect("validated run").workspace.as_mut().expect("validated workspace").mark_prepared();
                Ok(())
            })?;
            workspace.mark_prepared();
        }
        self.write_run_team_document(run_id)?;
        Ok(Some(workspace))
    }
}

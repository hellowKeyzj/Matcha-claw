use std::{
    collections::{BTreeMap, BTreeSet},
    path::{Path, PathBuf},
    time::Duration,
};

use rusqlite::{Connection, OpenFlags, params};
use serde_json::{Value, json};

use super::{history, record, run};
use crate::{
    config::{Config, Paths},
    rpc,
    storage::{
        failure,
        paths::{Relocation, absolute, relative, same},
    },
};

pub(crate) struct Records {
    connection: Connection,
    sessions: Vec<(String, String, String)>,
}

impl Records {
    pub(crate) fn prepare(
        paths: &Paths,
        config: &Config,
        relocation: &Relocation,
    ) -> rpc::Result<Option<Self>> {
        if !paths.database().exists() {
            return Ok(None);
        }
        let connection =
            Connection::open_with_flags(paths.database(), OpenFlags::SQLITE_OPEN_READ_WRITE)
                .map_err(|_| failure("database_open"))?;
        connection
            .busy_timeout(Duration::ZERO)
            .map_err(|_| failure("database_busy_timeout"))?;
        connection
            .pragma_update(None, "foreign_keys", true)
            .map_err(|_| failure("database_foreign_keys"))?;
        connection
            .pragma_update(None, "synchronous", "FULL")
            .map_err(|_| failure("database_synchronous"))?;
        integrity(&connection)?;
        schema(&connection)?;
        let mut sessions = Vec::new();
        let mut owners = BTreeMap::new();
        {
            let mut statement = connection
                .prepare("SELECT session_id,agent_id,created_at_ms,record FROM managed_sessions")
                .map_err(|_| failure("session_schema"))?;
            let mut rows = statement.query([]).map_err(|_| failure("session_read"))?;
            while let Some(row) = rows.next().map_err(|_| failure("session_read"))? {
                let id: String = row.get(0).map_err(|_| failure("session_schema"))?;
                let agent: String = row.get(1).map_err(|_| failure("session_schema"))?;
                let created: u64 = row.get(2).map_err(|_| failure("session_schema"))?;
                let encoded: String = row.get(3).map_err(|_| failure("session_schema"))?;
                let record: record::Record =
                    serde_json::from_str(&encoded).map_err(|_| failure("session_record_schema"))?;
                super::validate_uuid(&id)?;
                crate::config::validate_id(&agent)?;
                if id != record.session_id
                    || agent != record.agent_id
                    || created != record.created_at_ms
                    || (!config.agents.contains_key(&agent)
                        && !config.agent_deletions.contains_key(&agent))
                {
                    return Err(failure("session_record_integrity"));
                }
                let source_paths = Paths::new(relocation.source().to_owned());
                if !same(&record.runtime, &source_paths.runtime(&agent)?) {
                    return Err(failure("session_runtime_custody"));
                }
                absolute(&record.workspace)?;
                let workspace = relocation.path(&record.workspace)?;
                let runtime = paths.runtime(&agent)?;
                // Native Sessions::open compares the runtime to canonical ConfigStore Paths.
                let runtime = if runtime.exists() {
                    std::fs::canonicalize(runtime).map_err(|_| failure("runtime_resolve"))?
                } else {
                    runtime
                };
                if let Some(transcript) = &record.transcript {
                    absolute(transcript)?;
                    if relative(transcript, &record.runtime.join("projects")).is_none()
                        || transcript.extension().is_none_or(|ext| ext != "jsonl")
                    {
                        return Err(failure("session_transcript_custody"));
                    }
                }
                let mut value: Value =
                    serde_json::from_str(&encoded).map_err(|_| failure("session_record_schema"))?;
                let fields = value
                    .as_object_mut()
                    .ok_or_else(|| failure("session_record_schema"))?;
                fields.insert("workspace".into(), json!(workspace));
                fields.insert("runtime".into(), json!(runtime));
                fields.insert(
                    "transcript".into(),
                    json!(
                        record
                            .transcript
                            .as_ref()
                            .map(|path| relocation.path(path))
                            .transpose()?
                    ),
                );
                owners.insert(id.clone(), agent);
                sessions.push((
                    id,
                    encoded,
                    serde_json::to_string(&value).map_err(|_| failure("session_record_encode"))?,
                ));
            }
        }
        {
            let mut statement = connection
                .prepare("SELECT run_id,session_id,created_at_ms,status,record FROM managed_runs")
                .map_err(|_| failure("run_schema"))?;
            let mut rows = statement.query([]).map_err(|_| failure("run_read"))?;
            while let Some(row) = rows.next().map_err(|_| failure("run_read"))? {
                let id: String = row.get(0).map_err(|_| failure("run_schema"))?;
                let session: String = row.get(1).map_err(|_| failure("run_schema"))?;
                let created: u64 = row.get(2).map_err(|_| failure("run_schema"))?;
                let status: String = row.get(3).map_err(|_| failure("run_schema"))?;
                let encoded: String = row.get(4).map_err(|_| failure("run_schema"))?;
                let record: run::Record =
                    serde_json::from_str(&encoded).map_err(|_| failure("run_record_schema"))?;
                super::validate_uuid(&id)?;
                super::validate_uuid(&record.run.message_id)?;
                if record.run.run_id != id
                    || record.run.session_id != session
                    || record.run.created_at_ms != created
                    || serde_json::to_string(&record.run.status)
                        .map_err(|_| failure("run_record_schema"))?
                        != status
                    || !owners.contains_key(&session)
                {
                    return Err(failure("run_record_integrity"));
                }
                // Run has no owned workspace/runtime path. content/result and signed
                // worldInvestigation facts are historical/native payload, not live bindings.
                // Never rewrite them or recompute their request/content digests.
                if let Some(budget) = &record.run.budget {
                    budget.validate()?;
                }
            }
        }
        Ok(Some(Self {
            connection,
            sessions,
        }))
    }

    pub(crate) fn rebase_transcripts(&mut self, moves: &[(PathBuf, PathBuf)]) -> rpc::Result<()> {
        for (_, _, encoded) in &mut self.sessions {
            let mut value: Value =
                serde_json::from_str(encoded).map_err(|_| failure("session_record_schema"))?;
            if let Some(path) = value["transcript"].as_str() {
                for (source, target) in moves {
                    if let Some(suffix) = relative(Path::new(path), source) {
                        value["transcript"] = json!(target.join(suffix));
                        break;
                    }
                }
            }
            *encoded =
                serde_json::to_string(&value).map_err(|_| failure("session_record_encode"))?;
        }
        Ok(())
    }

    pub(crate) fn workspaces(&self) -> rpc::Result<BTreeSet<PathBuf>> {
        self.sessions
            .iter()
            .map(|(_, _, encoded)| {
                let record: record::Record =
                    serde_json::from_str(encoded).map_err(|_| failure("session_record_schema"))?;
                Ok(record.workspace)
            })
            .collect()
    }

    pub(crate) fn commit(mut self) -> rpc::Result<()> {
        let transaction = self
            .connection
            .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
            .map_err(|_| failure("database_begin"))?;
        for (id, original, next) in &self.sessions {
            if transaction
                .execute(
                    "UPDATE managed_sessions SET record=?1 WHERE session_id=?2 AND record=?3",
                    params![next, id, original],
                )
                .map_err(|_| failure("session_rebase"))?
                != 1
            {
                return Err(failure("database_changed"));
            }
        }
        integrity(&transaction)?;
        record::commit(transaction, "storage_relocation_commit")?;
        let (busy, _, _): (i64, i64, i64) = self
            .connection
            .query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |row| {
                Ok((row.get(0)?, row.get(1)?, row.get(2)?))
            })
            .map_err(|_| failure("database_checkpoint"))?;
        if busy != 0 {
            return Err(failure("database_checkpoint_busy"));
        }
        integrity(&self.connection)
    }

    pub(crate) fn validate_history(&self) -> rpc::Result<()> {
        for (_, _, encoded) in &self.sessions {
            let record: record::Record =
                serde_json::from_str(encoded).map_err(|_| failure("session_record_schema"))?;
            if record.runtime.exists() && record.workspace.exists() {
                let present = history::validate_relocated(
                    &record.runtime,
                    &record.workspace,
                    &record.session_id,
                )?;
                if !present && (record.native_started || record.transcript.is_some()) {
                    return Err(failure("relocated_history_missing"));
                }
            } else if record.native_started || record.transcript.is_some() {
                return Err(failure("relocated_history_missing"));
            }
        }
        Ok(())
    }
}

fn integrity(connection: &Connection) -> rpc::Result<()> {
    let mut check = connection
        .prepare("PRAGMA integrity_check")
        .map_err(|_| failure("database_integrity"))?;
    let result = check
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|_| failure("database_integrity"))?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| failure("database_integrity"))?;
    if result != ["ok"] {
        return Err(failure("database_integrity"));
    }
    if connection
        .prepare("PRAGMA foreign_key_check")
        .map_err(|_| failure("database_integrity"))?
        .query([])
        .map_err(|_| failure("database_integrity"))?
        .next()
        .map_err(|_| failure("database_integrity"))?
        .is_some()
    {
        return Err(failure("database_foreign_key_integrity"));
    }
    Ok(())
}

fn schema(connection: &Connection) -> rpc::Result<()> {
    // Validate only the owners this migration writes/depends on. Never run
    // CREATE/ALTER as a way to make an unknown or old schema look supported.
    for (table, columns) in [
        (
            "managed_sessions",
            "session_id agent_id created_at_ms record",
        ),
        (
            "managed_runs",
            "run_id session_id created_at_ms status record",
        ),
        (
            "managed_input_messages",
            "message_id agent_id source_session_id",
        ),
        (
            "managed_session_deletions",
            "session_id agent_id had_session cleanup_complete requested_at_ms",
        ),
    ] {
        let mut statement = connection
            .prepare(&format!("PRAGMA table_xinfo({table})"))
            .map_err(|_| failure("database_schema"))?;
        let actual = statement
            .query_map([], |row| row.get::<_, String>(1))
            .map_err(|_| failure("database_schema"))?
            .collect::<rusqlite::Result<BTreeSet<_>>>()
            .map_err(|_| failure("database_schema"))?;
        if actual != columns.split_whitespace().map(str::to_owned).collect() {
            return Err(failure("database_schema_unsupported"));
        }
        let triggers: bool = connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND tbl_name=?1)",
                [table],
                |row| row.get(0),
            )
            .map_err(|_| failure("database_schema"))?;
        if triggers {
            return Err(failure("database_trigger_unsupported"));
        }
    }
    Ok(())
}

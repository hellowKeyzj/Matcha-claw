use std::{
    collections::BTreeMap,
    fs::{self, OpenOptions},
    path::Path,
    sync::atomic::{AtomicU64, Ordering},
    time::Duration,
};

use rusqlite::{Connection, OpenFlags, backup::{Backup, StepResult}};
use serde_json::Value;

use super::{
    SchemaUpgradeStage, StoreFault,
    content::ContentStore,
    records,
    schema::{self, RecordKind, StoredRecord},
    sqlite::WriteTransaction,
};

static NEXT_BACKUP: AtomicU64 = AtomicU64::new(0);

// The caller holds BEGIN IMMEDIATE and has rechecked user_version before entering.
pub(super) fn upgrade_task_numbers(transaction: &mut WriteTransaction<'_>, path: &Path) -> Result<(), StoreFault> {
    let (records, contents) = (|| {
        if !transaction.initialized() { return Err(StoreFault::MigrationRequired); }
        let mut records = transaction.read_all()?;
        assign_task_numbers(&mut records)?;
        let contents = ContentStore::new(path.parent().ok_or(StoreFault::InvalidFacts)?.to_owned());
        records::decode_all(&records, &contents)?.validate().map_err(|_| StoreFault::InvalidFacts)?;
        Ok((records, contents))
    })().map_err(|cause| SchemaUpgradeStage::Preflight.failure(cause))?;
    backup_schema_two(path, transaction.epoch())
        .map_err(|cause| SchemaUpgradeStage::Backup.failure(cause))?;
    for record in records.iter().filter(|record| matches!(record.key.kind, RecordKind::Team | RecordKind::RunHeader)) {
        transaction.put(record).map_err(|cause| SchemaUpgradeStage::Write.failure(cause))?;
    }
    (|| {
        records::decode_all(&transaction.read_all()?, &contents)?
            .validate().map_err(|_| StoreFault::InvalidFacts)
    })().map_err(|cause| SchemaUpgradeStage::Verification.failure(cause))?;
    transaction.set_schema_version(schema::VERSION)
        .map_err(|cause| SchemaUpgradeStage::Write.failure(cause))
}

pub(super) fn assign_task_numbers(records: &mut [StoredRecord]) -> Result<(), StoreFault> {
    let mut high_water = BTreeMap::<String, u32>::new();
    for record in records.iter().filter(|record| record.key.kind == RecordKind::Team) {
        let team = record.team_id.as_ref().ok_or(StoreFault::InvalidFacts)?;
        if high_water.insert(team.clone(), 0).is_some() { return Err(StoreFault::InvalidFacts); }
    }
    let mut headers = records.iter().enumerate()
        .filter(|(_, record)| record.key.kind == RecordKind::RunHeader)
        .map(|(index, record)| Ok((
            record.team_id.clone().ok_or(StoreFault::InvalidFacts)?,
            record.run_id.clone().ok_or(StoreFault::InvalidFacts)?,
            index,
        )))
        .collect::<Result<Vec<_>, StoreFault>>()?;
    // Schema 2 has no immutable Run creation order. This is a one-time upgrade order.
    headers.sort_by(|left, right| (&left.0, left.1.as_bytes()).cmp(&(&right.0, right.1.as_bytes())));
    for (team, _, index) in headers {
        let number = high_water.get_mut(&team).ok_or(StoreFault::InvalidFacts)?;
        *number = number.checked_add(1).ok_or(StoreFault::InvalidFacts)?;
        insert_number(&mut records[index], "task_number", *number)?;
    }
    for record in records.iter_mut().filter(|record| record.key.kind == RecordKind::Team) {
        let number = high_water.get(record.team_id.as_ref().ok_or(StoreFault::InvalidFacts)?)
            .ok_or(StoreFault::InvalidFacts)?;
        insert_number(record, "task_number_high_water_mark", *number)?;
    }
    Ok(())
}

fn insert_number(record: &mut StoredRecord, field: &str, number: u32) -> Result<(), StoreFault> {
    let mut value: Value = serde_json::from_slice(&record.payload).map_err(|_| StoreFault::CorruptRecord)?;
    let fields = value.as_object_mut().ok_or(StoreFault::CorruptRecord)?;
    if fields.insert(field.to_owned(), Value::from(number)).is_some() { return Err(StoreFault::InvalidFacts); }
    record.payload = serde_json::to_vec(&value).map_err(|_| StoreFault::InvalidFacts)?;
    Ok(())
}

fn backup_schema_two(path: &Path, epoch: u64) -> Result<(), StoreFault> {
    let source = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(super::sqlite::read_error)?;
    source.busy_timeout(Duration::from_millis(500)).map_err(super::sqlite::read_error)?;
    let version: u8 = source.pragma_query_value(None, "user_version", |row| row.get(0))
        .map_err(super::sqlite::read_error)?;
    let source_epoch: u64 = source.query_row("SELECT epoch FROM organization_meta WHERE singleton=1", [], |row| row.get(0))
        .map_err(super::sqlite::read_error)?;
    if version != 2 || source_epoch != epoch { return Err(StoreFault::RecoveryRequired); }
    let (temporary, backup_path, file) = loop {
        let sequence = NEXT_BACKUP.fetch_add(1, Ordering::Relaxed);
        let name = path.file_name().ok_or(StoreFault::InvalidFacts)?.to_string_lossy();
        let name = format!("{name}.schema-2.{epoch}.{}.{sequence}.backup", std::process::id());
        let backup_path = path.with_file_name(&name);
        if backup_path.try_exists().map_err(|error| StoreFault::Commit(error.kind()))? { continue; }
        let temporary = path.with_file_name(format!(".{name}.tmp"));
        let mut options = OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        match options.open(&temporary) {
            Ok(file) => break (temporary, backup_path, file),
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(StoreFault::Commit(error.kind())),
        }
    };
    let result = (|| {
        let mut destination = Connection::open(&temporary).map_err(super::sqlite::write_error)?;
        destination.execute_batch("PRAGMA synchronous=FULL;").map_err(super::sqlite::write_error)?;
        {
            let backup = Backup::new(&source, &mut destination).map_err(super::sqlite::write_error)?;
            match backup.step(-1).map_err(super::sqlite::write_error)? {
                StepResult::Done => {}
                StepResult::Busy | StepResult::Locked => return Err(StoreFault::WriterBusy),
                _ => return Err(StoreFault::RecoveryRequired),
            }
        }
        let version: u8 = destination.pragma_query_value(None, "user_version", |row| row.get(0))
            .map_err(super::sqlite::read_error)?;
        let backup_epoch: u64 = destination.query_row("SELECT epoch FROM organization_meta WHERE singleton=1", [], |row| row.get(0))
            .map_err(super::sqlite::read_error)?;
        if version != 2 || backup_epoch != epoch { return Err(StoreFault::RecoveryRequired); }
        drop(destination);
        file.sync_all().map_err(|error| StoreFault::Commit(error.kind()))
    })();
    drop(file);
    if let Err(error) = result {
        let _ = fs::remove_file(temporary);
        return Err(error);
    }
    if let Err(error) = super::content::publish(&temporary, &backup_path) {
        let _ = fs::remove_file(temporary);
        return Err(StoreFault::Commit(error.kind()));
    }
    #[cfg(not(windows))]
    fs::remove_file(&temporary).map_err(|error| StoreFault::Commit(error.kind()))?;
    super::content::sync_directory(path.parent().ok_or(StoreFault::InvalidFacts)?)
        .map_err(|error| StoreFault::Commit(error.kind()))
}

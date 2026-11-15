use std::sync::Arc;

use chrono::{DateTime, SecondsFormat};
use diagnostics_module::{
    RuntimeStartupDiagnostic, RuntimeStartupDiagnostics, sanitize_diagnostic_json_value,
};
use runtime_directory::{RuntimeControlFailure, RuntimeLogEntry, RuntimeLogSnapshot};
use serde_json::Value;

use crate::lifecycle::{logs::MAX_TAIL_ENTRY_BYTES, output::StartupDiagnosticCategory};

pub(crate) struct ArchiveDiagnosticsRecord {
    id: u64,
    at_ms: Option<i64>,
    owner: String,
    operation: String,
    kind: String,
    context: Option<Value>,
}

pub(crate) struct ArchiveDiagnosticsPage {
    pub(crate) records: Vec<ArchiveDiagnosticsRecord>,
    pub(crate) next_before_id: Option<u64>,
    pub(crate) highest_id: u64,
    pub(crate) item_count: usize,
    pub(crate) write_failures: u64,
}

pub const fn runtime_startup_diagnostic(
    category: StartupDiagnosticCategory,
) -> RuntimeStartupDiagnostic {
    match category {
        StartupDiagnosticCategory::PortConflict => RuntimeStartupDiagnostic::PortConflict,
        StartupDiagnosticCategory::ConfigurationRejected => {
            RuntimeStartupDiagnostic::ConfigurationRejected
        }
        StartupDiagnosticCategory::AppServerReportedError => {
            RuntimeStartupDiagnostic::AppServerReportedError
        }
        StartupDiagnosticCategory::UnclassifiedStderr => {
            RuntimeStartupDiagnostic::UnclassifiedStderr
        }
        StartupDiagnosticCategory::InvalidUtf8 => RuntimeStartupDiagnostic::InvalidUtf8,
        StartupDiagnosticCategory::LineTooLong => RuntimeStartupDiagnostic::LineTooLong,
    }
}

pub(crate) fn project_logs(
    response: Value,
    after_id: u64,
) -> Result<RuntimeLogSnapshot, RuntimeControlFailure> {
    let items = response["items"]
        .as_array()
        .ok_or(RuntimeControlFailure::Unknown)?;
    let mut entries = Vec::with_capacity(items.len().min(100));
    let mut cursor = after_id;
    for item in items.iter().take(100) {
        let id = item["id"]
            .as_u64()
            .filter(|id| *id > cursor)
            .ok_or(RuntimeControlFailure::Unknown)?;
        let owner = validated_label(item, "owner")?;
        let operation = validated_label(item, "operation")?;
        let kind = validated_label(item, "kind")?;
        // Only native classification fields cross the product seam; context is private.
        entries.push(RuntimeLogEntry {
            source: "matcha-agent",
            line: format!("{owner}.{operation}: {kind}"),
        });
        cursor = id;
    }
    Ok(RuntimeLogSnapshot {
        entries,
        cursor,
        reset: false,
        truncated: items.len() > 100,
        lifecycle_tail_evicted: false,
    })
}

pub(crate) fn parse_archive_tail_page(
    response: Value,
    before_id: Option<u64>,
    page_limit: usize,
) -> Result<ArchiveDiagnosticsPage, RuntimeControlFailure> {
    let items = response["items"]
        .as_array()
        .ok_or(RuntimeControlFailure::Unknown)?;
    let write_failures = response["writeFailuresSinceOpen"].as_u64().unwrap_or(0);
    let mut records = Vec::with_capacity(items.len().min(page_limit));
    let mut upper_bound = before_id;
    let mut highest_id = 0_u64;
    let mut lowest_id: Option<u64> = None;
    for item in items.iter().take(page_limit) {
        let id = item["id"]
            .as_u64()
            .filter(|id| *id > 0 && upper_bound.is_none_or(|bound| *id < bound))
            .ok_or(RuntimeControlFailure::Unknown)?;
        let owner = validated_label(item, "owner")?.to_owned();
        let operation = validated_label(item, "operation")?.to_owned();
        let kind = validated_label(item, "kind")?.to_owned();
        let context = item
            .get("context")
            .filter(|value| value.as_object().is_some_and(|object| !object.is_empty()))
            .cloned();
        records.push(ArchiveDiagnosticsRecord {
            id,
            at_ms: item["atMs"].as_i64(),
            owner,
            operation,
            kind,
            context,
        });
        highest_id = highest_id.max(id);
        lowest_id = Some(id);
        upper_bound = Some(id);
    }
    let next_before_id = response["nextBeforeId"]
        .as_u64()
        .filter(|next| lowest_id.is_some_and(|lowest| *next <= lowest))
        .or(lowest_id);
    Ok(ArchiveDiagnosticsPage {
        records,
        next_before_id,
        highest_id,
        item_count: items.len(),
        write_failures,
    })
}

pub(crate) fn format_archive_record(record: ArchiveDiagnosticsRecord) -> RuntimeLogEntry {
    let timestamp = record
        .at_ms
        .and_then(DateTime::from_timestamp_millis)
        .map(|dt| dt.to_rfc3339_opts(SecondsFormat::Millis, true));
    let mut line = match timestamp {
        Some(ts) => format!(
            "{ts} #{} {}.{}: {}",
            record.id, record.owner, record.operation, record.kind
        ),
        None => format!(
            "#{} {}.{}: {}",
            record.id, record.owner, record.operation, record.kind
        ),
    };
    if let Some(context) = record.context {
        let context_budget = MAX_TAIL_ENTRY_BYTES.saturating_sub(line.len() + 1);
        if context_budget >= 2 {
            let sanitized_context = sanitize_diagnostic_json_value(context, context_budget);
            if !sanitized_context.is_empty() {
                line.push(' ');
                line.push_str(&sanitized_context);
            }
        }
    }
    line.truncate(line.floor_char_boundary(MAX_TAIL_ENTRY_BYTES));
    RuntimeLogEntry {
        source: "diagnostics",
        line,
    }
}

fn validated_label<'a>(item: &'a Value, name: &str) -> Result<&'a str, RuntimeControlFailure> {
    item[name]
        .as_str()
        .filter(|label| {
            !label.is_empty()
                && label.len() <= 96
                && label.as_bytes()[0].is_ascii_alphabetic()
                && label
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || b"._-".contains(&byte))
        })
        .ok_or(RuntimeControlFailure::Unknown)
}

pub fn runtime_diagnostic_reporter(
    diagnostics: RuntimeStartupDiagnostics,
) -> Arc<dyn Fn(StartupDiagnosticCategory) + Send + Sync> {
    Arc::new(move |category| {
        diagnostics.report(runtime_startup_diagnostic(category));
    })
}

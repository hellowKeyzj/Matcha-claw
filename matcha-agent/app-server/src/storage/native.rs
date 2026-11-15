use std::{
    collections::BTreeMap,
    fs::File,
    io::{BufRead, BufReader, Write},
    path::{Path, PathBuf},
};

use serde::Deserialize;
use serde_json::Value;

use super::{
    failure,
    files::{self, Files},
    json_tokens,
    paths::Relocation,
    projects::Projects,
    references,
};
use crate::{
    config::{Config, Paths},
    rpc,
};

pub(crate) fn prepare(
    paths: &Paths,
    config: &Config,
    relocation: &Relocation,
    projects: &Projects,
    files: &mut Files,
) -> rpc::Result<Vec<(PathBuf, PathBuf)>> {
    let mut moves = Vec::new();
    for directory in files::entries(&paths.root().join("agents"))? {
        if !directory.is_dir() {
            return Err(failure("agent_directory_schema"));
        }
        let agent = directory
            .file_name()
            .and_then(|name| name.to_str())
            .ok_or_else(|| failure("agent_id_encoding"))?;
        crate::config::validate_id(agent)?;
        let runtime = paths.runtime(agent)?;
        if !runtime.exists() {
            continue;
        }
        for path in files::entries(&runtime)? {
            let name = path
                .file_name()
                .and_then(|name| name.to_str())
                .ok_or_else(|| failure("native_file_encoding"))?;
            if path.is_file()
                && (name == ".config.json"
                    || (name.starts_with(".claude") && name.ends_with(".json")))
            {
                files.json(&path, |value| references::native_config(value, relocation))?;
            }
        }
        for name in ["settings.json", "settings.local.json"] {
            files.json(&runtime.join(name), |value| {
                references::settings(value, relocation)
            })?;
        }
        workspace(&paths.workspace(agent)?, relocation, files)?;
        files.json(&paths.state(agent)?.join("settings.json"), |value| {
            references::settings(value, relocation)
        })?;
        for file in files::entries(&paths.state(agent)?)? {
            if file
                .file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.starts_with("mcp-") && name.ends_with(".json"))
            {
                // These are immutable launch snapshots, not canonical configuration.
                // Re-projecting on the next CLI launch is the established owner path.
                // Keep historical snapshots unchanged; no next launch reuses their name
                // unless its newly rendered bytes (and SHA-256) agree.
                let value: Value = serde_json::from_slice(&files::read(&file)?)
                    .map_err(|_| failure("mcp_snapshot_schema"))?;
                if !value["mcpServers"].is_object() {
                    return Err(failure("mcp_snapshot_schema"));
                }
            }
        }
        json_lines(
            &runtime.join("history.jsonl"),
            files,
            relocation,
            true,
            |value| prompt_history_entry(value, relocation),
        )?;
        plugins(&runtime, relocation, files)?;
        descriptors(&runtime, files)?;
        teams(&runtime, relocation, files)?;
        let mut mapping = BTreeMap::new();
        let source_workspace = Paths::new(relocation.source().to_owned()).workspace(agent)?;
        let (old_key, new_key) = projects.keys(&source_workspace, relocation)?;
        mapping.insert(old_key, new_key);
        for bucket in files::entries(&runtime.join("projects"))? {
            if !bucket.is_dir() {
                return Err(failure("native_project_schema"));
            }
            let mut pending = vec![bucket.clone()];
            while let Some(directory) = pending.pop() {
                for path in files::entries(&directory)? {
                    if path.is_dir() {
                        pending.push(path);
                        continue;
                    }
                    match path.extension().and_then(|extension| extension.to_str()) {
                        Some("jsonl") => json_lines(&path, files, relocation, false, |value| {
                            if let Some(cwd) = value.get("cwd").and_then(Value::as_str) {
                                let (old, new) = projects.keys(Path::new(cwd), relocation)?;
                                if mapping.get(&old).is_some_and(|existing| existing != &new) {
                                    return Err(failure("native_project_collision"));
                                }
                                mapping.insert(old, new);
                            }
                            transcript_entry(value, relocation)
                        })?,
                        Some("json")
                            if path
                                .file_name()
                                .and_then(|name| name.to_str())
                                .is_some_and(|name| name.ends_with(".meta.json")) =>
                        {
                            let local = directory
                                .strip_prefix(&bucket)
                                .ok()
                                .and_then(|path| path.components().nth(1))
                                .is_some_and(|part| part.as_os_str() == "subagents")
                                && path.file_name().and_then(|name| name.to_str())
                                    .is_some_and(|name| name.starts_with("agent-"));
                            let remote = directory.file_name().is_some_and(|name| name == "remote-agents")
                                && directory.parent().and_then(Path::parent) == Some(bucket.as_path())
                                && path.file_name().and_then(|name| name.to_str())
                                    .is_some_and(|name| name.starts_with("remote-agent-"));
                            if local {
                                files.json(&path, |value| {
                                    required_string(value, "agentType")?;
                                    references::worktree_paths(value, relocation)
                                })?;
                            } else if remote {
                                files.json(&path, |value| {
                                    let name = format!("remote-agent-{}.meta.json", required_string(value, "taskId")?);
                                    for key in ["remoteTaskType", "sessionId", "title", "command"] {
                                        required_string(value, key)?;
                                    }
                                    if !value["spawnedAt"].is_number()
                                        || path.file_name().is_none_or(|actual| actual != name.as_str())
                                    {
                                        return Err(failure("native_remote_agent_schema"));
                                    }
                                    Ok(())
                                })?;
                            }
                        }
                        _ => {}
                    }
                }
            }
        }
        for bucket in files::entries(&runtime.join("projects"))? {
            let key = bucket
                .file_name()
                .and_then(|name| name.to_str())
                .ok_or_else(|| failure("native_project_schema"))?;
            // Keep unrelated orphan buckets verbatim. Lossy old-root bucket
            // names still need cwd evidence; guessing would strand their history.
            if !mapping.contains_key(key)
                && let Some(target) = projects.target_key(key)?
            {
                mapping.insert(key.to_owned(), target.to_owned());
            }
            let Some(new_key) = mapping.get(key) else {
                // An empty orphan has no history or cwd identity to relocate; retain it verbatim.
                if relocation.managed_project_key(key) && !files::entries(&bucket)?.is_empty() {
                    return Err(failure("native_project_cwd_missing"));
                }
                continue;
            };
            if key != new_key {
                let target = runtime.join("projects").join(new_key);
                files.move_directory(&bucket, &target)?;
                moves.push((bucket, target));
            }
        }
        // Server-derived settings may contain only current canonical projections.
        // Their native CLI settings semantics were validated above; next launch
        // writes the same projection from the relocated Config.
        if let Some(agent_config) = config.agents.get(agent) {
            crate::config::validate_settings(&agent_config.settings)?;
        }
    }
    Ok(moves)
}

pub(crate) fn workspace(
    path: &Path,
    relocation: &Relocation,
    files: &mut Files,
) -> rpc::Result<()> {
    if !files.workspace(path)? {
        return Ok(());
    }
    for name in ["settings.json", "settings.local.json"] {
        files.json(&path.join(".claude").join(name), |value| {
            references::settings(value, relocation)
        })?;
    }
    files.json(&path.join(".mcp.json"), |value| {
        let servers = value
            .get_mut("mcpServers")
            .and_then(Value::as_object_mut)
            .ok_or_else(|| failure("mcp_schema"))?;
        for server in servers.values_mut() {
            references::mcp(server, false, relocation)?;
        }
        Ok(())
    })
}

fn transcript_entry(value: &mut Value, relocation: &Relocation) -> rpc::Result<()> {
    let kind = required_string(value, "type")?.to_owned();
    // cwd is native envelope metadata even for forward-compatible entry types.
    references::field(value, "cwd", relocation)?;
    match kind.as_str() {
        "user" | "assistant" | "system" | "attachment" | "progress" => {
            crate::session::validate_storage_entry(value)?;
        }
        "file-history-snapshot" => {
            required_string(value, "messageId")?;
            let snapshot = value
                .get_mut("snapshot")
                .ok_or_else(|| failure("native_snapshot_schema"))?;
            required_string(snapshot, "messageId")?;
            required_string(snapshot, "timestamp")?;
            let backups = snapshot
                .get_mut("trackedFileBackups")
                .ok_or_else(|| failure("native_snapshot_schema"))?;
            for backup in backups
                .as_object()
                .ok_or_else(|| failure("native_snapshot_schema"))?
                .values()
            {
                if !(backup["backupFileName"].is_null() || backup["backupFileName"].is_string())
                    || !backup["version"].is_number()
                    || !backup["backupTime"].is_string()
                {
                    return Err(failure("native_snapshot_schema"));
                }
            }
            references::keys(backups, relocation, false)?;
        }
        "attribution-snapshot" => {
            required_string(value, "messageId")?;
            references::keys(
                value
                    .get_mut("fileStates")
                    .ok_or_else(|| failure("native_attribution_schema"))?,
                relocation,
                false,
            )?;
        }
        "worktree-state" => references::worktree_paths(
            value
                .get_mut("worktreeSession")
                .ok_or_else(|| failure("native_worktree_schema"))?,
            relocation,
        )?,
        // Unknown entries are retained verbatim unless their native cwd
        // envelope requires a rebase; message/content values are never traversed.
        _ => {}
    }
    Ok(())
}

fn json_lines(
    path: &Path,
    files: &mut Files,
    relocation: &Relocation,
    prompt_history: bool,
    mut update: impl FnMut(&mut Value) -> rpc::Result<()>,
) -> rpc::Result<()> {
    if !path.exists() {
        return Ok(());
    }
    let mut changed = false;
    stream_json_lines(path, &mut std::io::sink(), relocation, prompt_history, |value| {
        let original = value.clone();
        update(value)?;
        changed |= original != *value;
        Ok(())
    })?;
    if changed {
        let path_copy = path.to_owned();
        let relocation = relocation.clone();
        files.rewrite(path, move |output| {
            stream_json_lines(&path_copy, output, &relocation, prompt_history, |value| {
                if prompt_history {
                    prompt_history_entry(value, &relocation)
                } else {
                    transcript_entry(value, &relocation)
                }
            })
            .map_err(|_| std::io::ErrorKind::InvalidData.into())
        })?;
    }
    Ok(())
}

fn stream_json_lines(
    path: &Path,
    output: &mut impl Write,
    relocation: &Relocation,
    prompt_history: bool,
    mut update: impl FnMut(&mut Value) -> rpc::Result<()>,
) -> rpc::Result<()> {
    let file = File::open(path).map_err(|_| failure("native_jsonl_read"))?;
    let mut reader = BufReader::new(file);
    let mut line = Vec::new();
    loop {
        line.clear();
        if reader
            .read_until(b'\n', &mut line)
            .map_err(|_| failure("native_jsonl_read"))?
            == 0
        {
            break;
        }
        let content = line.strip_prefix(&[0xef, 0xbb, 0xbf]).unwrap_or(&line);
        if content.iter().all(u8::is_ascii_whitespace) {
            output
                .write_all(&line)
                .map_err(|_| failure("native_jsonl_write"))?;
            continue;
        }
        let mut value: Value = match serde_json::from_slice(content) {
            Ok(value) => value,
            // Both native history loaders recover by skipping malformed lines.
            // Keep their bytes (including unfinished tails), never truncate them.
            Err(_) => {
                output
                    .write_all(&line)
                    .map_err(|_| failure("native_jsonl_write"))?;
                continue;
            }
        };
        let original = value.clone();
        update(&mut value)?;
        if content.len() != line.len() {
            output
                .write_all(&[0xef, 0xbb, 0xbf])
                .map_err(|_| failure("native_jsonl_write"))?;
        }
        let changes = path_tokens(content, &original, &value, relocation, prompt_history)?;
        json_tokens::write(content, changes, output)?;
    }
    Ok(())
}

fn path_tokens(
    input: &[u8],
    original: &Value,
    next: &Value,
    relocation: &Relocation,
    prompt_history: bool,
) -> rpc::Result<Vec<json_tokens::Change>> {
    // Only owned path tokens change; every unselected byte stays native.
    let members = json_tokens::object(input, 0..input.len())?;
    if !prompt_history {
        json_tokens::field(&members, "type")?;
    }
    let mut changes = Vec::new();
    let field = if prompt_history { "project" } else { "cwd" };
    if let Some(member) = json_tokens::field(&members, field)?
        && original.get(field) != next.get(field)
    {
        let path = next[field].as_str().ok_or_else(|| failure("native_path_schema"))?;
        changes.push((member.value.clone(), path.to_owned()));
    }
    let (path, original_paths, next_paths) = match original["type"].as_str() {
        Some("file-history-snapshot") if !prompt_history => {
            let snapshot = json_tokens::field(&members, "snapshot")?
                .ok_or_else(|| failure("native_snapshot_schema"))?;
            let snapshot = json_tokens::object(input, snapshot.value.clone())?;
            let backups = json_tokens::field(&snapshot, "trackedFileBackups")?
                .ok_or_else(|| failure("native_snapshot_schema"))?;
            (backups.value.clone(), &original["snapshot"]["trackedFileBackups"], &next["snapshot"]["trackedFileBackups"])
        }
        Some("attribution-snapshot") if !prompt_history => {
            let states = json_tokens::field(&members, "fileStates")?
                .ok_or_else(|| failure("native_attribution_schema"))?;
            (states.value.clone(), &original["fileStates"], &next["fileStates"])
        }
        _ => return Ok(changes),
    };
    let original_paths = original_paths.as_object().ok_or_else(|| failure("native_path_keys"))?;
    let next_paths = next_paths.as_object().ok_or_else(|| failure("native_path_keys"))?;
    let mut seen = std::collections::BTreeSet::new();
    for member in json_tokens::object(input, path)? {
        if !seen.insert(member.name.clone()) {
            return Err(failure("native_jsonl_duplicate_path"));
        }
        let path = relocation.path(Path::new(&member.name))?;
        let key = if path == Path::new(&member.name) {
            member.name.as_str()
        } else {
            super::paths::unicode(&path)?
        };
        if original_paths.get(&member.name) != next_paths.get(key) {
            return Err(failure("native_jsonl_tokens"));
        }
        if key != member.name {
            changes.push((member.key, key.to_owned()));
        }
    }
    Ok(changes)
}

fn prompt_history_entry(value: &mut Value, relocation: &Relocation) -> rpc::Result<()> {
    required_string(value, "display")?;
    required_string(value, "project")?;
    if !value["timestamp"].is_number() || !value["pastedContents"].is_object() {
        return Err(failure("native_history_schema"));
    }
    references::field(value, "project", relocation)
}

fn plugins(runtime: &Path, relocation: &Relocation, files: &mut Files) -> rpc::Result<()> {
    for name in ["installed_plugins.json", "installed_plugins_v2.json"] {
        files.json(&runtime.join("plugins").join(name), |value| {
            let version = value["version"]
                .as_u64()
                .ok_or_else(|| failure("native_plugins_schema"))?;
            let plugins = value
                .get_mut("plugins")
                .and_then(Value::as_object_mut)
                .ok_or_else(|| failure("native_plugins_schema"))?;
            for entries in plugins.values_mut() {
                match version {
                    1 => {
                        required_string(entries, "version")?;
                        required_string(entries, "installedAt")?;
                        plugin(entries, false, relocation)?;
                    }
                    2 => {
                        for entry in entries
                            .as_array_mut()
                            .ok_or_else(|| failure("native_plugins_schema"))?
                        {
                            plugin(entry, true, relocation)?;
                        }
                    }
                    _ => return Err(failure("native_plugins_version")),
                }
            }
            relocation.unhandled(value)
        })?;
    }
    files.json(
        &runtime.join("plugins").join("known_marketplaces.json"),
        |value| {
            for entry in value
                .as_object_mut()
                .ok_or_else(|| failure("native_marketplaces_schema"))?
                .values_mut()
            {
                required_string(entry, "lastUpdated")?;
                required_string(entry, "installLocation")?;
                references::marketplace(entry, relocation)?;
            }
            Ok(())
        },
    )
}

fn plugin(entry: &mut Value, scoped: bool, relocation: &Relocation) -> rpc::Result<()> {
    let path = required_string(entry, "installPath")?;
    super::paths::absolute(Path::new(path))?;
    if scoped {
        let scope = required_string(entry, "scope")?;
        if !matches!(scope, "user" | "managed" | "project" | "local") {
            return Err(failure("native_plugin_scope"));
        }
        if matches!(scope, "project" | "local") {
            required_string(entry, "projectPath")?;
        }
    }
    references::fields(entry, &["installPath", "projectPath"], relocation)
}

fn teams(runtime: &Path, relocation: &Relocation, files: &mut Files) -> rpc::Result<()> {
    for team in files::entries(&runtime.join("teams"))? {
        if !team.is_dir() {
            return Err(failure("native_team_schema"));
        }
        files.json(&team.join("config.json"), |value| {
            required_string(value, "name")?;
            required_string(value, "leadAgentId")?;
            if let Some(paths) = value.get_mut("teamAllowedPaths") {
                for path in paths
                    .as_array_mut()
                    .ok_or_else(|| failure("native_team_schema"))?
                {
                    references::field(path, "path", relocation)?;
                }
            }
            for member in value
                .get_mut("members")
                .and_then(Value::as_array_mut)
                .ok_or_else(|| failure("native_team_schema"))?
            {
                required_string(member, "agentId")?;
                required_string(member, "cwd")?;
                references::field(member, "cwd", relocation)?;
                references::worktree_paths(member, relocation)?;
            }
            Ok(())
        })?;
    }
    Ok(())
}

fn descriptors(runtime: &Path, files: &mut Files) -> rpc::Result<()> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Descriptor {
        pid: u32,
        session_id: String,
        cwd: PathBuf,
        started_at: u64,
        kind: String,
    }
    for path in files::entries(&runtime.join("sessions"))? {
        let Some(name) = path
            .file_name()
            .and_then(|name| name.to_str())
            .and_then(|name| name.strip_suffix(".json"))
        else {
            continue;
        };
        if !name.bytes().all(|byte| byte.is_ascii_digit()) || name.is_empty() {
            continue;
        }
        let descriptor: Descriptor = serde_json::from_slice(&files::read(&path)?)
            .map_err(|_| failure("native_descriptor_schema"))?;
        if name.parse::<u32>().ok() != Some(descriptor.pid)
            || descriptor.pid == 0
            || uuid::Uuid::parse_str(&descriptor.session_id).is_err()
            || !descriptor.cwd.is_absolute()
            || descriptor.started_at == 0
            || !matches!(
                descriptor.kind.as_str(),
                "interactive" | "bg" | "daemon" | "daemon-worker"
            )
        {
            return Err(failure("native_descriptor_schema"));
        }
        if process_alive(descriptor.pid)? {
            return Err(failure("native_process_running"));
        }
        // concurrentSessions.ts deletes these exact stale <pid>.json entries;
        // they are process registrations, not persisted conversation history.
        files.remove_descriptor(path)?;
    }
    // daemon/state.ts treats an exited daemon registration as stale and removes
    // it. Do not copy a process control descriptor into a new active home.
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Daemon {
        pid: u32,
        cwd: PathBuf,
        started_at: String,
        worker_kinds: Vec<String>,
        last_status: String,
    }
    for path in files::entries(&runtime.join("daemon"))? {
        if path.extension().is_none_or(|extension| extension != "json") {
            continue;
        }
        let daemon: Daemon = serde_json::from_slice(&files::read(&path)?)
            .map_err(|_| failure("native_daemon_schema"))?;
        if daemon.pid == 0
            || !daemon.cwd.is_absolute()
            || chrono::DateTime::parse_from_rfc3339(&daemon.started_at).is_err()
            || daemon.worker_kinds.iter().any(|kind| kind.is_empty())
            || !matches!(daemon.last_status.as_str(), "running" | "stopped" | "error")
        {
            return Err(failure("native_daemon_schema"));
        }
        if process_alive(daemon.pid)? {
            return Err(failure("native_process_running"));
        }
        files.remove_descriptor(path)?;
    }
    Ok(())
}

fn process_alive(pid: u32) -> rpc::Result<bool> {
    #[cfg(unix)]
    {
        let pid = i32::try_from(pid).map_err(|_| failure("native_process_id"))?;
        // SAFETY: signal zero only observes existence/permission; never signals a process.
        if unsafe { libc::kill(pid, 0) } == 0 {
            return Ok(true);
        }
        match std::io::Error::last_os_error().raw_os_error() {
            Some(libc::ESRCH) => Ok(false),
            _ => Err(failure("native_process_state_unknown")),
        }
    }
    #[cfg(windows)]
    {
        use windows_sys::Win32::{
            Foundation::{CloseHandle, ERROR_INVALID_PARAMETER},
            System::Threading::{
                GetExitCodeProcess, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION,
            },
        };
        // SAFETY: observation-only access, no inheritable handle or process mutation.
        let process = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
        if process.is_null() {
            if std::io::Error::last_os_error().raw_os_error()
                == Some(ERROR_INVALID_PARAMETER as i32)
            {
                return Ok(false);
            }
            return Err(failure("native_process_state_unknown"));
        }
        let mut code = 0;
        // SAFETY: process is a live owned handle and code is a valid output pointer.
        let observed = unsafe { GetExitCodeProcess(process, &mut code) };
        let closed = unsafe { CloseHandle(process) };
        if observed == 0 || closed == 0 {
            return Err(failure("native_process_state_unknown"));
        }
        Ok(code == 259)
    }
}

fn required_string<'a>(value: &'a Value, key: &str) -> rpc::Result<&'a str> {
    value
        .get(key)
        .and_then(Value::as_str)
        .ok_or_else(|| failure("native_field_schema"))
}

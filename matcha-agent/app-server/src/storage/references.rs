use std::path::Path;

use serde_json::{Value, json};

use super::{
    failure,
    paths::{Relocation, unicode},
};
use crate::{config::Config, rpc};

pub(crate) fn config(value: &mut Value, relocation: &Relocation) -> rpc::Result<Config> {
    let original: Config =
        serde_json::from_value(value.clone()).map_err(|_| failure("config_schema"))?;
    crate::config::validate_config(&original)?;
    if let Some(cli) = value.get_mut("cli") {
        field(cli, "command", relocation)?;
        field(cli, "skillsCatalog", relocation)?;
        if let Some(args) = cli.get_mut("args") {
            arguments(args, relocation)?;
        }
    }
    if let Some(agents) = value.get_mut("agents").and_then(Value::as_object_mut) {
        for agent in agents.values_mut() {
            if let Some(value) = agent.get_mut("settings") {
                settings(value, relocation)?;
            }
            for key in ["allowedTools", "disallowedTools"] {
                if let Some(rules) = agent.get(key) {
                    permission_rules(rules, relocation)?;
                }
            }
        }
    }
    if let Some(servers) = value.get_mut("mcpServers").and_then(Value::as_object_mut) {
        for (name, entry) in servers {
            let server = entry
                .get_mut("server")
                .ok_or_else(|| failure("mcp_schema"))?;
            mcp(server, name == "matcha", relocation)?;
        }
    }
    // Flattened extensions and prompt/history payload are preserved verbatim.
    // Only established execution settings and references above own live paths.
    let updated = serde_json::from_value(value.clone()).map_err(|_| failure("config_schema"))?;
    crate::config::validate_config(&updated)?;
    Ok(updated)
}

pub(crate) fn field(value: &mut Value, key: &str, relocation: &Relocation) -> rpc::Result<()> {
    if let Some(value) = value.get_mut(key).filter(|value| !value.is_null()) {
        relocation.string(value)?;
    }
    Ok(())
}

pub(crate) fn fields(value: &mut Value, keys: &[&str], relocation: &Relocation) -> rpc::Result<()> {
    for key in keys {
        field(value, key, relocation)?;
    }
    Ok(())
}

pub(crate) fn array(value: &mut Value, relocation: &Relocation) -> rpc::Result<()> {
    for value in value
        .as_array_mut()
        .ok_or_else(|| failure("native_path_array"))?
    {
        relocation.string(value)?;
    }
    Ok(())
}

pub(crate) fn keys(
    value: &mut Value,
    relocation: &Relocation,
    forward_slashes: bool,
) -> rpc::Result<()> {
    let source = value
        .as_object_mut()
        .ok_or_else(|| failure("native_path_keys"))?;
    let mut target = serde_json::Map::new();
    for (key, value) in std::mem::take(source) {
        let path = relocation.path(Path::new(&key))?;
        let key = if path == Path::new(&key) {
            key
        } else {
            let key = unicode(&path)?.to_owned();
            if forward_slashes {
                key.replace('\\', "/")
            } else {
                key
            }
        };
        if target.insert(key, value).is_some() {
            return Err(failure("native_path_key_collision"));
        }
    }
    *source = target;
    Ok(())
}

pub(crate) fn arguments(value: &mut Value, relocation: &Relocation) -> rpc::Result<()> {
    for argument in value
        .as_array_mut()
        .ok_or_else(|| failure("native_arguments_schema"))?
    {
        let text = argument
            .as_str()
            .ok_or_else(|| failure("native_arguments_schema"))?;
        if Path::new(text).is_absolute() {
            relocation.string(argument)?;
        } else {
            relocation.unhandled(argument)?;
        }
    }
    Ok(())
}

fn permission_rules(value: &Value, relocation: &Relocation) -> rpc::Result<()> {
    relocation.unhandled(value)?;
    for rule in value.as_array().into_iter().flatten().filter_map(Value::as_str) {
        // permissionRuleParser.ts unescapes parentheses before backslashes.
        let rule = rule.replace(r"\(", "(").replace(r"\)", ")").replace(r"\\", r"\");
        if relocation.references_source(&rule) {
            return Err(failure("unsupported_native_reference"));
        }
        #[cfg(windows)]
        for (index, _) in rule.match_indices("(//") {
            // Native absolute permission patterns use //c/path, not C:/path.
            let path = &rule[index + 3..];
            if path.as_bytes().first().is_some_and(u8::is_ascii_alphabetic)
                && path.as_bytes().get(1) == Some(&b'/')
                && relocation.references_source(&format!("{}:/{}", &path[..1], &path[2..]))
            {
                return Err(failure("unsupported_native_reference"));
            }
        }
    }
    Ok(())
}

pub(crate) fn preset(value: &mut Value, relocation: &Relocation) -> rpc::Result<()> {
    let fields = value
        .as_object()
        .ok_or_else(|| failure("mcp_preset_schema"))?;
    if fields.len() != 2 || !fields.contains_key("command") || !fields.contains_key("args") {
        return Err(failure("mcp_preset_schema"));
    }
    super::paths::absolute(Path::new(
        value["command"]
            .as_str()
            .ok_or_else(|| failure("mcp_preset_schema"))?,
    ))?;
    mcp(value, true, relocation)
}

pub(crate) fn mcp(value: &mut Value, host: bool, relocation: &Relocation) -> rpc::Result<()> {
    value.as_object().ok_or_else(|| failure("mcp_schema"))?;
    let kind = match value.get("type") {
        None => "stdio",
        Some(kind) => kind.as_str().ok_or_else(|| failure("mcp_schema"))?,
    };
    if kind == "stdio" && value["command"].as_str().is_none_or(str::is_empty) {
        return Err(failure("mcp_schema"));
    }
    if !matches!(
        kind,
        "stdio" | "http" | "sse" | "ws" | "ws-ide" | "sse-ide" | "claudeai-proxy" | "sdk"
    ) {
        return Err(failure("native_mcp_type_unsupported"));
    }
    if value
        .get("type")
        .and_then(Value::as_str)
        .is_none_or(|kind| kind == "stdio")
        && value.get("command").is_some()
    {
        field(value, "command", relocation)?;
        if host {
            let args = value
                .get_mut("args")
                .and_then(Value::as_array_mut)
                .ok_or_else(|| failure("mcp_preset_schema"))?;
            if args.len() != 3 || args[0] != "mcp" || args[1] != "--state-dir" {
                return Err(failure("mcp_preset_schema"));
            }
            let path = Path::new(
                args[2]
                    .as_str()
                    .ok_or_else(|| failure("mcp_preset_schema"))?,
            );
            super::paths::absolute(path)?;
            args[2] = json!(relocation.path(path)?);
        } else if let Some(args) = value.get_mut("args") {
            arguments(args, relocation)?;
        }
        // Environment values and shell expressions cannot safely be treated as paths.
        relocation.unhandled(value)?;
    }
    if let Some(helper) = value.get("headersHelper") {
        relocation.unhandled(helper)?;
    }
    if value
        .get("type")
        .and_then(Value::as_str)
        .is_some_and(|kind| {
            matches!(
                kind,
                "http" | "sse" | "ws" | "ws-ide" | "sse-ide" | "claudeai-proxy"
            )
        })
        && !value["url"].is_string()
    {
        return Err(failure("mcp_schema"));
    }
    Ok(())
}

pub(crate) fn settings(value: &mut Value, relocation: &Relocation) -> rpc::Result<()> {
    value
        .as_object()
        .ok_or_else(|| failure("native_settings_schema"))?;
    fields(
        value,
        &["autoMemoryDirectory", "plansDirectory"],
        relocation,
    )?;
    if let Some(permissions) = value.get_mut("permissions") {
        if let Some(directories) = permissions.get_mut("additionalDirectories") {
            array(directories, relocation)?;
        }
        // Read/Edit rule syntax is not a filesystem path; stale embedded roots
        // must fail rather than weakening or widening permission rules.
    }
    if let Some(sandbox) = value.get_mut("sandbox") {
        if let Some(filesystem) = sandbox.get_mut("filesystem") {
            for key in ["allowRead", "denyRead", "allowWrite", "denyWrite"] {
                if let Some(paths) = filesystem.get_mut(key) {
                    array(paths, relocation)?;
                }
            }
        }
        if let Some(paths) = sandbox.pointer_mut("/network/allowUnixSockets") {
            array(paths, relocation)?;
        }
        if let Some(ripgrep) = sandbox.get_mut("ripgrep") {
            field(ripgrep, "command", relocation)?;
            if let Some(args) = ripgrep.get_mut("args") {
                arguments(args, relocation)?;
            }
        }
    }
    if let Some(markets) = value
        .get_mut("extraKnownMarketplaces")
        .and_then(Value::as_object_mut)
    {
        for market in markets.values_mut() {
            marketplace(market, relocation)?;
        }
    }
    for field in [
        "hooks",
        "statusLine",
        "fileSuggestion",
        "apiKeyHelper",
        "awsCredentialExport",
        "awsAuthRefresh",
        "gcpAuthRefresh",
        "otelHeadersHelper",
    ] {
        if let Some(value) = value.get(field) {
            relocation.unhandled(value)?;
        }
    }
    if let Some(permissions) = value.get("permissions") {
        for field in ["allow", "deny", "ask"] {
            if let Some(rules) = permissions.get(field) {
                permission_rules(rules, relocation)?;
            }
        }
    }
    if let Some(sandbox) = value.get("sandbox") {
        for field in ["ignoreViolations", "excludedCommands"] {
            if let Some(value) = sandbox.get(field) {
                relocation.unhandled(value)?;
            }
        }
    }
    Ok(())
}

pub(crate) fn marketplace(value: &mut Value, relocation: &Relocation) -> rpc::Result<()> {
    field(value, "installLocation", relocation)?;
    let source = value
        .get_mut("source")
        .ok_or_else(|| failure("marketplace_schema"))?;
    if matches!(source["source"].as_str(), Some("file" | "directory")) {
        field(source, "path", relocation)?;
    }
    relocation.unhandled(value)
}

pub(crate) fn native_config(value: &mut Value, relocation: &Relocation) -> rpc::Result<()> {
    value
        .as_object()
        .ok_or_else(|| failure("native_config_schema"))?;
    if let Some(projects) = value.get_mut("projects") {
        keys(projects, relocation, true)?;
        for project in projects
            .as_object_mut()
            .ok_or_else(|| failure("native_projects_schema"))?
            .values_mut()
        {
            if let Some(files) = project.get_mut("exampleFiles") {
                array(files, relocation)?;
            }
            if let Some(rules) = project.get("allowedTools") {
                permission_rules(rules, relocation)?;
            }
            if let Some(value) = project.get("mcpContextUris") {
                relocation.unhandled(value)?;
            }
            if let Some(worktree) = project.get_mut("activeWorktreeSession") {
                worktree_paths(worktree, relocation)?;
            }
            if let Some(servers) = project.get_mut("mcpServers").and_then(Value::as_object_mut) {
                for server in servers.values_mut() {
                    mcp(server, false, relocation)?;
                }
            }
        }
    }
    if let Some(repos) = value
        .get_mut("githubRepoPaths")
        .and_then(Value::as_object_mut)
    {
        for paths in repos.values_mut() {
            array(paths, relocation)?;
        }
    }
    fields(
        value,
        &["iterm2BackupPath", "appleTerminalBackupPath"],
        relocation,
    )?;
    if let Some(servers) = value.get_mut("mcpServers").and_then(Value::as_object_mut) {
        for server in servers.values_mut() {
            mcp(server, false, relocation)?;
        }
    }
    // Native global config also contains authentication, telemetry and prompt
    // history. Only its established live command/reference fields are checked.
    if let Some(helper) = value.get("apiKeyHelper") {
        relocation.unhandled(helper)?;
    }
    Ok(())
}

pub(crate) fn worktree_paths(value: &mut Value, relocation: &Relocation) -> rpc::Result<()> {
    if value.is_null() {
        return Ok(());
    }
    // Git stores its own absolute gitdir/worktree backlinks outside this JSON.
    // Rebasing this receipt alone would leave an apparently valid broken worktree.
    for key in ["originalCwd", "worktreePath"] {
        if let Some(path) = value.get(key).and_then(Value::as_str)
            && relocation.path(Path::new(path))? != Path::new(path)
        {
            return Err(failure("native_worktree_relocation_unsupported"));
        }
    }
    Ok(())
}

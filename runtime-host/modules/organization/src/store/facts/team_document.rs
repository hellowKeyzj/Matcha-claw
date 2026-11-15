use std::io::Read as _;

use platform::state_dir::CanonicalStateDir;

use crate::{
    GraphRunFacts, GraphRunId, MaterializationSource, OrganizationFacts, OrganizationStore,
    RoleMaterializationAgent, StoreFault,
};

impl OrganizationStore {
    pub(crate) fn write_run_team_document(&mut self, run_id: &GraphRunId) -> Result<(), StoreFault> {
        let root = self.path().parent().ok_or(StoreFault::InvalidFacts)?.to_owned();
        self.read_locked(|facts| {
            let run = facts.run(run_id).ok_or(StoreFault::InvalidFacts)?;
            let Some(workspace) = run.workspace() else { return Ok(()); };
            if !workspace.is_prepared() { return Err(StoreFault::InvalidFacts); }
            let team = facts.team(run.team()).ok_or(StoreFault::InvalidFacts)?;
            let root = CanonicalStateDir::open_existing(&root)
                .map_err(|_| StoreFault::Read(std::io::ErrorKind::InvalidData))?;
            let expected = root.as_path().join(super::workspace_path(run, team).map_err(|_| StoreFault::InvalidFacts)?);
            if workspace.root() != expected { return Err(StoreFault::InvalidFacts); }
            let directory = CanonicalStateDir::open_existing(&expected)
                .map_err(|_| StoreFault::Read(std::io::ErrorKind::InvalidData))?;
            if directory.as_path() != expected { return Err(StoreFault::InvalidFacts); }
            let directory = directory.open().map_err(|_| StoreFault::Read(std::io::ErrorKind::InvalidData))?;
            let document = compose(facts, run)?;
            // Existing bytes only avoid a redundant write; all content comes from canonical facts.
            if let Some(existing) = directory.open_regular_file_readonly("TEAM.md")
                .map_err(|_| StoreFault::Read(std::io::ErrorKind::InvalidData))?
                && existing.metadata().map_err(|error| StoreFault::Read(error.kind()))?.len() == document.len() as u64
            {
                let mut bytes = Vec::with_capacity(document.len());
                existing.take((document.len() as u64).saturating_add(1)).read_to_end(&mut bytes)
                    .map_err(|error| StoreFault::Read(error.kind()))?;
                if bytes == document.as_bytes() { return Ok(()); }
            }
            directory.replace_regular_file_bounded_detailed("TEAM.md", document.as_bytes(), document.len())
                .map_err(|error| if error.commit_unknown() {
                    StoreFault::CommitOutcomeUnknown(std::io::ErrorKind::Other)
                } else {
                    StoreFault::Commit(std::io::ErrorKind::Other)
                })
        })
    }
}

fn compose(facts: &OrganizationFacts, run: &GraphRunFacts) -> Result<String, StoreFault> {
    let team = facts.team(run.team()).ok_or(StoreFault::InvalidFacts)?;
    let definition = team.definition();
    let materialization = facts.materialization(run.team()).ok_or(StoreFault::InvalidFacts)?;
    let requests = facts.materialization_requests(run.team()).unwrap_or_default();
    let mut document = format!(
        "# {}\n\n由 Organization 根据团队事实生成并维护。\n\n- teamId：{}\n- runId：{}\n\n## 团队成员\n",
        markdown_line(definition.name()), markdown_line(run.team().as_str()), markdown_line(run.run_id().as_str()),
    );
    for role in definition.roles() {
        let assignment = definition.assignments().iter().find(|assignment| assignment.role_id() == role.role_id())
            .ok_or(StoreFault::InvalidFacts)?;
        let member = definition.members().iter().find(|member| member.member_id() == assignment.member_id())
            .ok_or(StoreFault::InvalidFacts)?;
        let binding = materialization.roles().find(|binding| binding.role() == role.role_id())
            .ok_or(StoreFault::InvalidFacts)?;
        document.push_str(&format!(
            "\n### {}\n\n- 角色名称：{}\n- roleId：{}\n- Agent ID：{}\n- endpoint：{}\n\n",
            markdown_line(member.name()), markdown_line(role.name()), markdown_line(role.role_id().as_str()),
            markdown_line(binding.agent().as_str()), markdown_line(binding.endpoint().as_str()),
        ));
        if let Some(body) = team.member_introductions().get(role.role_id()) {
            document.push_str(&format!("职责与介绍：\n\n{body}\n"));
            continue;
        }
        document.push_str("成员介绍：暂无已保存的成员介绍。\n");
        let role_markdown = requests.iter().filter(|request| {
            request.intent().source() == MaterializationSource::TeamSkill
                && request.intent().endpoint() == binding.endpoint()
        }).flat_map(|request| request.intent().agents()).find(|agent| {
            agent.role() == role.role_id() && matches!(agent.agent(), RoleMaterializationAgent::Managed { .. })
        }).and_then(|agent| agent.agents_markdown()).filter(|body| !body.trim().is_empty());
        if let Some(body) = role_markdown {
            document.push_str(&format!("\n职责（TeamSkill 角色原文）：\n\n{body}\n"));
        }
    }
    if team.member_introductions().is_empty()
        && let Some(body) = requests.iter().filter(|request| request.intent().source() == MaterializationSource::Manual)
            .flat_map(|request| request.intent().agents())
            .find(|agent| agent.role().as_str() == crate::team::LEADER_ROLE_ID)
            .and_then(|agent| agent.agents_markdown()).filter(|body| !body.trim().is_empty())
    {
        document.push_str(&format!("\n## 已有成员介绍（历史汇总）\n\n{body}\n"));
    }
    Ok(document)
}

fn markdown_line(value: &str) -> String {
    let mut escaped = String::with_capacity(value.len());
    for character in value.chars() {
        if character.is_control() || matches!(character, '\u{2028}' | '\u{2029}') {
            escaped.push(' ');
            continue;
        }
        if matches!(character, '\\' | '`' | '*' | '_' | '{' | '}' | '[' | ']' | '<' | '>' | '#' | '!' | '|') {
            escaped.push('\\');
        }
        escaped.push(character);
    }
    escaped
}

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const PATCH = 'roster-scoped-reload';
const hash = (source) => createHash('sha256').update(source).digest('hex');

function replace(source, before, after) {
  if (source.includes(after)) return source;
  if (source.split(before).length !== 2) throw new Error(`${PATCH}: missing or ambiguous anchor: ${before.slice(0, 100)}`);
  return source.replace(before, () => after);
}

// Move the lookup after resolving the same roots the loader actually consumes. A hit must
// not republish plugin links; catalogue filtering and manifest requires.config run downstream.
function patchSkillLoader(source) {
  source = replace(source, 'const skillEntryCache =', `const skillSourceKeys = new WeakMap();
const pluginSkillGenerations = new WeakMap();
function pluginSkillGeneration(snapshot) {
	if (!snapshot) return;
	// A projected/rebased manifest may share its index fingerprint. Never reuse that view's
	// session or sandbox stamp in another process, even if the native version clock repeats.
	if (!pluginSkillGenerations.has(snapshot)) pluginSkillGenerations.set(snapshot, crypto.randomUUID());
	return pluginSkillGenerations.get(snapshot);
}
export function workspaceSkillSourceKey(entries) { return skillSourceKeys.get(entries); }
export { loadSkillEntries as workspaceSkillEntries };
const skillEntryCache =`);
  if (!source.includes('const pluginMetadataSnapshot = workspaceOnly')) {
    const start = source.indexOf('\tconst cacheKey = JSON.stringify([\n\t\tworkspaceDir,');
    const end = source.indexOf('\tconst limits = resolveSkillDiscoveryLimits(opts?.config);', start);
    if (start < 0 || end < 0) throw new Error(`${PATCH}: skill-entry cache boundary changed`);
    let lookup = source.slice(start, end);
    lookup = replace(lookup, 'opts?.config ? fingerprintSkillSnapshotConfig(opts.config) : void 0,', `limits,
		allowedSymlinkTargetRealPaths,
		extraDirs,
		workshopSkillsDir,
		bundledSkillsDir,
		pluginSkillGeneration(pluginMetadataSnapshot),
		pluginPolicy,
		acpAvailable,
		process.env.OPENCLAW_NIX_MODE,
		isDefaultStateDir(),`);
    if (!lookup.includes('matchaSealedSkillPackageFingerprint(')) throw new Error(`${PATCH}: sealed skill source fingerprint missing`);
    source = source.slice(0, start) + source.slice(end);
    const roots = source.indexOf('\tconst pluginSkillRoots = workspaceOnly ? [] : opts?.pluginMetadataSnapshot ?');
    const bundled = source.indexOf('\tconst bundledSkills = bundledSkillsDir ?', roots);
    if (roots < 0 || bundled < 0) throw new Error(`${PATCH}: plugin skill root boundary changed`);
    source = source.slice(0, roots) + `\tconst workshopSkillsDir = !workspaceOnly && opts?.config && opts.agentId ? resolveWorkshopSkillsDir(opts.config, opts.agentId) : void 0;
	const pluginMetadataSnapshot = workspaceOnly || !workspaceDir.trim() ? void 0 : opts?.pluginMetadataSnapshot ?? resolvePluginMetadataSnapshot({ workspaceDir, config: opts?.config, env: process.env });
	const pluginPolicy = pluginMetadataSnapshot && resolveInstalledPluginIndexPolicyHash(opts?.config, process.env);
	const acpAvailable = pluginMetadataSnapshot && isAcpRuntimeSpawnAvailable({ config: opts?.config ?? {} });
${lookup}` + source.slice(roots);
    source = replace(source, 'workspaceOnly ? [] : opts?.pluginMetadataSnapshot ? resolvePluginSkillRootsFromMetadata', 'workspaceOnly ? [] : pluginMetadataSnapshot ? resolvePluginSkillRootsFromMetadata');
    source = replace(source, 'metadataSnapshot: opts.pluginMetadataSnapshot', 'metadataSnapshot: pluginMetadataSnapshot');
    source = replace(source, 'const workshopSkills = !workspaceOnly && opts?.config && opts.agentId ? loadSkills({\n\t\tdir: resolveWorkshopSkillsDir(opts.config, opts.agentId),', 'const workshopSkills = workshopSkillsDir ? loadSkills({\n\t\tdir: workshopSkillsDir,');
    source = replace(source, 'const extraDirs = normalizeTrimmedStringList(extraDirsRaw);', 'const extraDirs = normalizeTrimmedStringList(extraDirsRaw).map((dir) => resolveUserPath(dir));');
    source = replace(source, 'dir: resolveUserPath(dir),\n\t\t\tsource: "openclaw-extra"', 'dir,\n\t\t\tsource: "openclaw-extra"');
    source = replace(source, 'const loadSkills = (params) => loadSkillRootRecords({\n\t\t...params,', 'const allowedSymlinkTargetRealPaths = resolveAllowedSkillSymlinkTargetRealPaths(opts?.config);\n\tconst loadSkills = (params) => loadSkillRootRecords({\n\t\t...params, limits, allowedSymlinkTargetRealPaths,');
  }
  source = replace(source, 'const limits = resolveSkillDiscoveryLimits(params.config);', 'const limits = params.limits ?? resolveSkillDiscoveryLimits(params.config);');
  source = replace(source, 'allowedSymlinkTargetRealPaths: resolveAllowedSkillSymlinkTargetRealPaths(params.config),', 'allowedSymlinkTargetRealPaths: params.allowedSymlinkTargetRealPaths ?? resolveAllowedSkillSymlinkTargetRealPaths(params.config),');
  return replace(source, '\tskillEntryCache.set(cacheKey, entries);', '\tskillSourceKeys.set(entries, cacheKey);\n\tskillEntryCache.set(cacheKey, entries);');
}

// A stored prompt is a filtered view, not the directory cache. Re-evaluate native eligibility
// (including arbitrary config paths, remote bins and degraded secrets) before trusting a hit.
function patchSessionSnapshot(source) {
  const start = source.indexOf('\tconst buildSnapshot = () => {');
  const end = source.indexOf('\tconst cachedRebuild =', start);
  if (start >= 0 && end >= 0) {
    source = source.slice(0, start) + `\tconst options = { config: params.config, agentId: params.agentId, skillFilter: params.skillFilter, skillOverrides: params.skillOverrides, eligibility: params.eligibility, pluginMetadataSnapshot: params.pluginMetadataSnapshot, snapshotVersion };
	const sourceEntries = workspaceSkillEntries(watcherWorkspaceDir, options);
	const executionEntries = skillRoots ? workspaceSkillEntries(watcherWorkspaceDir, { ...options, workspaceOnly: true, workspaceSkillsDir: skillRoots.executionSkillsDir }) : void 0;
	let entries = skillRoots ? loadMergedWorkspaceSkills({ ...options, ...skillRoots }, sourceEntries, executionEntries) : void 0;
	if (librarySelections?.length) entries = [...entries ?? loadWorkspaceSkills(watcherWorkspaceDir, { ...options, skillFilter: void 0, skillOverrides: void 0 }, sourceEntries), ...loadSkillLibrarySelection(librarySelections)];
	const selection = resolveWorkspaceSkillPromptEntries(watcherWorkspaceDir, { ...options, entries }, sourceEntries);
	const { eligible, skillFilter } = selection;
	const snapshotKey = sha256Hex(stableStringify([
		workspaceSkillSourceKey(sourceEntries), executionEntries && workspaceSkillSourceKey(executionEntries),
		librarySelections, snapshotVersion, skillFilter, params.skillOverrides, params.agentId, params.eligibility,
		params.config.skills?.limits, resolveEffectiveAgentSkillsLimits(params.config, params.agentId),
		eligible.map(({ skill }) => [skill.name, skill.filePath])
	]));
	const buildSnapshot = () => ({
		...buildSkillSnapshot(params.workspaceDir, { ...options, preserveEntryOrder: Boolean(entries) }, selection),
		...skillRoots ? { skillRoots } : {}, ...librarySelections ? { librarySelections } : {},
		workspaceSkillFingerprint: snapshotKey
	});
` + source.slice(end);
  }
  source = replace(source, 'const shouldRefresh = stableStringify(librarySelections)', 'const nativeRefresh = stableStringify(librarySelections)');
  source = replace(source, 'const cachedRebuild = (snapshotCacheKey = buildSnapshotCacheKey()) => {', 'const shouldRefresh = nativeRefresh || params.existingSnapshot?.workspaceSkillFingerprint !== snapshotKey;\n\tconst cachedRebuild = (snapshotCacheKey = snapshotKey) => {');
  return source;
}

// A sandbox owns copied files, not prompt text. Its manifest must distinguish the actual
// winning source (including same-name plugin roots), pins, and effective permissions.
function patchSkillSync(source) {
  if (source.includes('const selectedEntryKeys =')) return source;
  const options = source.indexOf('\t\tconst loadOptions = {');
  const plans = source.indexOf('\t\tconst usedDirNames =', options);
  const key = source.indexOf('\t\tconst skillRootsFingerprint =');
  const version = source.indexOf('\t\tconst skillsVersion =', key);
  if (!(key >= 0 && key < version && version < options && options < plans)) throw new Error(`${PATCH}: sandbox selection boundary changed`);
  let selection = source.slice(options, plans);
  selection = replace(selection, 'const loadOptions = {', `const currentFilter = params.skillFilter ?? (params.config && params.agentId ? resolveEffectiveAgentSkillFilter(params.config, params.agentId) : void 0);
		const snapshotFilter = skillsSnapshot?.skillFilter;
		const loadOptions = {
			filterForSync: true,`);
  selection = replace(selection, 'skillFilter: params.skillFilter,', 'skillFilter: currentFilter,');
  selection = replace(selection, '...skillsSnapshot?.skillFilter ? { skillFilter: skillsSnapshot.skillFilter } : {},', '...snapshotFilter ? { skillFilter: currentFilter ? snapshotFilter.filter((name) => currentFilter.includes(name)) : snapshotFilter } : {},');
  selection = replace(selection, 'entries.push(...loadSkillLibrarySelection(skillsSnapshot.librarySelections).filter((entry) => selectedNames.has(entry.skill.name)));', 'entries.push(...filterWorkspaceSkills(loadSkillLibrarySelection(skillsSnapshot.librarySelections), loadOptions).filter((entry) => selectedNames.has(entry.skill.name)));');
  selection = replace(selection, '\t\tconst entries = skillRoots ?', `\t\tconst roots = skillRoots && normalizeWorkspaceSkillRoots(skillRoots);
		const agentRoot = roots?.agentWorkspaceDir ?? sourceDir;
		const sourceEntries = workspaceSkillEntries(agentRoot, loadOptions);
		const executionEntries = roots?.executionSkillsDir ? workspaceSkillEntries(roots.agentWorkspaceDir, { ...loadOptions, workspaceOnly: true, workspaceSkillsDir: roots.executionSkillsDir }) : void 0;
		const entries = skillRoots ?`);
  selection = replace(selection, '...loadOptions\n\t\t}) : loadWorkspaceSkills(sourceDir, loadOptions);', '...loadOptions\n\t\t}, sourceEntries, executionEntries) : loadWorkspaceSkills(sourceDir, loadOptions, sourceEntries);');
  const fingerprint = replace(source.slice(key, version), 'params.config ? fingerprintSkillSnapshotConfig(params.config) : void 0,', `workspaceSkillSourceKey(sourceEntries), executionEntries && workspaceSkillSourceKey(executionEntries),
			entries.map((entry) => [entry.skill.filePath, entry.syncSourceDir, entry.syncDirName]),`);
  source = source.slice(0, key) + selection + fingerprint + source.slice(version, options) + source.slice(plans);
  source = replace(source, 'const expectedManifestKey = skillsSnapshot?.version === skillsVersion ? resolveSyncedSkillsManifestKey({\n\t\t\tentryKeys: skillsSnapshot.skills.map((skill) => resolveSyncedSkillIdentity(skill.skillKey ?? skill.name, skill.name)).toSorted(),', `const selectedEntryKeys = entries.map((entry) => resolveSyncedSkillIdentity(resolveSkillKey(entry.skill, entry), entry.skill.name)).toSorted();
		const expectedManifestKey = resolveSyncedSkillsManifestKey({
			entryKeys: selectedEntryKeys,`);
  return replace(source, '\t\t}) : void 0;\n\t\tconst cachedUsage', '\t\t});\n\t\tconst cachedUsage');
}

export function patchOpenClawRosterReload(openclawDir) {
  if (JSON.parse(fs.readFileSync(path.join(openclawDir, 'package.json'), 'utf8')).version !== '2026.9.3') throw new Error(`${PATCH}: requires openclaw@2026.9.3`);
  const dist = path.join(openclawDir, 'dist');
  const edits = [];
  const patch = (name, transform) => {
    const file = path.join(dist, name + '.mjs');
    const original = fs.readFileSync(file, 'utf8');
    const seal = original.match(/^\/\/ ([\w.-]+) sha256=([a-f0-9]{64})\n/);
    const body = original.slice(seal?.[0].length ?? 0);
    if (seal && hash(body) !== seal[2]) throw new Error(`${PATCH}: ${name} source seal mismatch`);
    const next = transform(body);
    if (next !== body) edits.push([file, seal ? `// ${seal[1]} sha256=${hash(next)}\n${next}` : next]);
  };
  const imports = (source, lines) => replace(source, '//#region src/gateway/server-reload-model-runtime-scope.ts', lines + '\n//#region src/gateway/server-reload-model-runtime-scope.ts');
  const loader = 'workspace-skill-loader-Cq5Mgry6';
  patch(loader, (source) => {
    const before = 'import fs from "node:fs";';
    source = replace(source, 'if (effectiveSkillFilter === void 0 && opts?.skillOverrides === void 0 && opts?.eligibility === void 0) return entries;', 'if (effectiveSkillFilter === void 0 && opts?.skillOverrides === void 0 && opts?.eligibility === void 0 && !opts?.filterForSync) return entries;');
    source = replace(source, before, `import { c as resolvePluginMetadataSnapshot } from "./plugin-metadata-snapshot-z-fkVmbW.mjs";
import { x as resolveInstalledPluginIndexPolicyHash } from "./installed-plugin-index-BgJSEyac.mjs";
import { t as isAcpRuntimeSpawnAvailable } from "./availability-IPtv5KCq.mjs";
${before}`);
    source = patchSkillLoader(source);
    source = replace(source, 'function resolveWorkspaceSkillPromptEntries(workspaceDir, opts)', 'function resolveWorkspaceSkillPromptEntries(workspaceDir, opts, sourceEntries)');
    source = replace(source, 'opts?.entries ?? mergeRemoteNodeSkillEntries(loadSkillEntries(workspaceDir, opts),', 'opts?.entries ?? mergeRemoteNodeSkillEntries(sourceEntries ?? loadSkillEntries(workspaceDir, opts),');
    source = replace(source, 'function loadWorkspaceSkills(workspaceDir, opts)', 'function loadWorkspaceSkills(workspaceDir, opts, sourceEntries)');
    source = replace(source, 'const entries = mergeRemoteNodeSkillEntries(loadSkillEntries(workspaceDir, opts),', 'const entries = mergeRemoteNodeSkillEntries(sourceEntries ?? loadSkillEntries(workspaceDir, opts),');
    source = replace(source, 'function loadMergedWorkspaceSkills(params)', 'function loadMergedWorkspaceSkills(params, sourceEntries, executionSourceEntries)');
    source = replace(source, 'return loadWorkspaceSkills(agentWorkspaceDir, params);', 'return loadWorkspaceSkills(agentWorkspaceDir, params, sourceEntries);');
    source = replace(source, 'mergeRemoteNodeSkillEntries(loadSkillEntries(agentWorkspaceDir, params),', 'mergeRemoteNodeSkillEntries(sourceEntries ?? loadSkillEntries(agentWorkspaceDir, params),');
    source = replace(source, 'const executionEntries = loadSkillEntries(agentWorkspaceDir, {', 'const executionEntries = (executionSourceEntries ?? loadSkillEntries(agentWorkspaceDir, {');
    return replace(source, 'workspaceSkillsDir: executionSkillsDir\n\t}).filter(', 'workspaceSkillsDir: executionSkillsDir\n\t})).filter(');
  });
  patch('workspace-skill-prompt-DEz9s4q-', (source) => {
    source = replace(source, 'function resolveWorkspaceSkillPromptState(workspaceDir, opts)', 'function resolveWorkspaceSkillPromptState(workspaceDir, opts, selection)');
    source = replace(source, 'const { eligible, skillFilter } = resolveWorkspaceSkillPromptEntries(workspaceDir, opts);', 'const { eligible, skillFilter } = selection ?? resolveWorkspaceSkillPromptEntries(workspaceDir, opts);');
    source = replace(source, 'function buildSkillSnapshot(workspaceDir, opts)', 'function buildSkillSnapshot(workspaceDir, opts, selection)');
    return replace(source, '= resolveWorkspaceSkillPromptState(workspaceDir, opts);', '= resolveWorkspaceSkillPromptState(workspaceDir, opts, selection);');
  });
  patch('session-snapshot-DsNGsPvO', (source) => {
    source = replace(source, 'u as fingerprintSkillSnapshotConfig', 's as resolveWorkspaceSkillPromptEntries, workspaceSkillEntries, workspaceSkillSourceKey');
    return patchSessionSnapshot(replace(source, 'import { i as matchesSkillFilter }', 'import { n as sha256Hex } from "./node-crypto-CMNe_JNk.mjs";\nimport { r as resolveEffectiveAgentSkillsLimits, i as matchesSkillFilter }'));
  });
  patch('workspace-skill-sync.runtime-DnPUswzs', (source) => {
    source = replace(source, 'u as fingerprintSkillSnapshotConfig', 't as filterWorkspaceSkills, o as normalizeWorkspaceSkillRoots, workspaceSkillEntries, workspaceSkillSourceKey');
    return patchSkillSync(replace(source, 'import { n as normalizeAgentId }', 'import { n as resolveEffectiveAgentSkillFilter } from "./agent-filter-D0cXq1T1.mjs";\nimport { n as normalizeAgentId }'));
  });
  patch('server-reload-managed-BZLndg46', (source) => {
    source = replace(source, 'resolveReloadAgentIds(plan.changedPaths)', 'plan.reloadPlugins ? void 0 : resolveReloadAgentIds(plan.changedPaths, publication?.previousConfig, nextConfig)');
    return replace(source, 'const publication = {\n\t\t\t\t\tisCurrent: transactionOwnership.isCurrent,', 'const publication = {\n\t\t\t\t\tpreviousConfig: previousSnapshot?.config,\n\t\t\t\t\tisCurrent: transactionOwnership.isCurrent,');
  });
  patch('server-reload-model-runtime-scope-B8f6I_sH', (source) => {
    source = imports(source, `import { n as resolveSessionStoreCompatibilityAgentId } from "./legacy.default-agent-owner-KF33TgTZ.mjs";
import { t as isPerAgentSessionStoreConfig } from "./session-store-config-DlANwyh_.mjs";
import { t as resolvePersistedSessionStoreOwner } from "./session-store-owner-CBTpmhxN.mjs";
import { t as diffConfigPaths } from "./config-diff-Bjt-cs8O.mjs";
import { t as collectConfiguredAgentHarnessRuntimes } from "./harness-runtimes-BD8B7tV6.mjs";
import { n as collectConfiguredModelRefValues } from "./configured-model-refs-s8-dnyXL.mjs";
import { isDeepStrictEqual } from "node:util";`);
    source = replace(source, 'function resolveReloadAgentIds(changedPaths) {', 'function resolveReloadAgentIds(changedPaths, previous, next) {');
    source = replace(source, 'if (changedPaths.length === 0) return;', 'if (!previous || !next || changedPaths.length === 0) return;');
    // Authored paths alone can omit resolved credential changes. Native diff handles omitted vs undefined.
    source = replace(source, 'for (const path of changedPaths)', 'for (const path of new Set([...changedPaths, ...diffConfigPaths(previous, next)]))');
    source = replace(source, 'const match = /^agents', `if (path === "agents.defaults.sessionStore" || path === "agents.defaults.sessionStore.agentId") {
			if (isPerAgentSessionStoreConfig(previous.session?.store) && isPerAgentSessionStoreConfig(next.session?.store)) continue;
			if (resolveSessionStoreCompatibilityAgentId(previous) === resolveSessionStoreCompatibilityAgentId(next) && isDeepStrictEqual(resolvePersistedSessionStoreOwner(previous), resolvePersistedSessionStoreOwner(next))) continue;
			return;
		}
		const match = /^agents`);
    return replace(source, 'return agentIds.size > 0 ? agentIds : void 0;', `if (!agentIds.size) return;
	// All workspace generations consume the configured harnesses and static catalog refs.
	if (!isDeepStrictEqual(collectConfiguredAgentHarnessRuntimes(previous), collectConfiguredAgentHarnessRuntimes(next)) || !isDeepStrictEqual(new Set(collectConfiguredModelRefValues(previous)), new Set(collectConfiguredModelRefValues(next)))) return;
	return agentIds;`);
  });
  patch('prepared-model-runtime-RBzK29S2', (source) => {
    source = replace(source, 'm as resolveAgentWorkspaceDir, o as listAgentIds', 'm as resolveAgentWorkspaceDir, k as withAgentRosterFactsBatch, o as listAgentIds');
    source = replace(source, 'function listConfiguredRefreshInputs(config, options, owners) {', 'function listConfiguredRefreshInputs(config, options, owners) {\n\treturn withAgentRosterFactsBatch(config, () => buildConfiguredRefreshInputs(config, options, owners));\n}\nfunction buildConfiguredRefreshInputs(config, options, owners) {');
    source = replace(source, 'function resolveSafeRefreshAgentIds(config, options, owners) {', 'function resolveSafeRefreshAgentIds(config, options, owners, configuredInputs) {');
    source = replace(source, 'new Map(listConfiguredRefreshInputs(config, options, owners).flatMap', 'new Map((configuredInputs ?? listConfiguredRefreshInputs(config, options, owners)).flatMap');
    source = replace(source, 'function refreshPreparedModelRuntimeSnapshotsNow(config, options, isPublicationCurrent) {', 'function refreshPreparedModelRuntimeSnapshotsNow(config, options, isPublicationCurrent, configuredInputs) {');
    source = replace(source, 'for (const input of listConfiguredRefreshInputs(config, options, owners))', 'for (const input of configuredInputs)');
    source = replace(source, 'publicationAgentIds = forceFullRefresh ? void 0 : resolveSafeRefreshAgentIds(currentConfig, options, owners);', 'const configuredInputs = listConfiguredRefreshInputs(currentConfig, options, owners);\n\t\tpublicationAgentIds = forceFullRefresh ? void 0 : resolveSafeRefreshAgentIds(currentConfig, options, owners, configuredInputs);');
    return replace(source, 'agentIds: publicationAgentIds\n\t\t}, isPublicationCurrent);', 'agentIds: publicationAgentIds\n\t\t}, isPublicationCurrent, configuredInputs);');
  });
  for (const [file, text] of edits) fs.writeFileSync(file, text);
  return edits.length ? { status: 'applied', detail: edits.map(([file]) => path.basename(file)).join(', ') } : { status: 'clean', detail: 'already patched' };
}

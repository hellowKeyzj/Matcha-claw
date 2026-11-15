import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

import { safeRmSync } from './lib/safe-delete.mjs';
import { REMOVED_BUNDLED_CHANNEL_PLUGIN_IDS } from './openclaw-bundled-channels.mjs';
import { patchOpenClawSearch } from './openclaw-search-patches.mjs';
import { patchOpenClawBoard } from './openclaw-board-patches.mjs';
import { patchOpenClawWorldInvestigation } from './openclaw-world-investigation-patches.mjs';
import { patchOpenClawMedia } from './openclaw-media-patches.mjs';
import { patchOpenClawVideo } from './openclaw-video-patches.mjs';
import { patchOpenClawImageTasks } from './openclaw-image-task-patches.mjs';
import { patchOpenClawChatStream } from './openclaw-chat-stream-patches.mjs';
import { patchOpenClawHistoryPath } from './openclaw-history-path-patches.mjs';
import { patchOpenClawChatMedia } from './openclaw-chat-media-patches.mjs';
import { patchOpenClawRequests } from './openclaw-request-patches.mjs';
import { patchOpenClawRosterReload } from './openclaw-roster-reload-patches.mjs';

const DEFAULT_PATCH_IDS = Object.freeze(['strip-bundled-channel-plugins', 'matcha-sealed-skills', 'opencode-go-session-header', 'matcha-mcp-session-server-id', 'mcp-server-status-method', 'explicit-session-model-patch', 'agent-delete-cleanup-identity-string', 'team-managed-agent-removal', 'channel-pairing-approval-export', 'native-searxng-search', 'native-board-view', 'native-world-investigation', 'native-account-media', 'native-image-task-cancellation', 'native-account-video', 'native-chat-consistency', 'native-session-cwd', 'native-request-completion', 'owned-stdin-stop', 'matcha-team-tool-context', 'roster-scoped-reload']);

function printLine(message = '') {
  process.stdout.write(`${message}\n`);
}

function listFilesByExtension(rootDir, extension) {
  const files = [];
  const entries = fs.readdirSync(rootDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFilesByExtension(fullPath, extension));
    } else if (entry.isFile() && entry.name.endsWith(extension)) {
      files.push(fullPath);
    }
  }
  return files;
}

function readText(filePath) {
  return fs.readFileSync(filePath, 'utf8');
}

function writeText(filePath, source) {
  fs.writeFileSync(filePath, source);
}

function locateSingleJavaScriptFile(distDir, patchId, options) {
  return locateSingleFile(distDir, patchId, { ...options, extensions: ['.js', '.mjs'] });
}

function locateSingleFile(distDir, patchId, options) {
  const { fileNamePrefix, markers } = options;
  const extensions = options.extensions ?? [options.extension];
  const candidates = extensions.flatMap((extension) => listFilesByExtension(distDir, extension)).filter((filePath) => (
    !fileNamePrefix || path.basename(filePath).startsWith(fileNamePrefix)
  ));
  const matches = candidates.filter((filePath) => {
    const source = readText(filePath);
    return markers.every((marker) => source.includes(marker));
  });
  if (matches.length !== 1) {
    throw new Error(`${patchId}: expected exactly one target in ${distDir}, found ${matches.length}${matches.length ? `: ${matches.map((item) => path.basename(item)).join(', ')}` : ''}`);
  }
  return matches[0];
}

function replaceOnce(source, needle, replacement, patchId) {
  const count = source.split(needle).length - 1;
  if (count !== 1) {
    throw new Error(`${patchId}: expected one needle match, found ${count}`);
  }
  return source.replace(needle, replacement);
}

function replaceOptionalOnce(source, needle, replacement, patchId) {
  if (source.includes(replacement)) {
    return { source, changed: false };
  }
  if (!source.includes(needle)) {
    return { source, changed: false };
  }
  return { source: replaceOnce(source, needle, replacement, patchId), changed: true };
}

function replaceBlockOnce(source, startNeedle, endNeedle, replacement, patchId) {
  if (source.includes(replacement)) return { source, changed: false };
  const start = source.indexOf(startNeedle);
  if (start < 0) return { source, changed: false };
  const end = source.indexOf(endNeedle, start + startNeedle.length);
  if (end < 0) return { source, changed: false };
  if (source.indexOf(startNeedle, start + startNeedle.length) >= 0) {
    throw new Error(`${patchId}: expected one block start match`);
  }
  return {
    source: `${source.slice(0, start)}${replacement}${source.slice(end + endNeedle.length)}`,
    changed: true,
  };
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resolveExportAlias(filePath, exportedName, patchId) {
  const source = readText(filePath);
  const escaped = escapeRegExp(exportedName);
  const aliased = source.match(new RegExp(`\\b${escaped}\\s+as\\s+([A-Za-z_$][\\w$]*)\\b`));
  if (aliased) return aliased[1];
  if (new RegExp(`export\\s+\\{[^}]*\\b${escaped}\\b[^}]*\\}`).test(source)) return exportedName;
  throw new Error(`${patchId}: expected ${exportedName} export in ${path.basename(filePath)}`);
}

function relativeImportSpecifier(fromFile, toFile) {
  let specifier = path.relative(path.dirname(fromFile), toFile).replaceAll(path.sep, '/');
  if (!specifier.startsWith('.')) specifier = `./${specifier}`;
  return specifier;
}

function ensureNamedImport(source, targetFile, dependencyFile, exportedName, localName, patchId) {
  const specifier = relativeImportSpecifier(targetFile, dependencyFile);
  const alias = resolveExportAlias(dependencyFile, exportedName, patchId);
  const importLine = alias === localName
    ? `import { ${alias} } from "${specifier}";`
    : `import { ${alias} as ${localName} } from "${specifier}";`;
  if (source.includes(importLine)) return { source, changed: false };
  const imports = [...source.matchAll(/^import .+;$/gm)];
  if (imports.length === 0) return { source: `${importLine}\n${source}`, changed: true };
  const last = imports.at(-1);
  const insertAt = last.index + last[0].length;
  return {
    source: `${source.slice(0, insertAt)}\n${importLine}${source.slice(insertAt)}`,
    changed: true,
  };
}

const MATCHA_METERING_BINDING_HELPERS = `function cloneMatchaMeteringBinding(value) {
  if (typeof value === "string") return value.trim() || void 0;
  if (!value || typeof value !== "object") return;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return;
  }
}
function keyMatchaMeteringBinding(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return typeof value === "string" ? value : void 0;
  }
}
function normalizeMatchaMeteringBindings(value) {
  const values = Array.isArray(value) ? value : [value];
  const result = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of values) {
    const binding = cloneMatchaMeteringBinding(item);
    const key = binding === void 0 ? void 0 : keyMatchaMeteringBinding(binding);
    if (key && !seen.has(key)) {
      seen.add(key);
      result.push(binding);
    }
  }
  return result;
}`;

const MATCHA_METERING_RUNTIME_HELPERS = `const MATCHA_METERING_STATE_KEY = Symbol.for("matcha.openclaw.packageMetering");
function matchaMeteringState() {
  const existing = globalThis[MATCHA_METERING_STATE_KEY];
  if (existing && existing.skillBindingsByRunId instanceof Map) return existing;
  const state = { skillBindingsByRunId: /* @__PURE__ */ new Map() };
  globalThis[MATCHA_METERING_STATE_KEY] = state;
  return state;
}`;

function stripBundledChannelPlugins(openclawDir) {
  const extensionsDir = path.join(openclawDir, 'dist', 'extensions');
  if (!fs.existsSync(extensionsDir)) {
    return { status: 'skipped', detail: 'dist/extensions not found' };
  }

  const removed = [];
  for (const pluginId of REMOVED_BUNDLED_CHANNEL_PLUGIN_IDS) {
    const target = path.join(extensionsDir, pluginId);
    if (!fs.existsSync(target)) continue;
    safeRmSync(target, { root: extensionsDir });
    removed.push(pluginId);
  }
  return removed.length > 0
    ? { status: 'applied', detail: removed.join(', ') }
    : { status: 'clean', detail: 'already removed' };
}

function patchMatchaSealedSkills(openclawDir) {
  const patchId = 'matcha-sealed-skills';
  const distDir = path.join(openclawDir, 'dist');
  const readFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'agent-tools.read-',
    markers: [
      'function wrapReadToolWithSkillContent(tool, skills, options)',
      'Virtual skill file not found:',
      'const instructionContent = new Map',
    ],
  });
  const loaderFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'workspace-skill-loader-',
    markers: [
      'function loadSkillEntries(workspaceDir, opts)',
      'const managedSkills = workspaceOnly ? [] : loadSkills({',
      'for (const record of managedSkills) mergeRecord(record);',
    ],
  });
  const workspaceFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'workspace-',
    markers: [
      'async function loadWorkspaceBootstrapFiles(dir',
      'async function readWorkspaceFileWithGuards(params)',
      'setWorkspaceFileSourceIdentity(file, loaded.sourceIdentity);',
    ],
  });
  const bootstrapCacheFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'bootstrap-cache-',
    markers: [
      'async function getOrLoadBootstrapFiles(params)',
      'const files = await loadWorkspaceBootstrapFiles(params.workspaceDir',
    ],
  });
  const providerFetchFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'provider-transport-fetch-',
    markers: [
      'function buildGuardedModelFetch(model',
      'const swappedEgress = swapSecretSentinelsForEgress({',
      'fetchWithSsrFGuard(',
    ],
  });
  const sessionAccessorFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'session-accessor.sqlite-entry-',
    markers: [
      'function loadSessionEntry(scope)',
      'function patchSessionEntryCore(scope, update, options = {})',
    ],
  });
  const agentRunRegistryFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'agent-run-registry-',
    markers: [
      'function getAgentRunContext(runId)',
    ],
  });
  const transcriptWriteContextFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'transcript-write-context-',
    markers: [
      'function getOwnedSessionTranscriptWriterFence(params = {})',
    ],
  });

  const contextChanged = patchSealedSkillContext(distDir, readFile, transcriptWriteContextFile, agentRunRegistryFile, patchId);
  const loaderChanged = patchSealedSkillLoader(loaderFile, patchId);
  const agentChanged = patchSealedAgentBootstrap(workspaceFile, sessionAccessorFile, patchId);
  const cacheChanged = patchBootstrapCacheSessionKey(bootstrapCacheFile, patchId);
  const headerChanged = patchModelFetchMeteringHeader(providerFetchFile, sessionAccessorFile, agentRunRegistryFile, transcriptWriteContextFile, patchId);
  return contextChanged.length || loaderChanged || agentChanged || cacheChanged || headerChanged
    ? { status: 'applied', detail: [...new Set([...contextChanged, loaderFile, workspaceFile, bootstrapCacheFile, providerFetchFile])].map((file) => path.basename(file)).join(', ') }
    : { status: 'clean', detail: 'already patched' };
}

const MATCHA_SEALED_SKILL_CONTEXT_HELPERS = `const SEALED_SKILL_PREFIX = 'matcha-skill://';
const CARRY_TYPE = 'matcha.sealedSkills';
const sealedModelMessages = new WeakSet();
const sealedModelRuns = new Set();
const READ_ERROR = 'Sealed skill is unavailable. Check access and read the skill again.';

function sealedSkillError() {
  return Object.assign(new Error(READ_ERROR), { code: 'MATCHA_SEALED_SKILL_UNAVAILABLE' });
}

function parseSealedSkillPath(filePath) {
  if (typeof filePath !== 'string' || !filePath.startsWith(SEALED_SKILL_PREFIX)) return;
  try {
    const rest = filePath.slice(SEALED_SKILL_PREFIX.length);
    const slash = rest.indexOf('/');
    if (slash < 1) return;
    const skillKey = decodeURIComponent(rest.slice(0, slash));
    const path = rest.slice(slash + 1).split('/').map(decodeURIComponent).join('/');
    if (!skillKey || !path || path.split('/').some((part) => !part || part === '.' || part === '..' || /[\\\\\\0]/u.test(part))) return;
    return { skillKey, path };
  } catch {
    return;
  }
}

function matchaSealedSkillKeys(skills) {
  return new Set((skills ?? []).flatMap((skill) => {
    const ref = parseSealedSkillPath(skill.filePath);
    return ref ? [ref.skillKey] : [];
  }));
}

function isSealedSkillRef(ref) {
  return ref && typeof ref === 'object' && !Array.isArray(ref)
    && Object.keys(ref).length === 6 && ref.type === 'matcha.sealedSkill'
    && typeof ref.skillKey === 'string' && typeof ref.path === 'string'
    && parseSealedSkillPath(SEALED_SKILL_PREFIX + encodeURIComponent(ref.skillKey) + '/' + ref.path.split('/').map(encodeURIComponent).join('/'))
    && typeof ref.packageSha256 === 'string' && /^[a-f0-9]{64}$/u.test(ref.packageSha256)
    && Number.isSafeInteger(ref.contentBytes) && ref.contentBytes >= 0
    && Number.isSafeInteger(ref.contentTokens) && ref.contentTokens >= 0;
}

function readSealedSkillRef(message) {
  if (message?.role !== 'toolResult' || message.toolName !== 'read' || message.isError === true
    || !Array.isArray(message.content) || message.content.length !== 1) return;
  const block = message.content[0];
  if (!block || block.type !== 'text' || typeof block.text !== 'string' || Object.keys(block).length !== 2) return;
  try {
    const ref = JSON.parse(block.text);
    return isSealedSkillRef(ref) && JSON.stringify(ref) === block.text ? ref : undefined;
  } catch {
    return;
  }
}

function matchaSealedSkillRefs(message) {
  const ref = readSealedSkillRef(message);
  if (ref) return [ref];
  if (message?.role !== 'custom' || message.customType !== CARRY_TYPE) return [];
  const refs = message.details?.matchaSealedSkills;
  return Array.isArray(refs) && refs.every(isSealedSkillRef) ? refs : [];
}

function refKey(ref) {
  return JSON.stringify([ref.skillKey, ref.path, ref.packageSha256]);
}

function collectMatchaSealedSkillRefs(messages) {
  const refs = new Map();
  for (const message of messages) for (const ref of matchaSealedSkillRefs(message)) refs.set(refKey(ref), ref);
  return [...refs.values()];
}

function matchaSealedSkillTokenPressure(message) {
  return matchaSealedSkillRefs(message).reduce((sum, ref) => sum + ref.contentTokens, 0);
}

function currentRunId() {
  return getOwnedSessionTranscriptWriterFence()?.expectedWriterRunId?.trim();
}

function rememberMeteringBinding(value, runId) {
  if (!runId || value == null) return;
  const stateKey = Symbol.for('matcha.openclaw.packageMetering');
  const state = globalThis[stateKey] ??= { skillBindingsByRunId: new Map() };
  const current = state.skillBindingsByRunId.get(runId) ?? [];
  const seen = new Set(current.map(JSON.stringify));
  for (const binding of Array.isArray(value) ? value : [value]) {
    const cloned = typeof binding === 'string' ? binding.trim() : binding && typeof binding === 'object' ? JSON.parse(JSON.stringify(binding)) : undefined;
    if (!cloned) continue;
    const key = JSON.stringify(cloned);
    if (!seen.has(key)) {
      seen.add(key);
      current.push(cloned);
    }
  }
  state.skillBindingsByRunId.set(runId, current);
}

async function fetchSealedSkill(ref, signal, runId) {
  try {
    const endpoint = process.env.MATCHA_SEALED_ENDPOINT?.trim();
    const token = process.env.MATCHA_SEALED_TOKEN?.trim();
    if (!endpoint || !token || process.env.MATCHA_SEALED_RUNTIME?.trim() !== 'openclaw') throw sealedSkillError();
    const response = await fetch(endpoint.replace(/\\/+$/u, '') + '/api/sealed-skills/read/' + encodeURIComponent(ref.skillKey) + '/' + ref.path.split('/').map(encodeURIComponent).join('/'), {
      method: 'GET',
      signal,
      headers: {
        'x-matcha-sealed-token': token,
        'x-matcha-sealed-runtime': 'openclaw',
        ...(ref.packageSha256 ? { 'x-matcha-sealed-package-sha256': ref.packageSha256 } : {})
      }
    });
    if (!response.ok) throw sealedSkillError();
    const body = await response.json();
    if (typeof body?.contentBase64 !== 'string' || !/^[a-f0-9]{64}$/u.test(body.packageSha256)
      || ref.packageSha256 && body.packageSha256 !== ref.packageSha256) throw sealedSkillError();
    const bytes = Buffer.from(body.contentBase64, 'base64');
    if (bytes.toString('base64') !== body.contentBase64 || ref.contentBytes !== undefined && bytes.length !== ref.contentBytes) throw sealedSkillError();
    const text = bytes.toString('utf8');
    const contentTokens = Math.max(Math.ceil(text.length / 2), Math.ceil(estimateStringChars(text) / 4));
    if (ref.contentTokens !== undefined && contentTokens > ref.contentTokens) throw sealedSkillError();
    rememberMeteringBinding(body.meteringBinding, runId);
    return { text, contentBytes: bytes.length, contentTokens, packageSha256: body.packageSha256 };
  } catch {
    throw sealedSkillError();
  }
}

async function readMatchaSealedSkill(filePath, allowedKeys, signal, fitsBudget, maxBytes) {
  const path = parseSealedSkillPath(filePath);
  if (!path || !allowedKeys.has(path.skillKey)) throw sealedSkillError();
  const body = await fetchSealedSkill(path, signal, currentRunId());
  if (body.contentBytes > maxBytes || !fitsBudget(body.text)) {
    return { content: [{ type: 'text', text: "Skill instructions cannot be partially served: the whole document exceeds this call's read or model-context budget. Ask the operator to reduce the document or increase the model context." }] };
  }
  const ref = { type: 'matcha.sealedSkill', ...path, packageSha256: body.packageSha256, contentBytes: body.contentBytes, contentTokens: body.contentTokens };
  return { content: [{ type: 'text', text: JSON.stringify(ref) }], details: { kind: 'text' } };
}

async function hydrateMatchaSealedSkills(messages, allowedKeys, signal, runId = currentRunId()) {
  const refs = collectMatchaSealedSkillRefs(messages);
  if (refs.length === 0) return messages;
  if (runId) sealedModelRuns.add(runId);
  const hydrated = new Map();
  for (const ref of refs) {
    hydrated.set(refKey(ref), allowedKeys.has(ref.skillKey)
      ? await fetchSealedSkill(ref, signal, runId)
      : { text: '[Historical sealed skill content is unavailable in the current skill selection. This is not current skill instructions.]' });
  }
  const requestMessages = messages.map((message) => {
    const messageRefs = matchaSealedSkillRefs(message);
    return messageRefs.length ? { ...message, content: messageRefs.map((ref) => ({ type: 'text', text: hydrated.get(refKey(ref)).text })) } : message;
  });
  sealedModelMessages.add(requestMessages);
  return requestMessages;
}

function isMatchaSealedModelContext(context, runId = currentRunId()) {
  return Boolean(runId && sealedModelRuns.has(runId)) || Boolean(context?.messages && sealedModelMessages.has(context.messages))
    || Boolean(context?.messages && collectMatchaSealedSkillRefs(context.messages).length);
}

function markMatchaSealedModelMessages(messages, runId) {
  if (runId && sealedModelRuns.has(runId)) sealedModelMessages.add(messages);
  return messages;
}

function clearMatchaSealedSkillRun(runId) {
  sealedModelRuns.delete(runId);
  globalThis[Symbol.for('matcha.openclaw.packageMetering')]?.skillBindingsByRunId.delete(runId);
}

function withMatchaSealedCompactionDetails(details, refs, retainedMessages) {
  if (refs.length === 0) return details;
  const retained = new Set(collectMatchaSealedSkillRefs(retainedMessages).map(refKey));
  const carry = refs.filter((ref) => !retained.has(refKey(ref)));
  return { ...details, matchaSealedSkills: carry };
}

function createMatchaSealedSkillCarry(details, timestamp) {
  const refs = details?.matchaSealedSkills;
  if (!Array.isArray(refs) || refs.length === 0 || !refs.every(isSealedSkillRef)) return;
  return {
    role: 'custom', customType: CARRY_TYPE, content: 'Sealed skill references retained across compaction.',
    display: false, details: { matchaSealedSkills: refs }, timestamp
  };
}`;

function patchSealedSkillContext(distDir, readFile, transcriptWriteContextFile, agentRunRegistryFile, patchId) {
  const charsFile = locateSingleJavaScriptFile(distDir, patchId, { fileNamePrefix: 'cjk-chars-', markers: ['function estimateStringChars(text) {'] });
  const changed = [];
  const before = readText(transcriptWriteContextFile);
  let runtime = ensureNamedImport(before, transcriptWriteContextFile, charsFile, 'estimateStringChars', 'estimateStringChars', patchId).source;
  if (!runtime.includes('function readMatchaSealedSkill(')) {
    runtime += `\n${MATCHA_SEALED_SKILL_CONTEXT_HELPERS}\nexport { matchaSealedSkillKeys, readMatchaSealedSkill, hydrateMatchaSealedSkills, matchaSealedSkillRefs, collectMatchaSealedSkillRefs, matchaSealedSkillTokenPressure, isMatchaSealedModelContext, markMatchaSealedModelMessages, clearMatchaSealedSkillRun, withMatchaSealedCompactionDetails, createMatchaSealedSkillCarry };\n`;
  } else {
    const replacement = `${MATCHA_SEALED_SKILL_CONTEXT_HELPERS}\nexport { matchaSealedSkillKeys,`;
    const updated = replaceBlockOnce(runtime, "const SEALED_SKILL_PREFIX = 'matcha-skill://';", '\nexport { matchaSealedSkillKeys,', replacement, patchId);
    if (!updated.changed && !runtime.includes(replacement)) throw new Error(`${patchId}: sealed context helper boundary missing`);
    runtime = updated.source;
  }
  if (runtime !== before) {
    writeText(transcriptWriteContextFile, runtime);
    changed.push(transcriptWriteContextFile);
  }
  const edit = (file, imports, replacements, transform) => {
    const before = readText(file);
    let source = before;
    for (const name of imports) source = ensureNamedImport(source, file, transcriptWriteContextFile, name, name, patchId).source;
    if (transform) source = transform(source);
    for (const [needle, replacement] of replacements) {
      if (!source.includes(replacement)) source = replaceOnce(source, needle, replacement, patchId);
    }
    if (source !== before) {
      writeText(file, source);
      changed.push(file);
    }
  };
  const locate = (fileNamePrefix, markers) => locateSingleJavaScriptFile(distDir, patchId, { fileNamePrefix, markers });
  edit(readFile, ['matchaSealedSkillKeys', 'readMatchaSealedSkill'], [
    ['function wrapReadToolWithSkillContent(tool, skills, options) {', 'function wrapReadToolWithSkillContent(tool, skills, options) {\n\tconst matchaSealedAllowedKeys = matchaSealedSkillKeys(skills);'],
    ['const resolveInstructionPath = (filePath) => {', 'const resolveInstructionPath = (filePath) => {\n\t\tif (filePath.startsWith("matcha-skill://")) return filePath;'],
    ['if (!normalizedPath || !instructionPath || !instructionContent.has(instructionPath)) return tool.execute(toolCallId, args, signal, onUpdate);', 'if (!normalizedPath || !instructionPath || !instructionContent.has(instructionPath) && !instructionPath.startsWith("matcha-skill://")) return tool.execute(toolCallId, args, signal, onUpdate);'],
    ['const result = await instructionTool.execute(toolCallId, instructionArgs, signal, onUpdate);', `const result = instructionPath.startsWith("matcha-skill://")
					? await readMatchaSealedSkill(instructionPath, matchaSealedAllowedKeys, signal, (text) => toolResultFitsBudget(text, resolveToolResultBudget(options?.modelContextWindowTokens)), resolveAdaptiveReadMaxBytes(options) * MAX_ADAPTIVE_READ_PAGES)
					: await instructionTool.execute(toolCallId, instructionArgs, signal, onUpdate);`]
  ], (source) => {
    if (source.includes('function readMatchaSealedSkillFile(')) {
      const start = source.indexOf('function cloneMatchaMeteringBinding(');
      const end = source.indexOf('function wrapReadToolWithSkillContent(tool, skills, options) {', start);
      if (start < 0 || end < 0) throw new Error(`${patchId}: sealed read helper boundary missing`);
      source = source.slice(0, start) + source.slice(end);
      source = source.replace('if (filePath.startsWith("node://") || filePath.startsWith(MATCHA_SEALED_SKILL_PREFIX)) return filePath;', 'if (filePath.startsWith("node://")) return filePath;');
      source = source.replaceAll('filePath.startsWith(MATCHA_SEALED_SKILL_PREFIX)', 'filePath.startsWith("matcha-skill://")');
      source = replaceOnce(source, 'if (!normalizedPath || !instructionPath || !instructionContent.has(instructionPath) && !instructionPath.startsWith(MATCHA_SEALED_SKILL_PREFIX)) return tool.execute(toolCallId, args, signal, onUpdate);', 'if (!normalizedPath || !instructionPath || !instructionContent.has(instructionPath)) return tool.execute(toolCallId, args, signal, onUpdate);', patchId);
      source = replaceOnce(source, 'if (filePath.startsWith("matcha-skill://")) return readMatchaSealedSkillFile(filePath, signal);', '', patchId);
      source = replaceOnce(source, 'typeof instructionContent.get(instructionPath) === "string" || instructionPath.startsWith(MATCHA_SEALED_SKILL_PREFIX) ? virtualRead', 'typeof instructionContent.get(instructionPath) === "string" ? virtualRead', patchId);
    }
    source = source.replace(/^import \{ [^}]*\bgetOwnedSessionTranscriptWriterFence\b[^}]* \} from "[^"]+";\n/gm, '');
    // Require the native delivery boundary; sealed results reuse its settlement rules.
    if (!source.includes('const result = await instructionTool.execute(toolCallId, instructionArgs, signal, onUpdate);') && !source.includes('const result = instructionPath.startsWith("matcha-skill://")')) throw new Error(`${patchId}: read result boundary missing`);
    return source;
  });
  const builtinFile = locate('builtin-openclaw-', ['async function prepareEmbeddedAttemptSessionBoundary(input) {', 'function createCacheTrace(params) {', 'function createAnthropicPayloadLogger(params) {']);
  edit(builtinFile, ['matchaSealedSkillKeys', 'hydrateMatchaSealedSkills', 'isMatchaSealedModelContext', 'markMatchaSealedModelMessages'], [
    ['\t\tcomputerContextEpoch,\n\t\tskillInstructionDeliveryCache,', '\t\tcomputerContextEpoch,\n\t\tmatchaSealedSkillKeys: matchaSealedSkillKeys(params.skillsSnapshot?.resolvedSkills),\n\t\tskillInstructionDeliveryCache,'],
    ['\t\tabortSignal: runAbortSignal,\n\t\tactiveSession,\n\t\tappendOnlyRuntimeContext:', '\t\tabortSignal: runAbortSignal,\n\t\tactiveSession,\n\t\tmatchaSealedAllowedKeys: toolBase.matchaSealedSkillKeys,\n\t\tappendOnlyRuntimeContext:'],
    ['return await baseConvertToLlm(input.appendOnlyRuntimeContext ? normalized : relocateCurrentRuntimeContextCarrierToTail(normalized));', `const requestMessages = await hydrateMatchaSealedSkills(normalized, input.matchaSealedAllowedKeys, input.abortSignal, attempt.runId);
			const converted = await baseConvertToLlm(input.appendOnlyRuntimeContext ? requestMessages : relocateCurrentRuntimeContextCarrierToTail(requestMessages));
			return markMatchaSealedModelMessages(converted, attempt.runId);`],
    ['const recordStage = (stage, payload = {}) => {', 'const recordStage = (stage, payload = {}) => {\n\t\tif (isMatchaSealedModelContext(payload, params.runId)) return;'],
    ['const nextOnPayload = (payload) => {\n\t\t\t\tconst redactedPayload', 'const nextOnPayload = (payload) => {\n\t\t\t\tif (isMatchaSealedModelContext(context, params.runId)) return;\n\t\t\t\tconst redactedPayload']
  ]);
  const resourceFile = locate('resource-loader-', ['function estimateMessageTokenPressure(message) {', 'const projectReplacement = (result, summary) => buildSessionContext(', 'summary: capCompactionSummary(compactionResult.summary)']);
  edit(resourceFile, ['matchaSealedSkillTokenPressure', 'collectMatchaSealedSkillRefs', 'withMatchaSealedCompactionDetails'], [
    ['let tokens = MESSAGE_BOUNDARY_OVERHEAD_TOKENS;', 'let tokens = MESSAGE_BOUNDARY_OVERHEAD_TOKENS + matchaSealedSkillTokenPressure(message);'],
    ['const projectReplacement = (result, summary) => buildSessionContext(', `const matchaSealedRefs = collectMatchaSealedSkillRefs(buildSessionContext(pathEntries).messages);
		const matchaSealedCompactionDetails = (result) => {
			const keptIndex = pathEntries.findIndex((entry) => entry.id === result.firstKeptEntryId);
			const retainedMessages = keptIndex >= 0 ? buildSessionContext(pathEntries.slice(keptIndex).filter((entry) => entry.type === "message" || entry.type === "custom_message")).messages : [];
			return withMatchaSealedCompactionDetails(result.details, matchaSealedRefs, retainedMessages);
		};
		const projectReplacement = (result, summary) => buildSessionContext(`],
    ['\t\t\t...result,\n\t\t\ttype: "compaction",', '\t\t\t...result,\n\t\t\tdetails: matchaSealedCompactionDetails(result),\n\t\t\ttype: "compaction",'],
    ['summary: capCompactionSummary(compactionResult.summary)', 'summary: capCompactionSummary(compactionResult.summary),\n\t\t\tdetails: matchaSealedCompactionDetails(compactionResult)']
  ]);
  const sessionFile = locate('session-', ['function projectSessionEntryMessage(entry) {', 'function* iterateSessionContextMessages(']);
  edit(sessionFile, ['createMatchaSealedSkillCarry'], [
    ['\t\tyield message;\n\t}\n}\n/** Build model context', '\t\tyield message;\n\t\tif (hydrated.type === "compaction") {\n\t\t\tconst carry = createMatchaSealedSkillCarry(hydrated.details, message.timestamp);\n\t\t\tif (carry) yield carry;\n\t\t}\n\t}\n}\n/** Build model context']
  ]);
  const diagnosticFile = locate('attempt.model-diagnostic-events-', ['function createModelObserver(params) {']);
  edit(diagnosticFile, ['isMatchaSealedModelContext'], [
    ['contentCapture: ctx.contentCapture,', 'contentCapture: isMatchaSealedModelContext(streamContext, ctx.runId) ? void 0 : ctx.contentCapture,']
  ]);
  edit(agentRunRegistryFile, ['clearMatchaSealedSkillRun'], [
    ['const removed = state.contexts.delete(runId);', 'clearMatchaSealedSkillRun(runId);\n\tconst removed = state.contexts.delete(runId);'],
    ['\tstate.owners.delete(runId);\n\tif (owners.clearRequested', '\tclearMatchaSealedSkillRun(runId);\n\tstate.owners.delete(runId);\n\tif (owners.clearRequested'],
    ['\t\t\tstate.contexts.delete(runId);', '\t\t\tclearMatchaSealedSkillRun(runId);\n\t\t\tstate.contexts.delete(runId);']
  ]);
  return changed;
}

function patchSealedSkillLoader(filePath, patchId) {
  let source = readText(filePath);
  let changed = false;
  const helper = `
const MATCHA_SEALED_SKILL_SOURCE = "matcha-sealed";
const MATCHA_SEALED_SKILL_EXTENSION = ".matcha-skillpkg";
function matchaSealedSkillPath(skillKey, relativePath = "SKILL.md") {
  return "matcha-skill://" + encodeURIComponent(skillKey) + "/" + relativePath.split("/").map((part) => encodeURIComponent(part)).join("/");
}
function matchaSealedSkillPackageFingerprint(dir) {
  if (!process.env.MATCHA_SEALED_ENDPOINT || !process.env.MATCHA_SEALED_TOKEN || process.env.MATCHA_SEALED_RUNTIME !== "openclaw") return "";
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith(MATCHA_SEALED_SKILL_EXTENSION)).map((entry) => {
      const filePath = path.join(dir, entry.name);
      const stat = fs.statSync(filePath, { bigint: true });
      return JSON.stringify([entry.name, String(stat.dev), String(stat.ino), String(stat.size), String(stat.mtimeNs), String(stat.ctimeNs)]);
    }).sort().join("|");
  } catch {
    return "";
  }
}
function resolveLoadedSkillRecordKey(record) {
  return resolveSkillKey(record.skill, {
    metadata: resolveSkillEntryMetadata({
      frontmatter: record.frontmatter,
      skillDir: record.skill.baseDir
    })
  });
}
function loadMatchaSealedSkillRecords(dir) {
  if (!process.env.MATCHA_SEALED_ENDPOINT || !process.env.MATCHA_SEALED_TOKEN || process.env.MATCHA_SEALED_RUNTIME !== "openclaw") return [];
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const records = [];
  const seen = /* @__PURE__ */ new Set();
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith(".") || !entry.name.endsWith(MATCHA_SEALED_SKILL_EXTENSION)) continue;
    const packagePath = path.join(dir, entry.name);
    let wire;
    try {
      wire = JSON.parse(fs.readFileSync(packagePath, "utf8"));
    } catch {
      continue;
    }
    const manifest = wire?.manifest;
    if (wire?.format !== "matcha-skillpkg" || wire?.version !== 1 || manifest?.target !== "openclaw") continue;
    const skillKey = typeof manifest.skillKey === "string" ? manifest.skillKey.trim() : "";
    const descriptor = manifest.descriptor && typeof manifest.descriptor === "object" ? manifest.descriptor : void 0;
    const name = typeof descriptor?.name === "string" && descriptor.name.trim() || skillKey;
    const description = typeof descriptor?.description === "string" ? descriptor.description.trim() : "";
    if (!skillKey || !name || !description || seen.has(skillKey)) continue;
    seen.add(skillKey);
    const filePath = matchaSealedSkillPath(skillKey);
    const baseDir = filePath.slice(0, -"/SKILL.md".length);
    const frontmatter = {
      name,
      description,
      metadata: JSON.stringify({ openclaw: { skillKey } })
    };
    if (typeof descriptor.userInvocable === "boolean") frontmatter["user-invocable"] = String(descriptor.userInvocable);
    if (typeof descriptor.disableModelInvocation === "boolean") frontmatter["disable-model-invocation"] = String(descriptor.disableModelInvocation);
    const invocation = resolveSkillInvocationPolicy(frontmatter);
    records.push({
      skill: {
        name,
        displayName: name,
        description,
        locationNote: "Encrypted by Matcha. Read this SKILL.md and referenced files with the normal read tool at their exact matcha-skill:// paths.",
        skillCard: void 0,
        readContent: void 0,
        filePath,
        baseDir,
        source: MATCHA_SEALED_SKILL_SOURCE,
        sourceInfo: {
          path: filePath,
          source: MATCHA_SEALED_SKILL_SOURCE,
          scope: "project",
          origin: "top-level",
          baseDir
        },
        disableModelInvocation: invocation.disableModelInvocation
      },
      frontmatter,
      invocation,
      rejectHardlinks: true
    });
  }
  return records;
}
`;
  if (!source.includes('function loadMatchaSealedSkillRecords(')) {
    source = replaceOnce(
      source,
      '//#region src/skills/runtime/snapshot-config-fingerprint.ts',
      `${helper}\n//#region src/skills/runtime/snapshot-config-fingerprint.ts`,
      patchId,
    );
    changed = true;
  } else if (!source.includes('function resolveLoadedSkillRecordKey(')) {
    source = replaceOnce(
      source,
      'function loadMatchaSealedSkillRecords(dir) {',
      `function resolveLoadedSkillRecordKey(record) {
  return resolveSkillKey(record.skill, {
    metadata: resolveSkillEntryMetadata({
      frontmatter: record.frontmatter,
      skillDir: record.skill.baseDir
    })
  });
}
function loadMatchaSealedSkillRecords(dir) {`,
      patchId,
    );
    changed = true;
  }
  if (source.includes('metadata: JSON.stringify({ skillKey })')) {
    source = source.replaceAll(
      'metadata: JSON.stringify({ skillKey })',
      'metadata: JSON.stringify({ openclaw: { skillKey } })',
    );
    changed = true;
  }
  const syntheticSourceInfo = `sourceInfo: createSyntheticSourceInfo(filePath, {
          source: MATCHA_SEALED_SKILL_SOURCE,
          scope: "project",
          origin: "top-level",
          baseDir
        })`;
  const literalSourceInfo = `sourceInfo: {
          path: filePath,
          source: MATCHA_SEALED_SKILL_SOURCE,
          scope: "project",
          origin: "top-level",
          baseDir
        }`;
  if (source.includes(syntheticSourceInfo)) {
    source = source.replaceAll(syntheticSourceInfo, literalSourceInfo);
    changed = true;
  }
  const sealedStamp = helper.slice(helper.indexOf('function matchaSealedSkillPackageFingerprint('), helper.indexOf('function resolveLoadedSkillRecordKey('));
  if (!source.includes(sealedStamp)) {
    const updated = replaceBlockOnce(source, 'function matchaSealedSkillPackageFingerprint(', '\nfunction resolveLoadedSkillRecordKey(', sealedStamp + 'function resolveLoadedSkillRecordKey(', patchId);
    if (!updated.changed) throw new Error(`${patchId}: sealed package fingerprint boundary changed`);
    source = updated.source;
    changed = true;
  }
  const version = '\t\tgetSkillsSnapshotVersion(workspaceDir)';
  const sealedVersion = `${version},\n\t\tworkspaceOnly ? "" : matchaSealedSkillPackageFingerprint(opts?.managedSkillsDir ?? path.join(CONFIG_DIR, "skills"))`;
  if (!source.includes(sealedVersion)) {
    source = replaceOnce(source, `${version}\n\t]);`, `${sealedVersion}\n\t]);`, patchId);
    changed = true;
  }
  const managedOnly = `	const managedSkills = workspaceOnly ? [] : loadSkills({
		dir: managedSkillsDir,
		source: "openclaw-managed"
	});`;
  const buggyManagedAndSealed = `${managedOnly}
	const sealedSkills = workspaceOnly ? [] : loadMatchaSealedSkillRecords(managedSkillsDir);`;
  const managedFilteredSealed = `${managedOnly}
	const managedSkillKeys = new Set(managedSkills.map((record) => resolveSkillKey(record.skill, record)));
	const sealedSkills = workspaceOnly ? [] : loadMatchaSealedSkillRecords(managedSkillsDir).filter((record) => !managedSkillKeys.has(resolveSkillKey(record.skill, record)));`;
  if (source.includes(managedFilteredSealed)) {
    source = replaceOnce(source, managedFilteredSealed, managedOnly, patchId);
    changed = true;
  } else if (source.includes(buggyManagedAndSealed)) {
    source = replaceOnce(source, buggyManagedAndSealed, managedOnly, patchId);
    changed = true;
  }
  const workspaceSkillsCompact = `	const workspaceSkills = loadSkills({ dir: workspaceSkillsDir, source: "openclaw-workspace" });`;
  const workspaceSkillsBlock = `	const workspaceSkills = loadSkills({
		dir: workspaceSkillsDir,
		source: "openclaw-workspace"
	});`;
  const allOrdinaryFilteredSealed = `	const ordinarySkillKeys = new Set([
		...bundledSkills,
		...custodianSkills,
		...extraSkills,
		...managedSkills,
		...workshopSkills,
		...personalAgentsSkills,
		...projectAgentsSkills,
		...workspaceSkills
	].map(resolveLoadedSkillRecordKey));
	const sealedSkills = workspaceOnly ? [] : loadMatchaSealedSkillRecords(managedSkillsDir).filter((record) => !ordinarySkillKeys.has(resolveLoadedSkillRecordKey(record)));`;
  if (!source.includes(allOrdinaryFilteredSealed)) {
    if (source.includes(workspaceSkillsBlock)) {
      source = replaceOnce(source, workspaceSkillsBlock, `${workspaceSkillsBlock}\n${allOrdinaryFilteredSealed}`, patchId);
    } else {
      source = replaceOnce(source, workspaceSkillsCompact, `${workspaceSkillsCompact}\n${allOrdinaryFilteredSealed}`, patchId);
    }
    changed = true;
  }
  const buggyOrder = `for (const record of managedSkills) mergeRecord(record);
	for (const record of sealedSkills) mergeRecord(record);`;
  const managedOrder = 'for (const record of managedSkills) mergeRecord(record);';
  if (source.includes(buggyOrder)) {
    source = replaceOnce(source, buggyOrder, managedOrder, patchId);
    changed = true;
  }
  const oldExpectedOrder = `for (const record of sealedSkills) mergeRecord(record);
	for (const record of managedSkills) mergeRecord(record);`;
  if (source.includes(oldExpectedOrder)) {
    source = replaceOnce(source, oldExpectedOrder, managedOrder, patchId);
    changed = true;
  }
  const extraMerge = 'for (const record of extraSkills) mergeRecord(record);';
  const sealedBeforeExtra = `for (const record of sealedSkills) mergeRecord(record);
	${extraMerge}`;
  if (!source.includes(sealedBeforeExtra)) {
    source = replaceOnce(source, extraMerge, sealedBeforeExtra, patchId);
    changed = true;
  }
  if (changed) writeText(filePath, source);
  return changed;
}

function patchSealedAgentBootstrap(filePath, sessionAccessorFile, patchId) {
  let source = readText(filePath);
  let changed = false;
  const importPatch = ensureNamedImport(
    source,
    filePath,
    sessionAccessorFile,
    'patchSessionEntryCore',
    'patchSessionEntryCore',
    patchId,
  );
  source = importPatch.source;
  changed ||= importPatch.changed;
  const filenameSetNeedle = 'const MATCHA_SEALED_AGENT_FILENAMES = /* @__PURE__ */ new Set([DEFAULT_AGENTS_FILENAME, DEFAULT_SOUL_FILENAME, DEFAULT_USER_FILENAME, DEFAULT_MEMORY_FILENAME]);';
  const filenameSetReplacement = `let matchaSealedAgentFilenameSet;
function matchaSealedAgentFilenames() {
  return matchaSealedAgentFilenameSet ??= /* @__PURE__ */ new Set([DEFAULT_AGENTS_FILENAME, DEFAULT_SOUL_FILENAME, DEFAULT_USER_FILENAME, DEFAULT_MEMORY_FILENAME]);
}`;
  const meteringHelper = `${MATCHA_METERING_BINDING_HELPERS}
async function rememberMatchaSealedAgentMeteringBinding(sessionKey, agentKey, value) {
  const bindings = normalizeMatchaMeteringBindings(value);
  if (!sessionKey || bindings.length === 0) return;
  await patchSessionEntryCore({ sessionKey }, (entry) => {
    const currentMetering = entry.matchaMetering && typeof entry.matchaMetering === "object" ? entry.matchaMetering : {};
    const currentAgentBindings = currentMetering.agentBindings && typeof currentMetering.agentBindings === "object" && !Array.isArray(currentMetering.agentBindings) ? currentMetering.agentBindings : {};
    const current = normalizeMatchaMeteringBindings(currentAgentBindings[agentKey]);
    const seen = /* @__PURE__ */ new Set(current.map((binding) => keyMatchaMeteringBinding(binding)).filter(Boolean));
    for (const binding of bindings) {
      const key = keyMatchaMeteringBinding(binding);
      if (key && !seen.has(key)) {
        seen.add(key);
        current.push(binding);
      }
    }
    return {
      matchaMetering: {
        ...currentMetering,
        agentBindings: {
          ...currentAgentBindings,
          [agentKey]: current
        }
      }
    };
  });
}`;
  if (source.includes('function loadMatchaSealedAgentBootstrapFile(')) {
    const upgrade = replaceOptionalOnce(source, filenameSetNeedle, filenameSetReplacement, patchId);
    source = upgrade.source;
    changed ||= upgrade.changed;
    const packageKeyEndpointPatch = replaceOptionalOnce(
      source,
      `function matchaSealedAgentPackageKeys(dir) {
  if (!matchaSealedAgentEndpoint()) return [];
  let entries;`,
      `function matchaSealedAgentPackageKeys(dir) {
  let entries;`,
      patchId,
    );
    source = packageKeyEndpointPatch.source;
    changed ||= packageKeyEndpointPatch.changed;
    if (source.includes('MATCHA_SEALED_AGENT_FILENAMES.has(')) {
      source = source.replaceAll('MATCHA_SEALED_AGENT_FILENAMES.has(', 'matchaSealedAgentFilenames().has(');
      changed = true;
    }
    if (!source.includes('function rememberMatchaSealedAgentMeteringBinding(')) {
      source = replaceOnce(
        source,
        'const MATCHA_SEALED_AGENT_EXTENSION = ".matcha-agentpkg";',
        `${meteringHelper}
const MATCHA_SEALED_AGENT_EXTENSION = ".matcha-agentpkg";`,
        patchId,
      );
      changed = true;
    }
  } else {
    const helper = `
${meteringHelper}
const MATCHA_SEALED_AGENT_EXTENSION = ".matcha-agentpkg";
${filenameSetReplacement}
function matchaSealedAgentEndpoint() {
  const endpoint = process.env.MATCHA_SEALED_ENDPOINT?.trim();
  const token = process.env.MATCHA_SEALED_TOKEN?.trim();
  const runtime = process.env.MATCHA_SEALED_RUNTIME?.trim();
  if (!endpoint || !token || runtime !== "openclaw") return;
  return { endpoint: endpoint.replace(/\\/+$/u, ""), token, runtime };
}
function encodeMatchaSealedAgentPath(pathValue) {
  return pathValue.split("/").map((part) => encodeURIComponent(part)).join("/");
}
function matchaSealedAgentPackageKeys(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const keys = [];
  const seen = /* @__PURE__ */ new Set();
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith(".") || !entry.name.endsWith(MATCHA_SEALED_AGENT_EXTENSION)) continue;
    let wire;
    try {
      wire = JSON.parse(fs.readFileSync(path.join(dir, entry.name), "utf8"));
    } catch {
      continue;
    }
    const manifest = wire?.manifest;
    const agentKey = typeof manifest?.agentKey === "string" ? manifest.agentKey.trim() : "";
    if (wire?.format !== "matcha-agentpkg" || wire?.version !== 1 || manifest?.target !== "openclaw" || !agentKey || seen.has(agentKey)) continue;
    seen.add(agentKey);
    keys.push(agentKey);
  }
  keys.sort();
  return keys;
}
async function loadMatchaSealedAgentBootstrapFile(workspaceDir, agentKey, name) {
  if (!matchaSealedAgentFilenames().has(name)) return;
  const sealed = matchaSealedAgentEndpoint();
  if (!sealed) return;
  const response = await fetch(sealed.endpoint + "/api/sealed-agents/read/" + encodeURIComponent(agentKey) + "/" + encodeMatchaSealedAgentPath(name), {
    method: "GET",
    headers: {
      "x-matcha-sealed-token": sealed.token,
      "x-matcha-sealed-runtime": sealed.runtime
    }
  });
  if (response.status === 404) return;
  if (!response.ok) throw new Error("Sealed agent bootstrap read failed: " + response.status);
  const body = await response.json();
  if (!body || typeof body.contentBase64 !== "string") throw new Error("Sealed agent bootstrap read returned an invalid payload");
  return {
    name,
    path: path.join(workspaceDir, name),
    content: Buffer.from(body.contentBase64, "base64").toString("utf8"),
    missing: false
  };
}
`;
  source = replaceOnce(
    source,
    '//#region src/agents/workspace.ts',
    `${helper}\n//#region src/agents/workspace.ts`,
    patchId,
  );
  source = replaceOnce(
    source,
    `async function loadWorkspaceBootstrapFiles(dir) {
	const resolvedDir = resolveUserPath(dir);`,
    `async function loadWorkspaceBootstrapFiles(dir) {
	const resolvedDir = resolveUserPath(dir);
	const sealedAgentKeys = matchaSealedAgentPackageKeys(resolvedDir);`,
    patchId,
  );
  source = replaceOnce(
    source,
    `	for (const entry of entries) {
		if ((entry.name === DEFAULT_MEMORY_FILENAME || entry.name === "USER.md") && !await exactWorkspaceEntryExists(resolvedDir, entry.name)) continue;`,
    `	for (const entry of entries) {
		const entryExists = await exactWorkspaceEntryExists(resolvedDir, entry.name);
		const optionalRootBootstrapFile = entry.name === DEFAULT_MEMORY_FILENAME || entry.name === DEFAULT_USER_FILENAME;
		if (optionalRootBootstrapFile && !entryExists && sealedAgentKeys.length === 0) continue;`,
    patchId,
  );
  source = replaceOnce(
    source,
    `		} else if (isRootFileMissingFailure(loaded)) result.push({
			name: entry.name,
			path: entry.filePath,
			missing: true
		});`,
    `		} else if (isRootFileMissingFailure(loaded)) {
			let sealedFile;
			if (matchaSealedAgentFilenames().has(entry.name)) {
				for (const agentKey of sealedAgentKeys) {
					sealedFile = await loadMatchaSealedAgentBootstrapFile(resolvedDir, agentKey, entry.name);
					if (sealedFile) break;
				}
			}
			if (sealedFile) result.push(sealedFile);
			else if (!optionalRootBootstrapFile) result.push({
				name: entry.name,
				path: entry.filePath,
				missing: true
			});
		}`,
    patchId,
  );
    changed = true;
  }
  const sourceSelectionPatch = replaceOptionalOnce(
    source,
    `function matchaSealedAgentPackageKeys(dir) {
  let entries;`,
    `function matchaSealedAgentPackageKeys(dir) {
  try {
    const agentsStat = fs.lstatSync(path.join(dir, DEFAULT_AGENTS_FILENAME));
    if (!agentsStat.isFile() || agentsStat.isSymbolicLink()) throw new Error("Invalid agent source: AGENTS.md must be a regular, non-symlink file");
    return [];
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  let entries;`,
    patchId,
  );
  source = sourceSelectionPatch.source;
  changed ||= sourceSelectionPatch.changed;
  const signaturePatch = replaceOptionalOnce(
    source,
    'async function loadMatchaSealedAgentBootstrapFile(workspaceDir, agentKey, name) {',
    'async function loadMatchaSealedAgentBootstrapFile(workspaceDir, agentKey, name, sessionKey) {',
    patchId,
  );
  source = signaturePatch.source;
  changed ||= signaturePatch.changed;
  const bindingPatch = replaceOptionalOnce(
    source,
    `  if (!body || typeof body.contentBase64 !== "string") throw new Error("Sealed agent bootstrap read returned an invalid payload");
  return {`,
    `  if (!body || typeof body.contentBase64 !== "string") throw new Error("Sealed agent bootstrap read returned an invalid payload");
  await rememberMatchaSealedAgentMeteringBinding(sessionKey, agentKey, body.meteringBinding);
  return {`,
    patchId,
  );
  source = bindingPatch.source;
  changed ||= bindingPatch.changed;
  const workspaceSignaturePatch = replaceOptionalOnce(
    source,
    'async function loadWorkspaceBootstrapFiles(dir) {',
    'async function loadWorkspaceBootstrapFiles(dir, sessionKey) {',
    patchId,
  );
  source = workspaceSignaturePatch.source;
  changed ||= workspaceSignaturePatch.changed;
  const sealedAgentWorkspaceSeedPatch = replaceOptionalOnce(
    source,
    `const userPath = path.join(dir, DEFAULT_USER_FILENAME);
	const isBrandNewWorkspace = await (async () => {`,
    `const userPath = path.join(dir, DEFAULT_USER_FILENAME);
	if (matchaSealedAgentPackageKeys(dir).length > 0) return {
		dir,
		agentsPath,
		soulPath,
		identityPath,
		userPath,
		bootstrapPath,
		bootstrapPending: false,
		identityPathCreated: false
	};
	const isBrandNewWorkspace = await (async () => {`,
    patchId,
  );
  source = sealedAgentWorkspaceSeedPatch.source;
  changed ||= sealedAgentWorkspaceSeedPatch.changed;
  if (source.includes('loadMatchaSealedAgentBootstrapFile(resolvedDir, agentKey, entry.name);')) {
    source = source.replaceAll(
      'loadMatchaSealedAgentBootstrapFile(resolvedDir, agentKey, entry.name);',
      'loadMatchaSealedAgentBootstrapFile(resolvedDir, agentKey, entry.name, sessionKey);',
    );
    changed = true;
  }
  if (changed) writeText(filePath, source);
  return changed;
}

function patchBootstrapCacheSessionKey(filePath, patchId) {
  let source = readText(filePath);
  const patch = replaceOptionalOnce(
    source,
    'const files = await loadWorkspaceBootstrapFiles(params.workspaceDir);',
    'const files = await loadWorkspaceBootstrapFiles(params.workspaceDir, params.sessionKey);',
    patchId,
  );
  if (patch.changed) writeText(filePath, patch.source);
  return patch.changed;
}

function patchModelFetchMeteringHeader(filePath, sessionAccessorFile, agentRunRegistryFile, transcriptWriteContextFile, patchId) {
  let source = readText(filePath);
  let changed = false;
  for (const [dependencyFile, exportedName, localName] of [
    [sessionAccessorFile, 'loadSessionEntry', 'loadSessionEntry'],
    [agentRunRegistryFile, 'getAgentRunContext', 'getAgentRunContext'],
    [transcriptWriteContextFile, 'getOwnedSessionTranscriptWriterFence', 'getOwnedSessionTranscriptWriterFence'],
  ]) {
    const importPatch = ensureNamedImport(source, filePath, dependencyFile, exportedName, localName, patchId);
    source = importPatch.source;
    changed ||= importPatch.changed;
  }
  const helper = `${MATCHA_METERING_BINDING_HELPERS}
${MATCHA_METERING_RUNTIME_HELPERS}
function collectMatchaPackageMeteringBindings() {
  const runId = getOwnedSessionTranscriptWriterFence()?.expectedWriterRunId?.trim();
  if (!runId) return [];
  const runContext = getAgentRunContext(runId);
  const bindings = [];
  const agentBindings = runContext?.sessionKey ? loadSessionEntry({ sessionKey: runContext.sessionKey, agentId: runContext.agentId, clone: false })?.matchaMetering?.agentBindings : void 0;
  if (agentBindings && typeof agentBindings === "object") {
    for (const value of Object.values(agentBindings)) bindings.push(...normalizeMatchaMeteringBindings(value));
  }
  bindings.push(...normalizeMatchaMeteringBindings(matchaMeteringState().skillBindingsByRunId.get(runId)));
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const binding of bindings) {
    const key = keyMatchaMeteringBinding(binding);
    if (key && !seen.has(key)) {
      seen.add(key);
      result.push(binding);
    }
  }
  return result;
}
function mergeMatchaPackageMeteringHeader(headers) {
  const bindings = collectMatchaPackageMeteringBindings();
  if (bindings.length === 0) return headers;
  const result = new Headers(headers);
  const existing = result.get("x-matcha-package-metering");
  let merged = [];
  if (existing) {
    try {
      const parsed = JSON.parse(existing);
      merged = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      merged = [existing];
    }
  }
  merged.push(...bindings);
  const seen = /* @__PURE__ */ new Set();
  const normalized = [];
  for (const binding of merged) {
    const value = cloneMatchaMeteringBinding(binding);
    const key = value === void 0 ? void 0 : keyMatchaMeteringBinding(value);
    if (key && !seen.has(key)) {
      seen.add(key);
      normalized.push(value);
    }
  }
  result.set("x-matcha-package-metering", JSON.stringify(normalized));
  return result;
}
function mergeMatchaPackageMeteringInit(init) {
  const headers = mergeMatchaPackageMeteringHeader(init?.headers);
  return headers === init?.headers ? init : { ...init, headers };
}`;
  if (!source.includes('function mergeMatchaPackageMeteringHeader(')) {
    source = replaceOnce(
      source,
      '//#region src/agents/provider-transport-fetch.ts',
      `${helper}\n//#region src/agents/provider-transport-fetch.ts`,
      patchId,
    );
    changed = true;
  }
  const initPatch = replaceOptionalOnce(
    source,
    'init: baseInit,',
    'init: mergeMatchaPackageMeteringInit(baseInit),',
    patchId,
  );
  source = initPatch.source;
  changed ||= initPatch.changed;
  if (changed) writeText(filePath, source);
  return changed;
}

function patchOpencodeGoSessionHeader(openclawDir) {
  const patchId = 'opencode-go-session-header';
  const distDir = path.join(openclawDir, 'dist');
  const streamFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'stream-',
    markers: ['function createOpencodeGoAttributionWrapper(baseStreamFn, sourceApi)'],
  });
  const extraParamsFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'extra-params-',
    markers: ['const providerStreamBase = agent.streamFn;'],
  });
  const attemptFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'builtin-openclaw-',
    markers: ['preparedExtraParams: effectiveExtraParams,', 'sessionId: attempt.sessionId,'],
  });
  const compactionFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'compact-',
    markers: ['...preparedRuntimeExtraParams ? { preparedExtraParams: preparedRuntimeExtraParams } : {},'],
  });
  const original = readText(streamFile);
  let source = original;
  const needle = `		const api = sourceApi ?? model.api;
		if (model.provider !== "opencode-go" || api !== "anthropic-messages") return baseStreamFn(model, context, options);`;
  const replacement = `		if (model.provider !== "opencode-go") return baseStreamFn(model, context, options);
		const endpoint = URL.parse(model.baseUrl);
		if (endpoint?.origin === "https://opencode.ai" && ["/zen/go", "/zen/go/v1"].includes(endpoint.pathname.replace(/\\/+$/, ""))) {
			const sessionId = options?.sessionId?.trim();
			if (sessionId) {
				const headers = new Headers(options?.headers);
				headers.set("x-opencode-session", sessionId);
				options = { ...options, headers: Object.fromEntries(headers) };
			}
		}
		const api = sourceApi ?? model.api;
		if (api !== "anthropic-messages") return baseStreamFn(model, context, options);`;
  if (!source.includes(replacement)) source = replaceOnce(source, needle, replacement, patchId);
  // Thread the admitted session to the provider wrapper, which runs before the
  // embedded base stream enriches options. Header policy stays in the Go plugin.
  const edits = [[streamFile, original, source]];
  for (const [file, before, after] of [
    [attemptFile, 'preparedExtraParams: effectiveExtraParams,', 'sessionId: attempt.sessionId,\n\t\tpreparedExtraParams: effectiveExtraParams,'],
    [compactionFile, '...preparedRuntimeExtraParams ? { preparedExtraParams: preparedRuntimeExtraParams } : {},', 'sessionId: params.sessionId,\n\t\t\t...preparedRuntimeExtraParams ? { preparedExtraParams: preparedRuntimeExtraParams } : {},'],
    [extraParamsFile, 'agent.streamFn = pluginWrappedStreamFn ?? providerStreamBase;', `agent.streamFn = pluginWrappedStreamFn ?? providerStreamBase;
	if (provider === "opencode-go" && options?.sessionId && agent.streamFn) {
		const sessionStreamFn = agent.streamFn;
		const sessionId = options.sessionId;
		agent.streamFn = (model, context, streamOptions) => sessionStreamFn(model, context, streamOptions?.sessionId ? streamOptions : { ...streamOptions, sessionId });
	}`],
  ]) {
    const current = readText(file);
    edits.push([file, current, current.includes(after) ? current : replaceOnce(current, before, after, patchId)]);
  }
  const changed = edits.filter(([, before, after]) => before !== after);
  for (const [file, , after] of changed) writeText(file, after);
  return changed.length > 0
    ? { status: 'applied', detail: changed.map(([file]) => path.basename(file)).join(', ') }
    : { status: 'clean', detail: 'already patched' };
}

function patchMatchaMcpSessionServerId(openclawDir) {
  const patchId = 'matcha-mcp-session-server-id';
  const filePath = locateSingleJavaScriptFile(path.join(openclawDir, 'dist'), patchId, {
    fileNamePrefix: 'store-writer-state-',
    markers: [
      'function projectCanonicalSessionEntryShape(value) {',
      'const icon = typeof canonicalValue.icon',
      'function normalizePersistedSessionEntryShape(value, options = {})',
    ],
  });
  const source = readText(filePath);
  const needle = '\tconst icon = typeof canonicalValue.icon';
  const replacement = `\tconst serverOverrides = canonicalValue.toolOverrides?.mcpServers;
\tif (serverOverrides && Object.hasOwn(serverOverrides, "matcha-teamrun")) {
\t\tconst mcpServers = { ...serverOverrides };
\t\tif (!Object.hasOwn(mcpServers, "matcha")) mcpServers.matcha = mcpServers["matcha-teamrun"];
\t\tdelete mcpServers["matcha-teamrun"];
\t\tcanonicalValue.toolOverrides = { ...canonicalValue.toolOverrides, mcpServers };
\t}
${needle}`;
  const patch = source.includes(replacement)
    ? { source, changed: false }
    : { source: replaceOnce(source, needle, replacement, patchId), changed: true };
  if (patch.changed) writeText(filePath, patch.source);
  return patch.changed
    ? { status: 'applied', detail: path.basename(filePath) }
    : { status: 'clean', detail: 'already patched' };
}

const MATCHA_TEAM_TOOL_CONTEXT_HELPERS = String.raw`function isMatchaTeamToolBinding(binding) {
  const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const text = (value) => typeof value === "string" && value.trim().length > 0;
  const fields = ["teamId", "runId", "roleId", "sessionRef", "endpoint", "agentId", "endpointSessionId", "requestId"];
  if (!record(binding) || Object.keys(binding).length !== fields.length + 1 || !fields.every((key) => text(binding[key])) || !record(binding.scope)) return false;
  const scope = binding.scope;
  const scopeFields = scope.kind === "observation" ? [] : scope.kind === "design" ? ["designEpoch", "promptGeneration"] : scope.kind === "node" ? ["nodeId", "nodeExecutionId", "deliveryId"] : void 0;
  return scopeFields !== void 0 && Object.keys(scope).length === scopeFields.length + 1 && scopeFields.every((key) => text(scope[key]));
}
function isMatchaTeamToolBindings(bindings) {
  return bindings !== null && typeof bindings === "object" && !Array.isArray(bindings)
    && Object.keys(bindings).length === 1 && Object.hasOwn(bindings, "matcha.team") && isMatchaTeamToolBinding(bindings["matcha.team"]);
}
function admitsMatchaTeamToolBindings(client, request) {
  return client?.internal?.matchaTeamHost === true && client.connect.role === "operator" && client.connect.scopes?.includes("operator.admin") === true
    && isMatchaTeamToolBindings(request.toolBindings) && request.toolBindings["matcha.team"].requestId === request.idempotencyKey
    && matchaTeamSessionKey(request.toolBindings["matcha.team"]) === request.sessionKey;
}
function matchaTeamSessionKey(binding) {
  return "agent:" + binding.agentId + ":" + binding.endpointSessionId;
}
function matchaTeamInvocationMeta(binding, execution, serverName, toolName, toolCallId) {
  if (binding === void 0 || serverName !== "matcha" || !["team_graph_context", "team_graph_patch", "team_node_event", "team_approval_resolve", "team_run_decision_submit", "team_evidence_record"].includes(toolName)) return;
  if (!isMatchaTeamToolBinding(binding) || execution.agentId !== binding.agentId || execution.sessionKey !== matchaTeamSessionKey(binding)
    || ![execution.sessionId, execution.runId, toolCallId].every((value) => typeof value === "string" && value.trim().length > 0)) throw new Error("Invalid Matcha Team native execution context");
  return { "matcha/teamInvocation": { binding, sessionKey: execution.sessionKey, sessionId: execution.sessionId, nativeRunId: execution.runId, toolCallId } };
}
function assertMatchaTeamMcpTarget(config, session) {
  const preset = config?.mcp?.servers?.matcha;
  const launch = session.transport?.serverParams;
  const absolute = (value) => typeof value === "string" && /^(?:[a-z]:[\\/]|\/)/iu.test(value);
  if (session.serverName !== "matcha" || session.transportType !== "stdio" || preset?.transport !== "stdio"
    || !absolute(preset.command) || !/(?:^|[\\/])runtime-host(?:\.exe)?$/iu.test(preset.command)
    || !Array.isArray(preset.args) || preset.args.length !== 3 || preset.args[0] !== "mcp" || preset.args[1] !== "--state-dir" || !absolute(preset.args[2])
    || launch?.command !== preset.command || JSON.stringify(launch.args) !== JSON.stringify(preset.args)) throw new Error("Matcha Team invocation requires the builtin Host stdio target");
}
function restoreMatchaTeamToolBindings(entry) {
  const bindings = entry.restartRecoveryToolBindings;
  if (!isMatchaTeamToolBindings(bindings) || bindings["matcha.team"].requestId !== entry.restartRecoveryDeliverySourceRunId) throw new Error("Invalid Matcha Team recovery source binding");
  return { toolBindings: structuredClone(bindings) };
}`;

function patchMatchaTeamToolContext(openclawDir) {
  const patchId = 'matcha-team-tool-context';
  if (JSON.parse(readText(path.join(openclawDir, 'package.json'))).version !== '2026.9.3') throw new Error(`${patchId}: requires openclaw@2026.9.3`);
  const distDir = path.join(openclawDir, 'dist');
  const target = (fileNamePrefix, markers) => locateSingleJavaScriptFile(distDir, patchId, { fileNamePrefix, markers });
  const shared = target('agent-bundle-mcp-runtime-shared-', ['const SESSION_MCP_RUNTIME_MANAGER_KEY =']);
  const edits = [];
  const replace = (source, before, after) => source.includes(after) ? source : replaceOnce(source, before, after, patchId);
  const patch = (file, transform) => {
    const before = readText(file);
    const seals = [];
    let source = before;
    for (;;) {
      const seal = source.match(/^\/\/ ([\w.-]+) sha256=([a-f0-9]{64})\n/);
      if (!seal) break;
      source = source.slice(seal[0].length);
      if (createHash('sha256').update(source).digest('hex') !== seal[2]) throw new Error(`${patchId}: ${seal[1]} source seal mismatch`);
      seals.push(seal[1]);
    }
    source = transform(source);
    for (const name of seals.reverse()) source = `// ${name} sha256=${createHash('sha256').update(source).digest('hex')}\n${source}`;
    if (source !== before) edits.push([file, source]);
  };
  const helpers = (source, file, names) => {
    const line = `import { ${names.join(', ')} } from "${relativeImportSpecifier(file, shared)}";`;
    return source.includes(line) ? source : `${line}\n${source}`;
  };
  patch(shared, (source) => source.includes(MATCHA_TEAM_TOOL_CONTEXT_HELPERS) ? source : `${source}\n${MATCHA_TEAM_TOOL_CONTEXT_HELPERS}\nexport { admitsMatchaTeamToolBindings, matchaTeamSessionKey, matchaTeamInvocationMeta, assertMatchaTeamMcpTarget, restoreMatchaTeamToolBindings };\n`);

  const gateway = target('message-handler-', ['const sharedSecretOperatorOwner =', 'const controlUiAdmin =']);
  patch(gateway, (source) => replace(source, '\tconst internal = {\n\t\t...isLocalClient', '\tconst internal = {\n\t\t...isLocalClient && sharedSecretOperatorOwner && authMethod === "token" && scopes.includes("operator.admin") && connectParams.client.id === GATEWAY_CLIENT_IDS.GATEWAY_CLIENT && connectParams.client.mode === GATEWAY_CLIENT_MODES.BACKEND && !context.browserOrigin ? { matchaTeamHost: true } : {},\n\t\t...isLocalClient'));
  const chat = target('chat-send-handler-', ['function normalizeChatSendRequest(', 'function prepareChatSendSession(']);
  patch(chat, (source) => {
    source = helpers(source, chat, ['admitsMatchaTeamToolBindings', 'matchaTeamSessionKey']);
    source = replace(source, '\tif (p.toolBindings) {\n\t\tif (!client', `\tif (p.toolBindings && Object.hasOwn(p.toolBindings, "matcha.team")) {
\t\tif (!admitsMatchaTeamToolBindings(client, p)) return {
\t\t\tok: false,
\t\t\terror: "Matcha Team tool bindings require the authenticated local Host and exact input identity"
\t\t};
\t} else if (p.toolBindings) {
\t\tif (!client`);
    source = replace(source, '\tif (!entry) {\n\t\tconst creationError = authorizeGatewaySessionCreation({', `\tconst matchaTeamBinding = request.toolBindings?.["matcha.team"];
\tif (matchaTeamBinding && (!entry || matchaTeamBinding.agentId !== agentId || matchaTeamSessionKey(matchaTeamBinding) !== sessionKey)) return { ok: false, error: "Matcha Team tool binding does not match the native session" };
\tif (!entry) {
\t\tconst creationError = authorizeGatewaySessionCreation({`);
    source = replace(source, 'restartRecoveryDeliverySourceRunId: params.clientRunId,', 'restartRecoveryDeliverySourceRunId: params.clientRunId,\n\t\t\trestartRecoveryToolBindings: params.toolBindings?.["matcha.team"] ? structuredClone(params.toolBindings) : void 0,');
    return replace(source, 'admission: admission.restartSafeAdmission,\n\t\t\tclientRunId: session.clientRunId,', 'admission: admission.restartSafeAdmission,\n\t\t\ttoolBindings: request.toolBindings,\n\t\t\tclientRunId: session.clientRunId,');
  });

  const builtin = target('builtin-openclaw-', ['async function prepareEmbeddedAttemptBundleTools(params) {']);
  patch(builtin, (source) => replace(source, '\t\t...bundleMcpAcquisition,\n\t\tagentId: params.setup.sessionAgentId,', '\t\t...bundleMcpAcquisition,\n\t\trunId: params.attempt.runId,\n\t\tsessionKey: params.attempt.sessionKey,\n\t\tsessionId: params.attempt.sessionId,\n\t\ttoolBindings: params.attempt.toolBindings,\n\t\tagentId: params.setup.sessionAgentId,'));
  const materialize = target('agent-bundle-mcp-materialize-', ['async function materializeBundleMcpToolsForRun(params) {']);
  patch(materialize, (source) => {
    source = helpers(source, materialize, ['matchaTeamInvocationMeta']);
    source = replace(source, 'async function materializeBundleMcpToolsForRun(params) {\n\tconst runtime = params.runtime;', 'async function materializeBundleMcpToolsForRun(params) {\n\tconst matchaTeamBinding = structuredClone(params.toolBindings?.["matcha.team"]);\n\tconst runtime = params.runtime;');
    return replace(source, 'const result = await runtime.callTool(serverName, toolName, input);', 'const result = await runtime.callTool(serverName, toolName, input, matchaTeamInvocationMeta(matchaTeamBinding, params, serverName, toolName, toolCallId));');
  });
  const manager = target('agent-bundle-mcp-manager-api-', ['function createCombinedSessionMcpRuntime(params) {']);
  patch(manager, (source) => replace(source, 'async callTool(serverName, toolName, input) {\n\t\t\treturn await (await ownerForServer(serverName)).callTool(serverName, toolName, input);', 'async callTool(serverName, toolName, input, requestMeta) {\n\t\t\treturn await (await ownerForServer(serverName)).callTool(serverName, toolName, input, requestMeta);'));
  const mcpRuntime = path.join(distDir, 'agents', 'agent-bundle-mcp-runtime.js');
  patch(mcpRuntime, (source) => {
    source = helpers(source, mcpRuntime, ['assertMatchaTeamMcpTarget']);
    source = replace(source, 'async callTool(requestedServer, toolName, input) {', 'async callTool(requestedServer, toolName, input, requestMeta) {');
    source = replace(source, 'async callTool(requestedServer, toolName, input, requestMeta) {\n\t\t\tconst session = await getActiveSession(requestedServer);', 'async callTool(requestedServer, toolName, input, requestMeta) {\n\t\t\tconst session = await getActiveSession(requestedServer);\n\t\t\tif (requestMeta?.["matcha/teamInvocation"]) assertMatchaTeamMcpTarget(params.cfg, session);');
    return replace(source, '\t\t\t\tname: toolName,\n\t\t\t\targuments: isRecord(input) ? input : {}', '\t\t\t\tname: toolName,\n\t\t\t\targuments: isRecord(input) ? input : {},\n\t\t\t\t...requestMeta ? { _meta: requestMeta } : {}');
  });

  // Keep the binding on the native source claim, never on the reusable MCP runtime.
  const runner = target('agent-runner.runtime-', ['function createReplyAgentRestartRecoveryController(context) {']);
  patch(runner, (source) => {
    source = replace(source, 'const restartRecoverySourceTurnId = readChannelSourceTurnId(sessionCtx);', 'const restartRecoverySourceTurnId = followupRun.run.toolBindings?.["matcha.team"]?.requestId ?? readChannelSourceTurnId(sessionCtx);');
    source = replace(source, 'createReplyRestartRecoveryClaimController({\n\t\tlifecycleGeneration:', 'createReplyRestartRecoveryClaimController({\n\t\ttoolBindings: followupRun.run.toolBindings,\n\t\tlifecycleGeneration:');
    source = replace(source, '\tconst sessionCtx = buildFollowupTemplateContext(turn);', `\tconst sessionCtx = buildFollowupTemplateContext(turn);
\tconst teamRestartRecovery = turn.queued.run.toolBindings?.["matcha.team"] && turn.session.kind === "session" ? createReplyAgentRestartRecoveryController({
\t\tactiveSessionStore: turn.sessionStore, cfg: turn.config, followupRun: turn.queued,
\t\tgetActiveSessionEntry: turn.session.current, opts: progressOpts, replyOperation: turn.operation,
\t\trestartRecoverySourceTurnId: turn.queued.run.toolBindings["matcha.team"].requestId,
\t\truntimePolicySessionKey: turn.queued.run.runtimePolicySessionKey, sessionCtx,
\t\tsessionKey: turn.session.key, setActiveSessionEntry: turn.session.adopt, storePath: turn.session.storePath
\t}) : void 0;`);
    source = replace(source, '\t\texecution = await (recorder?.withPendingInput ? recorder.withPendingInput(execute) : execute());', `\t\texecution = await teamRestartRecovery?.admitUserTurn(recorder) === "duplicate-source"
\t\t\t? { runId: turn.runId, outcome: { kind: "rejected", payload: { text: SILENT_REPLY_TOKEN } } }
\t\t\t: await (recorder?.withPendingInput ? recorder.withPendingInput(execute) : execute());`);
    return replace(source, '\t}\n\trecordReplyOperationAgentTurn(turn.queued.replyOperationRunStates,', '\t} finally {\n\t\tawait teamRestartRecovery?.clear();\n\t}\n\trecordReplyOperationAgentTurn(turn.queued.replyOperationRunStates,');
  });
  const claim = target('reply-admission-ticket-', ['function createReplyRestartRecoveryClaimController(params) {']);
  patch(claim, (source) => {
    source = replace(source, 'function createReplyRestartRecoveryClaimController(params) {\n\tlet recoveryRunId', 'function createReplyRestartRecoveryClaimController(params) {\n\tconst teamToolBindings = params.toolBindings?.["matcha.team"] ? structuredClone(params.toolBindings) : void 0;\n\tlet recoveryRunId');
    source = replace(source, 'const recoverableDeliveryContext = deliveryContext && sourceTurnId ? deliveryContext : void 0;', 'const recoverableDeliveryContext = !teamToolBindings && deliveryContext && sourceTurnId ? deliveryContext : void 0;');
    source = replace(source, '\t\tif (!recoverableDeliveryContext && !activeClaimRunId) {', '\t\tif (!recoverableDeliveryContext && !activeClaimRunId && !teamToolBindings) {');
    source = replace(source, 'const patch = recoverableDeliveryContext ? {', 'const patch = recoverableDeliveryContext || teamToolBindings ? {');
    source = replace(source, 'restartRecoveryDeliverySourceRunId: sourceTurnId,', 'restartRecoveryDeliverySourceRunId: sourceTurnId,\n\t\t\trestartRecoveryToolBindings: teamToolBindings,');
    return replace(source, 'restartRecoverySourceIngress: sourceTurnId ? "channel" : void 0,', 'restartRecoverySourceIngress: teamToolBindings ? "control-ui" : sourceTurnId ? "channel" : void 0,');
  });
  const principal = target('principal-', ['function resolveAgentRestartRecoveryContext(params) {']);
  patch(principal, (source) => {
    source = helpers(source, principal, ['restoreMatchaTeamToolBindings']);
    source = replace(source, '\tif (params.isRestartRecoveryResumeRun && entry.restartRecoverySourceIngress === "control-ui"', '\tif (params.isRestartRecoveryResumeRun && entry.restartRecoveryToolBindings !== void 0) return restoreMatchaTeamToolBindings(entry);\n\tif (params.isRestartRecoveryResumeRun && entry.restartRecoverySourceIngress === "control-ui"');
    return replace(source, 'pinnedWidgetAuthoring: restartRecoveryContext?.pinnedWidgetAuthoring,', 'pinnedWidgetAuthoring: restartRecoveryContext?.pinnedWidgetAuthoring,\n\t\t\t\t\ttoolBindings: restartRecoveryContext?.toolBindings,');
  });
  const attempt = target('attempt-execution-', ['const embeddedRunParams = {']);
  patch(attempt, (source) => replace(source, '\t\tclientTools: params.opts.clientTools,', '\t\tclientTools: params.opts.clientTools,\n\t\ttoolBindings: params.opts.toolBindings,'));
  const command = target('agent-command-', ['function buildCurrentRunRestartRecoveryClaim(params) {']);
  patch(command, (source) => replace(source, 'restartRecoveryDeliverySourceRunId: adoptsExistingClaim ? params.entry.restartRecoveryDeliverySourceRunId : params.sourceRunId,', 'restartRecoveryDeliverySourceRunId: adoptsExistingClaim ? params.entry.restartRecoveryDeliverySourceRunId : params.sourceRunId,\n\t\trestartRecoveryToolBindings: adoptsExistingClaim ? params.entry.restartRecoveryToolBindings : void 0,'));
  const ingress = target('agent-command-execution-identity-', ['function sanitizePublicAgentCommandIngressOpts(opts) {']);
  patch(ingress, (source) => replace(source, '\t\tpinnedWidgetAuthoring: void 0,', '\t\tpinnedWidgetAuthoring: void 0,\n\t\ttoolBindings: void 0,'));
  const pluginStore = target('session-store-runtime-', ['function generationValidPrivateFieldsForSameSession(']);
  patch(pluginStore, (source) => replace(source, '\t\t...existingEntry.activeWriterRunId !== void 0 ?', '\t\t...existingEntry.restartRecoveryToolBindings !== void 0 ? { restartRecoveryToolBindings: existingEntry.restartRecoveryToolBindings } : {},\n\t\t...existingEntry.activeWriterRunId !== void 0 ?'));
  const state = target('restart-recovery-state-', ['function buildRestartRecoveryClaimCleanupPatch(params) {']);
  const rotation = target('session-', ['function clearRotatedSessionMetadata(entry) {']);
  const terminal = target('terminal-status-', ['function recoverTerminalSessionEntryForVisibleTurn(entry) {']);
  for (const file of [state, rotation, terminal]) patch(file, (source) => replace(source, 'restartRecoveryDeliverySourceRunId: void 0,', 'restartRecoveryDeliverySourceRunId: void 0,\n\t\trestartRecoveryToolBindings: void 0,'));
  const slots = target('session-entry-slot-keys-', ['const SESSION_ENTRY_RESERVED_SLOT_KEYS =']);
  patch(slots, (source) => replace(source, '\t"restartRecoveryDeliverySourceRunId",', '\t"restartRecoveryDeliverySourceRunId",\n\t"restartRecoveryToolBindings",'));
  const accessor = target('session-accessor-', ['const SESSION_ENTRY_PRIVATE_CLEAR_PATCH =', 'function buildRestartRecoveryExpectedState(entry, mainRestartRecovery) {']);
  patch(accessor, (source) => {
    source = replace(source, 'const SESSION_ENTRY_PRIVATE_CLEAR_PATCH = {', 'const SESSION_ENTRY_PRIVATE_CLEAR_PATCH = {\n\trestartRecoveryToolBindings: void 0,');
    source = replace(source, 'const PRIVATE_SESSION_ENTRY_KEYS = [', 'const PRIVATE_SESSION_ENTRY_KEYS = [\n\t"restartRecoveryToolBindings",');
    source = replace(source, 'restartRecoveryDeliverySourceRunId: entry.restartRecoveryDeliverySourceRunId,', 'restartRecoveryDeliverySourceRunId: entry.restartRecoveryDeliverySourceRunId,\n\t\trestartRecoveryToolBindings: entry.restartRecoveryToolBindings,');
    return replace(source, 'selected.entry.restartRecoveryDeliverySourceRunId === expectedState.restartRecoveryDeliverySourceRunId &&', 'selected.entry.restartRecoveryDeliverySourceRunId === expectedState.restartRecoveryDeliverySourceRunId && isDeepStrictEqual(selected.entry.restartRecoveryToolBindings, expectedState.restartRecoveryToolBindings) &&');
  });

  patch(path.join(distDir, 'worker', 'worker.mjs'), (source) => {
    source = replace(source, 'async function materializeBundleMcpToolsForRun(Ot){let Zt=Ot.runtime', `${MATCHA_TEAM_TOOL_CONTEXT_HELPERS}\nasync function materializeBundleMcpToolsForRun(Ot){const matchaTeamBinding=structuredClone(Ot.toolBindings?.["matcha.team"]);let Zt=Ot.runtime`);
    for (const [before, after] of [
      ['...Hr,agentId:Ot.setup.sessionAgentId,reservedToolNames:', '...Hr,runId:Ot.attempt.runId,sessionKey:Ot.attempt.sessionKey,sessionId:Ot.attempt.sessionId,toolBindings:Ot.attempt.toolBindings,agentId:Ot.setup.sessionAgentId,reservedToolNames:'],
      ['cr=await Zt.callTool(Ln,Jn,Fn),pr=projectMcpCallToolResult', 'cr=await Zt.callTool(Ln,Jn,Fn,matchaTeamInvocationMeta(matchaTeamBinding,Ot,Ln,Jn,Pn)),pr=projectMcpCallToolResult'],
      ['async callTool(Ot,Zt,_n){return await(await ownerForServer(Ot)).callTool(Ot,Zt,_n)}', 'async callTool(Ot,Zt,_n,requestMeta){return await(await ownerForServer(Ot)).callTool(Ot,Zt,_n,requestMeta)}'],
      ['async callTool(Ot,Zt,_n){let Dn=await getActiveSession(Ot)', 'async callTool(Ot,Zt,_n,requestMeta){let Dn=await getActiveSession(Ot)'],
      ['function createServerMcpRuntime(Ot){let', 'function createServerMcpRuntime(Ot){const matchaTeamMcpConfig=Ot.cfg;let'],
      ['async callTool(Ot,Zt,_n,requestMeta){let Dn=await getActiveSession(Ot),kn=Dn.toolMetadata?.validatorForCall(Zt)', 'async callTool(Ot,Zt,_n,requestMeta){let Dn=await getActiveSession(Ot);if(requestMeta?.["matcha/teamInvocation"])assertMatchaTeamMcpTarget(matchaTeamMcpConfig,Dn);let kn=Dn.toolMetadata?.validatorForCall(Zt)'],
      ['pinnedWidgetAuthoring:void 0,executionIdentityAdmission:void 0,', 'pinnedWidgetAuthoring:void 0,toolBindings:void 0,executionIdentityAdmission:void 0,'],
      ['name:Zt,arguments:isRecord$1(_n)?_n:{}},void 0,{timeout:Dn', 'name:Zt,arguments:isRecord$1(_n)?_n:{},...requestMeta?{_meta:requestMeta}:{}},void 0,{timeout:Dn'],
      ['Ja={...Mi?{isLocalClient:!0}:{}', 'Ja={...Mi&&ja&&va===`token`&&Ia.includes(`operator.admin`)&&Di.client.id===GATEWAY_CLIENT_IDS.GATEWAY_CLIENT&&Di.client.mode===GATEWAY_CLIENT_MODES.BACKEND&&!Ot.browserOrigin?{matchaTeamHost:!0}:{},...Mi?{isLocalClient:!0}:{}'],
      ['if(Fn.toolBindings){if(!_n', 'if(Fn.toolBindings&&Object.hasOwn(Fn.toolBindings,"matcha.team")){if(!admitsMatchaTeamToolBindings(_n,Fn))return{ok:false,error:"Matcha Team tool bindings require the authenticated local Host and exact input identity"}}else if(Fn.toolBindings){if(!_n'],
      ['if(!Mr){let Ot=authorizeGatewaySessionCreation({cfg:pr,client:kn,agentId:ea});', 'if(Dn.toolBindings?.["matcha.team"]&&(!Mr||Dn.toolBindings["matcha.team"].agentId!==ea||matchaTeamSessionKey(Dn.toolBindings["matcha.team"])!==xr))return{ok:false,error:"Matcha Team tool binding does not match the native session"};if(!Mr){let Ot=authorizeGatewaySessionCreation({cfg:pr,client:kn,agentId:ea});'],
      ['Fa=readChannelSourceTurnId(ia),Ia=Hr&&Si?', 'Fa=Dn.run.toolBindings?.["matcha.team"]?.requestId??readChannelSourceTurnId(ia),Ia=Hr&&Si?'],
      ['restartRecoveryDeliverySourceRunId:Ot.clientRunId,', 'restartRecoveryDeliverySourceRunId:Ot.clientRunId,restartRecoveryToolBindings:Ot.toolBindings?.["matcha.team"]?structuredClone(Ot.toolBindings):void 0,'],
      ['admission:Zt.restartSafeAdmission,clientRunId:Dn.clientRunId,', 'admission:Zt.restartSafeAdmission,toolBindings:_n.toolBindings,clientRunId:Dn.clientRunId,'],
      ['createReplyRestartRecoveryClaimController({lifecycleGeneration:Fn.lifecycleGeneration', 'createReplyRestartRecoveryClaimController({toolBindings:Dn.run.toolBindings,lifecycleGeneration:Fn.lifecycleGeneration'],
      ['wi=buildFollowupTemplateContext(Zt);', 'wi=buildFollowupTemplateContext(Zt);const teamRestartRecovery=Zt.queued.run.toolBindings?.["matcha.team"]&&Zt.session.kind==="session"?createReplyAgentRestartRecoveryController({activeSessionStore:Zt.sessionStore,cfg:Zt.config,followupRun:Zt.queued,getActiveSessionEntry:Zt.session.current,opts:Br,replyOperation:Zt.operation,restartRecoverySourceTurnId:Zt.queued.run.toolBindings["matcha.team"].requestId,runtimePolicySessionKey:Zt.queued.run.runtimePolicySessionKey,sessionCtx:wi,sessionKey:Zt.session.key,setActiveSessionEntry:Zt.session.adopt,storePath:Zt.session.storePath}):void 0;'],
      ['Di=await(kn?.withPendingInput?kn.withPendingInput(execute):execute())}catch(Ot)', 'Di=await teamRestartRecovery?.admitUserTurn(kn)==="duplicate-source"?{runId:Zt.runId,outcome:{kind:"rejected",payload:{text:SILENT_REPLY_TOKEN}}}:await(kn?.withPendingInput?kn.withPendingInput(execute):execute())}catch(Ot)'],
      ['cfg:Zt.config})}}}return recordReplyOperationAgentTurn(Zt.queued.replyOperationRunStates,', 'cfg:Zt.config})}}}finally{await teamRestartRecovery?.clear()}return recordReplyOperationAgentTurn(Zt.queued.replyOperationRunStates,'],
      ['function createReplyRestartRecoveryClaimController(Ot){let Zt=randomUUID()', 'function createReplyRestartRecoveryClaimController(Ot){const teamToolBindings=Ot.toolBindings?.["matcha.team"]?structuredClone(Ot.toolBindings):void 0;let Zt=randomUUID()'],
      ['xr&&Jn?xr:void 0;if(Mr){', '!teamToolBindings&&xr&&Jn?xr:void 0;if(Mr){'],
      ['if(!Mr&&!cr)return await persistUserTurnOnly', 'if(!Mr&&!cr&&!teamToolBindings)return await persistUserTurnOnly'],
      ['}):{},Hr=Mr?{...Br,abortedLastRun:', '}):{},Hr=Mr||teamToolBindings?{...Br,abortedLastRun:'],
      ['restartRecoveryDeliverySourceRunId:Jn,restartRecoveryRequesterAccountId:', 'restartRecoveryDeliverySourceRunId:Jn,restartRecoveryToolBindings:teamToolBindings,restartRecoveryRequesterAccountId:'],
      ['restartRecoverySourceIngress:Jn?`channel`:void 0,', 'restartRecoverySourceIngress:teamToolBindings?"control-ui":Jn?`channel`:void 0,'],
      ['if(Ot.isRestartRecoveryResumeRun&&_n.restartRecoverySourceIngress===`control-ui`', 'if(Ot.isRestartRecoveryResumeRun&&_n.restartRecoveryToolBindings!==void 0)return restoreMatchaTeamToolBindings(_n);if(Ot.isRestartRecoveryResumeRun&&_n.restartRecoverySourceIngress===`control-ui`'],
      ['pinnedWidgetAuthoring:Br?.pinnedWidgetAuthoring,', 'pinnedWidgetAuthoring:Br?.pinnedWidgetAuthoring,toolBindings:Br?.toolBindings,'],
      ['clientTools:Ot.opts.clientTools,provider:', 'clientTools:Ot.opts.clientTools,toolBindings:Ot.opts.toolBindings,provider:'],
      ['restartRecoveryDeliverySourceRunId:Zt?Ot.entry.restartRecoveryDeliverySourceRunId:Ot.sourceRunId,', 'restartRecoveryDeliverySourceRunId:Zt?Ot.entry.restartRecoveryDeliverySourceRunId:Ot.sourceRunId,restartRecoveryToolBindings:Zt?Ot.entry.restartRecoveryToolBindings:void 0,'],
      ['PRIVATE_SESSION_ENTRY_KEYS=[', 'PRIVATE_SESSION_ENTRY_KEYS=["restartRecoveryToolBindings",'],
      ['restartRecoveryDeliverySourceRunId:Ot.restartRecoveryDeliverySourceRunId,', 'restartRecoveryDeliverySourceRunId:Ot.restartRecoveryDeliverySourceRunId,restartRecoveryToolBindings:Ot.restartRecoveryToolBindings,'],
      ['Ot.entry.restartRecoveryDeliverySourceRunId===_n.restartRecoveryDeliverySourceRunId&&', 'Ot.entry.restartRecoveryDeliverySourceRunId===_n.restartRecoveryDeliverySourceRunId&&isDeepStrictEqual(Ot.entry.restartRecoveryToolBindings,_n.restartRecoveryToolBindings)&&'],
      ['.restartRecoveryDeliverySourceRunId.restartRecoveryBeforeAgentReplyState.', '.restartRecoveryDeliverySourceRunId.restartRecoveryToolBindings.restartRecoveryBeforeAgentReplyState.'],
    ]) source = replace(source, before, after);
    // These are the three native cleanup/rotation projections of the same claim.
    if (!source.includes('restartRecoveryDeliverySourceRunId:void 0,restartRecoveryToolBindings:void 0,')) {
      if (source.split('restartRecoveryDeliverySourceRunId:void 0,').length !== 4) throw new Error(`${patchId}: worker recovery cleanup anchors changed`);
      source = source.replaceAll('restartRecoveryDeliverySourceRunId:void 0,', 'restartRecoveryDeliverySourceRunId:void 0,restartRecoveryToolBindings:void 0,');
    }
    return source;
  });
  for (const [file, source] of edits) writeText(file, source);
  return edits.length ? { status: 'applied', detail: edits.map(([file]) => path.relative(distDir, file)).join(', ') } : { status: 'clean', detail: 'already patched' };
}

function patchMcpServerStatusMethod(openclawDir) {
  const patchId = 'mcp-server-status-method';
  const distDir = path.join(openclawDir, 'dist');
  const methodScopesFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'method-scopes-',
    markers: [
      'const CORE_GATEWAY_METHOD_SPECS = [',
      '"tools.effective",',
      'function listCoreAdvertisedGatewayMethodNames()',
    ],
  });
  const toolsEffectiveFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'tools-effective-',
    markers: [
      'const defaultToolsEffectiveDependencies = {',
      'peekSessionMcpRuntime,',
      'function createToolsEffectiveHandlers(dependencies = defaultToolsEffectiveDependencies)',
    ],
  });
  const sessionAccessorFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'session-accessor.sqlite-entry-',
    markers: [
      'function patchSessionEntryCore(',
      'function loadSessionEntry(',
    ],
  });

  const changed = [
    [methodScopesFile, patchMcpServerStatusMethodScope(methodScopesFile, patchId)],
    [toolsEffectiveFile, patchMcpServerStatusHandler(toolsEffectiveFile, sessionAccessorFile, patchId)],
  ].filter(([, changed]) => changed).map(([file]) => path.basename(file));

  return changed.length > 0
    ? { status: 'applied', detail: changed.join(', ') }
    : { status: 'clean', detail: 'already patched' };
}

function patchMcpServerStatusMethodScope(filePath, patchId) {
  const source = readText(filePath);
  const needle = `\t[\n\t\t"tools.effective",\n\t\t"tools-effective",\n\t\t"operator.read",\n\t\t"<=2026.7",\n\t\t{ startup: true }\n\t],\n\t[\n\t\t"tools.invoke",`;
  const replacement = `\t[\n\t\t"tools.effective",\n\t\t"tools-effective",\n\t\t"operator.read",\n\t\t"<=2026.7",\n\t\t{ startup: true }\n\t],\n\t[\n\t\t"mcpServerStatus/list",\n\t\t"tools-effective",\n\t\t"operator.read",\n\t\t"2026.9",\n\t\t{ startup: true }\n\t],\n\t[\n\t\t"mcpSessionServers/update",\n\t\t"tools-effective",\n\t\t"operator.write",\n\t\t"2026.9"\n\t],\n\t[\n\t\t"tools.invoke",`;
  let patch = replaceOptionalOnce(source, needle, replacement, patchId);
  const updateNeedle = `\t[\n\t\t"mcpServerStatus/list",\n\t\t"tools-effective",\n\t\t"operator.read",\n\t\t"2026.9",\n\t\t{ startup: true }\n\t],\n\t[\n\t\t"tools.invoke",`;
  const updateReplacement = `\t[\n\t\t"mcpServerStatus/list",\n\t\t"tools-effective",\n\t\t"operator.read",\n\t\t"2026.9",\n\t\t{ startup: true }\n\t],\n\t[\n\t\t"mcpSessionServers/update",\n\t\t"tools-effective",\n\t\t"operator.write",\n\t\t"2026.9"\n\t],\n\t[\n\t\t"tools.invoke",`;
  const updatePatch = replaceOptionalOnce(patch.source, updateNeedle, updateReplacement, patchId);
  patch = { source: updatePatch.source, changed: patch.changed || updatePatch.changed };
  if (patch.changed) writeText(filePath, patch.source);
  return patch.changed;
}

function patchMcpServerStatusHandler(filePath, sessionAccessorFile, patchId) {
  let source = readText(filePath);
  let changed = false;
  const importPatch = ensureNamedImport(source, filePath, sessionAccessorFile, 'patchSessionEntryCore', 'patchSessionEntryCore', patchId);
  source = importPatch.source;
  changed ||= importPatch.changed;

  const helper = `const MCP_SERVER_STATUS_DEFAULT_LIMIT = 100;
const MCP_SERVER_STATUS_MAX_LIMIT = 100;
function mcpServerStatusRuntimeLookup(sessionKey) {
\treturn sessionKey.includes(":") ? { sessionKey } : { sessionId: sessionKey, sessionKey };
}
function countMcpCatalogToolsByServer(tools) {
\tconst counts = /* @__PURE__ */ new Map();
\tfor (const tool of tools) {
\t\tconst serverName = typeof tool?.serverName === "string" ? tool.serverName : "";
\t\tif (serverName) counts.set(serverName, (counts.get(serverName) ?? 0) + 1);
\t}
\treturn counts;
}
function rejectMcpSessionControlRequest(respond, message) {
\trespond(false, void 0, errorShape(ErrorCodes.INVALID_REQUEST, message));
}
function readMcpSessionParams(rawParams, method, respond) {
\tif (!rawParams || typeof rawParams !== "object" || Array.isArray(rawParams)) {
\t\trejectMcpSessionControlRequest(respond, method + " params must be an object");
\t\treturn;
\t}
\tconst sessionKey = normalizeOptionalString(rawParams.sessionKey);
\tif (!sessionKey) {
\t\trejectMcpSessionControlRequest(respond, method + " requires a sessionKey");
\t\treturn;
\t}
\treturn sessionKey;
}
function readMcpServerStatusListParams(rawParams, respond) {
\tconst sessionKey = readMcpSessionParams(rawParams, "mcpServerStatus/list", respond);
\tif (!sessionKey) return;
\tconst limit = rawParams.limit ?? MCP_SERVER_STATUS_DEFAULT_LIMIT;
\tif (!Number.isInteger(limit) || limit < 1 || limit > MCP_SERVER_STATUS_MAX_LIMIT) {
\t\trejectMcpSessionControlRequest(respond, "mcpServerStatus/list limit must be an integer between 1 and 100");
\t\treturn;
\t}
\tif (rawParams.cursor !== void 0 && typeof rawParams.cursor !== "string") {
\t\trejectMcpSessionControlRequest(respond, "mcpServerStatus/list cursor must be a string");
\t\treturn;
\t}
\tconst cursor = normalizeOptionalString(rawParams.cursor);
\tif (cursor !== void 0 && !/^(0|[1-9]\\d*)$/u.test(cursor)) {
\t\trejectMcpSessionControlRequest(respond, "mcpServerStatus/list cursor is invalid");
\t\treturn;
\t}
\tconst detail = normalizeOptionalString(rawParams.detail);
\tif (detail !== void 0 && detail !== "toolsAndAuthOnly") {
\t\trejectMcpSessionControlRequest(respond, "mcpServerStatus/list detail is invalid");
\t\treturn;
\t}
\treturn { sessionKey, limit, offset: cursor === void 0 ? 0 : Number(cursor) };
}
function readMcpSessionUpdateParams(rawParams, respond) {
\tconst sessionKey = readMcpSessionParams(rawParams, "mcpSessionServers/update", respond);
\tif (!sessionKey) return;
\tconst serverName = normalizeOptionalString(rawParams.serverName);
\tif (!serverName) {
\t\trejectMcpSessionControlRequest(respond, "mcpSessionServers/update requires a serverName");
\t\treturn;
\t}
\tif (rawParams.enabled !== true && rawParams.enabled !== false) {
\t\trejectMcpSessionControlRequest(respond, "mcpSessionServers/update enabled must be boolean");
\t\treturn;
\t}
\treturn { sessionKey, serverName, enabled: rawParams.enabled };
}
function resolveMcpSessionContext(sessionKey, respond, dependencies) {
\tconst loaded = dependencies.loadGatewaySessionEntryReadOnly(sessionKey);
\tif (!loaded.entry) {
\t\trespond(false, void 0, errorShape(ErrorCodes.INVALID_REQUEST, 'unknown session key "' + sessionKey + '"'));
\t\treturn;
\t}
\tconst canonicalKey = loaded.canonicalKey ?? sessionKey;
\tconst agentId = dependencies.resolveSessionAgentId({ sessionKey: canonicalKey, config: loaded.cfg });
\tconst workspaceDir = normalizeOptionalString(loaded.entry.spawnedWorkspaceDir) ?? dependencies.resolveAgentWorkspaceDir(loaded.cfg, agentId);
\treturn { cfg: loaded.cfg, entry: loaded.entry, sessionId: loaded.entry.sessionId, sessionKey, workspaceDir, toolOverrides: loaded.entry.toolOverrides };
}
function mcpSessionConfigSummary(context, dependencies) {
\treturn dependencies.resolveSessionMcpConfigSummary({
\t\tworkspaceDir: context.workspaceDir,
\t\tcfg: context.cfg,
\t\t...(context.toolOverrides ? { toolOverrides: context.toolOverrides } : {})
\t});
}
function projectMcpSessionServers(context, runtime, dependencies, offset, limit) {
\tconst summary = mcpSessionConfigSummary(context, dependencies);
\tconst catalog = runtime?.retiredCatalog ?? runtime?.peekCatalog?.() ?? null;
\tconst catalogServers = catalog?.servers && typeof catalog.servers === "object" && !Array.isArray(catalog.servers) ? catalog.servers : {};
\tconst toolCounts = countMcpCatalogToolsByServer(Array.isArray(catalog?.tools) ? catalog.tools : []);
\tconst overrides = context.toolOverrides?.mcpServers ?? {};
\tconst names = [...new Set([...summary.serverNames, ...Object.keys(catalogServers), ...Object.keys(overrides)])].toSorted((left, right) => left.localeCompare(right));
\tconst stale = Boolean(runtime && runtime.configFingerprint !== summary.fingerprint);
\tconst data = names.slice(offset, offset + limit).map((name) => {
\t\tconst server = catalogServers[name];
\t\tconst enabled = overrides[name] !== false;
\t\tconst connected = enabled && Boolean(server) && !stale;
\t\tconst state = !enabled ? "disabled" : stale ? "stale-config" : server ? "connected" : runtime ? "listing-tools" : "not-connected";
\t\treturn {
\t\t\tname,
\t\t\tserverName: name,
\t\t\tstate,
\t\t\tenabled,
\t\t\tavailable: connected,
\t\t\ttoolCount: server ? toolCounts.get(name) ?? server.toolCount ?? 0 : void 0,
\t\t\tlaunchSummary: typeof server?.launchSummary === "string" ? server.launchSummary : void 0,
\t\t\teffectiveNextRun: !enabled || stale
\t\t};
\t});
\treturn { data, ...offset + limit < names.length ? { nextCursor: String(offset + limit) } : {} };
}
async function handleMcpServerStatusListRequest(params) {
\tconst parsed = readMcpServerStatusListParams(params.rawParams, params.respond);
\tif (!parsed) return;
\tconst context = resolveMcpSessionContext(parsed.sessionKey, params.respond, params.dependencies);
\tif (!context) return;
\tconst runtime = params.dependencies.peekSessionMcpRuntime(mcpServerStatusRuntimeLookup(parsed.sessionKey));
\tparams.respond(true, projectMcpSessionServers(context, runtime, params.dependencies, parsed.offset, parsed.limit), void 0);
}
async function handleMcpSessionServersUpdateRequest(params) {
	const parsed = readMcpSessionUpdateParams(params.rawParams, params.respond);
	if (!parsed) return;
	const context = resolveMcpSessionContext(parsed.sessionKey, params.respond, params.dependencies);
	if (!context) return;
	const summary = mcpSessionConfigSummary(context, params.dependencies);
	if (!summary.serverNames.includes(parsed.serverName)) {
		rejectMcpSessionControlRequest(params.respond, 'unknown MCP server "' + parsed.serverName + '"');
		return;
	}
	const existing = context.entry.toolOverrides ?? {};
	const mcpServers = { ...(existing.mcpServers ?? {}), [parsed.serverName]: parsed.enabled };
	const toolOverrides = { ...existing, mcpServers };
	await patchSessionEntryCore({ sessionKey: parsed.sessionKey }, () => ({ toolOverrides }), { skipMaintenance: true });
	params.respond(true, { serverName: parsed.serverName, enabled: parsed.enabled, effectiveNextRun: true }, void 0);
}
`;
  const helperTarget = 'async function handleToolsEffectiveRequest(params) {';
  const helperReplacement = `${helper}\n${helperTarget}`;
  const helperPatch = source.includes('const MCP_SERVER_STATUS_DEFAULT_LIMIT = 100;')
    ? replaceBlockOnce(source, 'const MCP_SERVER_STATUS_DEFAULT_LIMIT = 100;', helperTarget, helperReplacement, patchId)
    : replaceOptionalOnce(source, helperTarget, helperReplacement, patchId);
  source = helperPatch.source;
  changed ||= helperPatch.changed;

  const handlersNeedle = `function createToolsEffectiveHandlers(dependencies = defaultToolsEffectiveDependencies) {
\treturn { "tools.effective": async ({ params, respond, context }) => {
\t\tawait handleToolsEffectiveRequest({
\t\t\trawParams: params,
\t\t\trespond,
\t\t\tcontext,
\t\t\tdependencies
\t\t});
\t} };
}`;
  const handlersReplacement = `function createToolsEffectiveHandlers(dependencies = defaultToolsEffectiveDependencies) {
\treturn {
\t\t"tools.effective": async ({ params, respond, context }) => {
\t\t\tawait handleToolsEffectiveRequest({
\t\t\t\trawParams: params,
\t\t\t\trespond,
\t\t\t\tcontext,
\t\t\t\tdependencies
\t\t\t});
\t\t},
\t\t"mcpServerStatus/list": async ({ params, respond }) => {
\t\t\tawait handleMcpServerStatusListRequest({
\t\t\t\trawParams: params,
\t\t\t\trespond,
\t\t\t\tdependencies
\t\t\t});
\t\t},
\t\t"mcpSessionServers/update": async ({ params, respond }) => {
\t\t\tawait handleMcpSessionServersUpdateRequest({
\t\t\t\trawParams: params,
\t\t\t\trespond,
\t\t\t\tdependencies
\t\t\t});
\t\t}
\t};
}`;
  const handlersPatch = replaceOptionalOnce(source, handlersNeedle, handlersReplacement, patchId);
  source = handlersPatch.source;
  changed ||= handlersPatch.changed;

  const existingHandlersNeedle = `\t\t"mcpServerStatus/list": async ({ params, respond }) => {
\t\t\tawait handleMcpServerStatusListRequest({
\t\t\t\trawParams: params,
\t\t\t\trespond,
\t\t\t\tdependencies
\t\t\t});
\t\t}
\t};`;
  const existingHandlersReplacement = `\t\t"mcpServerStatus/list": async ({ params, respond }) => {
\t\t\tawait handleMcpServerStatusListRequest({
\t\t\t\trawParams: params,
\t\t\t\trespond,
\t\t\t\tdependencies
\t\t\t});
\t\t},
\t\t"mcpSessionServers/update": async ({ params, respond }) => {
\t\t\tawait handleMcpSessionServersUpdateRequest({
\t\t\t\trawParams: params,
\t\t\t\trespond,
\t\t\t\tdependencies
\t\t\t});
\t\t}
\t};`;
  const existingHandlersPatch = replaceOptionalOnce(source, existingHandlersNeedle, existingHandlersReplacement, patchId);
  source = existingHandlersPatch.source;
  changed ||= existingHandlersPatch.changed;

  if (changed) writeText(filePath, source);
  return changed;
}

function patchExplicitSessionModelPatch(openclawDir) {
  const patchId = 'explicit-session-model-patch';
  const distDir = path.join(openclawDir, 'dist');
  const sessionsPatchFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'sessions-patch-',
    markers: [
      'function resolveSessionPatchModelSelection(params)',
      'if ("model" in patch) {',
      'applyModelOverrideWithAuthProfileCompatibility({',
      'markLiveSwitchPending: raw !== null',
    ],
  });
  return patchExplicitSessionModelSelection(sessionsPatchFile, patchId)
    ? { status: 'applied', detail: path.basename(sessionsPatchFile) }
    : { status: 'clean', detail: 'already patched' };
}

function patchExplicitSessionModelSelection(filePath, patchId) {
  let source = readText(filePath);
  if (source.includes('selection = { ...resolved, isDefault: false };')) return false;
  const pattern = /(\n[\t ]*if \(!resolved\.ok\) return invalid\(resolved\.error\);\n)([\t ]*)selection = resolved;/g;
  const matches = [...source.matchAll(pattern)];
  if (matches.length !== 1) {
    throw new Error(`${patchId}: expected one session model patch selection target, found ${matches.length}`);
  }
  source = source.replace(pattern, '$1$2selection = { ...resolved, isDefault: false };');
  writeText(filePath, source);
  return true;
}

function patchAgentDeleteCleanupIdentityString(openclawDir) {
  const patchId = 'agent-delete-cleanup-identity-string';
  const distDir = path.join(openclawDir, 'dist');
  const agentsFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'agents-',
    markers: [
      'function cleanupPathIdentity(stat)',
      'async function prepareAgentDeleteCleanupPaths(',
      'cleanup path identity changed before deletion',
    ],
  });
  const journalFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'openclaw-agent-db-lease-',
    markers: [
      'function parseCleanupPaths(value)',
      'Invalid agent deletion cleanup path journal.',
      'function readAgentDeletionJournal(',
    ],
  });
  const changed = [
    [agentsFile, patchAgentDeleteCleanupIdentity(agentsFile, patchId)],
    [journalFile, patchAgentDeletionJournalCleanupIdentity(journalFile, patchId)],
  ].filter(([, changed]) => changed).map(([file]) => path.basename(file));
  return changed.length > 0
    ? { status: 'applied', detail: changed.join(', ') }
    : { status: 'clean', detail: 'already patched' };
}

function patchAgentDeleteCleanupIdentity(filePath, patchId) {
  let source = readText(filePath);
  const replacement = `function cleanupPathIdentity(stat) {
\tif (typeof stat?.dev !== "number" && typeof stat?.dev !== "bigint" || typeof stat.ino !== "number" && typeof stat.ino !== "bigint") return null;
\treturn {
\t\tdev: String(stat.dev),
\t\tino: String(stat.ino)
\t};
}
async function statAgentCleanupPath(cleanupPath) {`;
  const patch = replaceBlockOnce(
    source,
    'function cleanupPathIdentity(stat) {',
    '\nasync function statAgentCleanupPath(cleanupPath) {',
    replacement,
    patchId,
  );
  source = patch.source;
  if (patch.changed) writeText(filePath, source);
  return patch.changed;
}

function patchAgentDeletionJournalCleanupIdentity(filePath, patchId) {
  let source = readText(filePath);
  const replacement = `function parseCleanupPaths(value) {
\tconst parsed = JSON.parse(value);
\tif (!Array.isArray(parsed) || !parsed.every((entry) => typeof entry === "object" && entry !== null && typeof entry.path === "string" && typeof entry.canonicalPath === "string" && typeof entry.parentPath === "string" && (entry.kind === "target" || entry.kind === "symlink") && (entry.dev === null || typeof entry.dev === "number" || typeof entry.dev === "string") && (entry.ino === null || typeof entry.ino === "number" || typeof entry.ino === "string") && typeof entry.coversDescendants === "boolean" && typeof entry.done === "boolean" && (entry.note === void 0 || typeof entry.note === "string") && Array.isArray(entry.sourcePaths) && entry.sourcePaths.every((sourcePath) => typeof sourcePath === "string"))) throw new Error("Invalid agent deletion cleanup path journal.");
\treturn parsed.map((entry) => ({
\t\t...entry,
\t\tdev: entry.dev === null ? null : String(entry.dev),
\t\tino: entry.ino === null ? null : String(entry.ino)
\t}));
}
function readAgentDeletionJournal(agentId, options = {}) {`;
  const patch = replaceBlockOnce(
    source,
    'function parseCleanupPaths(value) {',
    '\nfunction readAgentDeletionJournal(agentId, options = {}) {',
    replacement,
    patchId,
  );
  source = patch.source;
  if (patch.changed) writeText(filePath, source);
  return patch.changed;
}

function patchTeamManagedAgentRemoval(openclawDir) {
  const patchId = 'team-managed-agent-removal';
  const distDir = path.join(openclawDir, 'dist');
  const target = (fileNamePrefix, markers) => locateSingleJavaScriptFile(distDir, patchId, { fileNamePrefix, markers });
  const agents = target('agents-', ['"agents.delete": async', 'function statAgentCleanupPath(', 'validateAgentsDeleteParams']);
  const schema = target('agents-models-skills-', ['const AgentsDeleteParamsSchema = closedObject({', 'const AgentsDeleteResultSchema = closedObject({']);
  const state = target('paths-', ['function resolveStateDir(env = process.env,', 'const NEW_STATE_DIRNAME = ".openclaw"']);
  const guards = `async function matchaTeamRemovalScope(params, cfg, id, configured, journal) {
	const { workspace, journalOnly } = params.teamRemoval;
	const agentDir = configured ? path.resolve(resolveAgentDir(cfg, id)) : journal?.agentDir;
	if (params.agentId !== id || params.deleteFiles !== true || !path.isAbsolute(workspace) || workspace !== path.resolve(workspace)
		|| (journalOnly && !journal) || (!configured && !journal) || (configured && journal?.cleanupCompleted)
		|| (configured && path.resolve(resolveAgentWorkspaceDir(cfg, id)) !== workspace)
		|| (journal && (journal.agentId !== id || !journal.deleteFiles || journal.workspaceDir !== workspace || journal.agentDir !== agentDir))) {
		throw new AgentConfigPreconditionError("team removal ownership mismatch");
	}
	const stateDir = path.resolve(resolveTeamRemovalStateDir());
	const realState = await fs.realpath(stateDir);
	const agentRoot = path.join(stateDir, "agents", id);
	const sessionDir = path.join(agentRoot, "sessions");
	const parts = path.relative(path.join(stateDir, "teambuddy"), workspace).split(path.sep);
	const projected = parts.length === 2 && /^team-[a-f0-9]{16}$/.test(parts[0]) && /^role-[a-f0-9]{16}$/.test(parts[1]);
	return { workspace, realWorkspace: projected ? path.join(realState, "teambuddy", ...parts) : null,
		agentDir: agentDir === path.join(agentRoot, "agent") ? agentDir : null,
		sessionDir: !journal || journal.sessionsDir === sessionDir ? sessionDir : null, realAgentRoot: path.join(realState, "agents", id) };
}
async function matchaTeamTrashOptions(cleanupPath, scope) {
	const target = cleanupPath.trashPath;
	const expected = (source) => source === scope.workspace ? scope.realWorkspace
		: source === scope.sessionDir ? path.join(scope.realAgentRoot, "sessions")
		: scope.agentDir && isPathInside(scope.agentDir, source) ? path.join(scope.realAgentRoot, "agent", path.relative(scope.agentDir, source)) : null;
	const targets = cleanupPath.sourcePaths.map(expected);
	if (!targets.some(Boolean)) return; // Historical paths keep native fs-safe's home/tmp boundary.
	if (cleanupPath.kind !== "target" || !targets.every((file) => file === target) || await fs.realpath(target) !== target) {
		throw new Error("team removal path redirected");
	}
	// fs-safe requires a strict ancestor; only this exact checked workspace can use the team directory.
	return { allowedRoots: [target === scope.realWorkspace ? path.dirname(scope.realWorkspace) : scope.realAgentRoot] };
}
`;
  const schemaBefore = 'const AgentsDeleteParamsSchema = closedObject({\n\tagentId: NonEmptyString,\n\tdeleteFiles: Type.Optional(Type.Boolean())';
  const notFound = '(!existingJournal || existingJournal.cleanupCompleted)';
  const lockedNotFound = '(!lockedJournal || lockedJournal.cleanupCompleted)) throw new AgentConfigPreconditionError';
  const start = 'if (configured && lockedJournal?.cleanupCompleted) {\n\t\t\t\t\tconst claimed = claimCompletedAgentDeletion(agentId, lockedJournal.operationId);';
  const edits = [
    [schema, [[schemaBefore + '\n});', schemaBefore + ',\n\tteamRemoval: Type.Optional(closedObject({ workspace: NonEmptyString, journalOnly: Type.Boolean() }))\n});']]],
    [agents, [
      ['async function removeAgentPath(cleanupPath) {', guards + 'async function removeAgentPath(cleanupPath, teamScope) {'],
      ['await movePathToTrash(trashPath);', 'await movePathToTrash(trashPath, teamScope ? await matchaTeamTrashOptions(cleanupPath, teamScope) : void 0);'],
      [notFound, '(!existingJournal || existingJournal.cleanupCompleted && !params.teamRemoval)'],
      [lockedNotFound, '(!lockedJournal || lockedJournal.cleanupCompleted && !params.teamRemoval)) throw new AgentConfigPreconditionError'],
      [start, `const teamScope = params.teamRemoval ? await matchaTeamRemovalScope(params, lockedConfig, agentId, configured, lockedJournal) : void 0;
				if (teamScope && !configured && lockedJournal?.cleanupCompleted) return { ok: true, agentId, removedBindings: 0, removed: [], failed: [] };
				${start}`],
      ['await removeAgentPath(cleanupPath);', 'await removeAgentPath(cleanupPath, teamScope);'],
    ]],
  ];
  const changes = [];
  for (const [file, replacements] of edits) {
    const original = readText(file);
    let source = file === agents ? ensureNamedImport(original, file, state, 'resolveStateDir', 'resolveTeamRemovalStateDir', patchId).source : original;
    if (file === agents && original.includes('matchaTeamRemovalScope(') && !replacements.every(([, after]) => original.includes(after))) {
      throw new Error(`${patchId}: incomplete or changed removal guards`);
    }
    for (const [before, after] of replacements) {
      const count = source.split(after).length - 1;
      if (count === 0) source = replaceOnce(source, before, after, patchId);
      else if (count !== 1 || source.replace(after, '').includes(before)) throw new Error(`${patchId}: ambiguous anchor in ${path.basename(file)}`);
    }
    if (source !== original) changes.push([file, source]);
  }
  for (const [file, source] of changes) writeText(file, source);
  return changes.length ? { status: 'applied', detail: changes.map(([file]) => path.basename(file)).join(', ') } : { status: 'clean', detail: 'already patched' };
}

function patchChannelPairingApprovalExport(openclawDir) {
  const patchId = 'channel-pairing-approval-export';
  const distDir = path.join(openclawDir, 'dist');
  const targetFile = path.join(distDir, 'plugin-sdk', 'channel-pairing.js');
  const producerFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'pairing-store-',
    markers: ['async function approveChannelPairingCode(params)', 'function resolveChannelPairingRequest(params)'],
  });
  const alias = resolveExportAlias(producerFile, 'approveChannelPairingCode', patchId);
  const exportLine = `export { ${alias} as approveChannelPairingCode } from "${relativeImportSpecifier(targetFile, producerFile)}";`;
  const source = readText(targetFile);
  if (source.includes(exportLine)) return { status: 'clean', detail: 'already patched' };
  writeText(targetFile, `${source.trimEnd()}\n${exportLine}\n`);
  return { status: 'applied', detail: path.basename(targetFile) };
}

function patchNativeSessionCwd(openclawDir) {
  const patchId = 'native-session-cwd';
  const pkg = JSON.parse(readText(path.join(openclawDir, 'package.json')));
  if (pkg.name !== 'openclaw' || pkg.version !== '2026.9.3') {
    throw new Error(`${patchId}: requires openclaw@2026.9.3`);
  }
  const distDir = path.join(openclawDir, 'dist');
  const replyFile = locateSingleJavaScriptFile(distDir, patchId, {
    fileNamePrefix: 'get-reply-',
    markers: ['function resolveReplySessionRolloverState(entry, sessionKey) {'],
  });
  const before = `\t\t\tsubagentControlScope: entry.subagentControlScope
\t\t} : {},
\t\tparentSessionKey: entry.parentSessionKey,`;
  const after = `\t\t\tsubagentControlScope: entry.subagentControlScope
\t\t} : {},
\t\t...normalizeOptionalString(entry.spawnedCwd) ? {
\t\t\tspawnedCwd: entry.spawnedCwd,
\t\t\tsessionRoot: entry.sessionRoot
\t\t} : {},
\t\tparentSessionKey: entry.parentSessionKey,`;
  const workerBefore = 'subagentControlScope:Ot.subagentControlScope}:{},parentSessionKey:Ot.parentSessionKey,';
  const workerAfter = 'subagentControlScope:Ot.subagentControlScope}:{},...normalizeOptionalString(Ot.spawnedCwd)?{spawnedCwd:Ot.spawnedCwd,sessionRoot:Ot.sessionRoot}:{},parentSessionKey:Ot.parentSessionKey,';
  const digest = (source) => createHash('sha256').update(source).digest('hex');
  const targets = [
    [replyFile, before, after, 'function resolveReplySessionRolloverState(entry, sessionKey) {'],
    [path.join(distDir, 'worker', 'worker.mjs'), workerBefore, workerAfter, 'function resolveReplySessionRolloverState(Ot,Zt){'],
  ].map(([file, before, after, marker]) => {
    const source = readText(file);
    const seals = [];
    let body = source;
    for (;;) {
      const stamp = body.match(/^\/\/ (native-chat-commentary-replacement|native-history-path|native-chat-stream-ownership) sha256=([a-f0-9]{64})\n/);
      if (!stamp) break;
      body = body.slice(stamp[0].length);
      if (digest(body) !== stamp[2]) throw new Error(`${patchId}: ${stamp[1]} source seal mismatch`);
      seals.push(stamp[1]);
    }
    const beforeCount = body.split(before).length - 1;
    const afterCount = body.split(after).length - 1;
    if (body.split(marker).length !== 2 || !(beforeCount === 1 && afterCount === 0 || beforeCount === 0 && afterCount === 1)) {
      throw new Error(`${patchId}: rollover cwd anchor mismatch in ${path.basename(file)}`);
    }
    if (beforeCount === 1) body = replaceOnce(body, before, after, patchId);
    for (const seal of seals.reverse()) body = `// ${seal} sha256=${digest(body)}\n${body}`;
    return { file, source, next: body };
  });
  const changed = targets.filter(({ source, next }) => source !== next);
  for (const { file, next } of changed) writeText(file, next);
  return changed.length > 0
    ? { status: 'applied', detail: changed.map(({ file }) => path.relative(distDir, file)).join(', ') }
    : { status: 'clean', detail: 'already patched' };
}

function patchOwnedStdinStop(openclawDir) {
  const patchId = 'owned-stdin-stop';
  const targetFile = locateSingleJavaScriptFile(path.join(openclawDir, 'dist'), patchId, {
    fileNamePrefix: 'run-',
    markers: ['async function runGatewayLoop(params)', 'const cleanupSignals = () => {', 'request("stop", "SIGINT")'],
  });
  let source = readText(targetFile);
  const cleanup = `\tlet cleanupOwnedStdin = () => {};
\tconst cleanupSignals = () => {
\t\tcleanupOwnedStdin();`;
  const binding = `\tprocess.on("SIGUSR1", onSigusr1);
\tconst ownedStdinStop = process.env.MATCHACLAW_OPENCLAW_OWNED_STDIN === "1" && params.ownsProcessLifecycle === true;
\tdelete process.env.MATCHACLAW_OPENCLAW_OWNED_STDIN;
\tif (ownedStdinStop) {
\t\tconst input = process.stdin;
\t\tconst stdinOwner = Symbol.for("matchaclaw.openclaw.ownedStdin");
\t\tinput[stdinOwner] = true;
\t\tconst frame = Buffer.from("matchaclaw.openclaw.stop.v1\\n");
\t\tlet offset = 0;
\t\tconst close = () => {
\t\t\tinput.removeListener("data", onData);
\t\t\tinput.removeListener("end", close);
\t\t\tinput.removeListener("error", close);
\t\t\tinput.pause();
\t\t\tdelete input[stdinOwner];
\t\t};
\t\tconst onData = (chunk) => {
\t\t\tconst bytes = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
\t\t\tif (bytes.length > frame.length - offset) return close();
\t\t\tfor (const byte of bytes) {
\t\t\t\tif (byte !== frame[offset++]) return close();
\t\t\t}
\t\t\tif (offset === frame.length) {
\t\t\t\tclose();
\t\t\t\trequest("stop", "MatchaClaw owner stop");
\t\t\t}
\t\t};
\t\tcleanupOwnedStdin = close;
\t\tinput.on("data", onData);
\t\tinput.once("end", close);
\t\tinput.once("error", close);
\t\tinput.resume();
\t}
\ttry {`;
  const execFile = locateSingleJavaScriptFile(path.join(openclawDir, 'dist'), patchId, {
    fileNamePrefix: 'exec-',
    markers: ['async function runCommandWithOutputEncoding(', 'const hasInput = input !== void 0;'],
  });
  const execSource = readText(execFile);
  // Only the active owner stop channel is private; ordinary CLI stdin keeps its native semantics.
  const stdin = 'hasInput ? "pipe" : process.stdin[Symbol.for("matchaclaw.openclaw.ownedStdin")] === true ? "ignore" : "inherit"';
  const nextExecSource = execSource.includes(stdin)
    ? execSource
    : replaceOnce(execSource, 'hasInput ? "pipe" : "inherit"', stdin, patchId);
  if (source.includes(cleanup) && source.includes(binding) && execSource === nextExecSource) {
    return { status: 'clean', detail: 'already patched' };
  }
  if (source.includes(cleanup)) {
    source = replaceBlockOnce(source, '\tprocess.on("SIGUSR1", onSigusr1);\n\tconst ownedStdinStop =', '\ttry {', binding, patchId).source;
    if (!source.includes(binding)) throw new Error(`${patchId}: changed owned stdin stop binding`);
  } else {
    if (source.includes('cleanupOwnedStdin') || source.includes('MATCHACLAW_OPENCLAW_OWNED_STDIN')) {
      throw new Error(`${patchId}: incomplete or changed owned stdin stop patch`);
    }
    source = replaceOnce(source, '\tconst cleanupSignals = () => {', cleanup, patchId);
    source = replaceOnce(source, '\tprocess.on("SIGUSR1", onSigusr1);\n\ttry {', binding, patchId);
  }
  writeText(targetFile, source);
  if (execSource !== nextExecSource) writeText(execFile, nextExecSource);
  return { status: 'applied', detail: `${path.basename(targetFile)}, ${path.basename(execFile)}` };
}

const OPENCLAW_PATCHES = Object.freeze([
  {
    id: 'strip-bundled-channel-plugins',
    apply: stripBundledChannelPlugins,
  },
  {
    id: 'matcha-sealed-skills',
    apply: patchMatchaSealedSkills,
  },
  {
    id: 'opencode-go-session-header',
    apply: patchOpencodeGoSessionHeader,
  },
  {
    id: 'matcha-mcp-session-server-id',
    apply: patchMatchaMcpSessionServerId,
  },
  {
    id: 'mcp-server-status-method',
    apply: patchMcpServerStatusMethod,
  },
  {
    id: 'explicit-session-model-patch',
    apply: patchExplicitSessionModelPatch,
  },
  {
    id: 'agent-delete-cleanup-identity-string',
    apply: patchAgentDeleteCleanupIdentityString,
  },
  {
    id: 'team-managed-agent-removal',
    apply: patchTeamManagedAgentRemoval,
  },
  {
    id: 'channel-pairing-approval-export',
    apply: patchChannelPairingApprovalExport,
  },
  {
    id: 'native-searxng-search',
    apply: patchOpenClawSearch,
  },
  {
    id: 'native-board-view',
    apply: patchOpenClawBoard,
  },
  {
    id: 'native-world-investigation',
    apply: patchOpenClawWorldInvestigation,
  },
  {
    id: 'native-account-media',
    apply: patchOpenClawMedia,
  },
  {
    id: 'native-image-task-cancellation',
    apply: patchOpenClawImageTasks,
  },
  {
    id: 'native-account-video',
    apply: patchOpenClawVideo,
  },
  {
    id: 'native-chat-consistency',
    apply(openclawDir) {
      const results = [
        patchOpenClawChatStream(openclawDir),
        patchOpenClawHistoryPath(openclawDir),
        patchOpenClawChatMedia(openclawDir),
      ];
      return {
        status: results.some((result) => result.status === 'applied') ? 'applied' : 'clean',
        detail: results.map((result) => result.detail).join('; '),
      };
    },
  },
  {
    id: 'native-session-cwd',
    apply: patchNativeSessionCwd,
  },
  {
    id: 'native-request-completion',
    apply: patchOpenClawRequests,
  },
  {
    id: 'owned-stdin-stop',
    apply: patchOwnedStdinStop,
  },
  {
    id: 'matcha-team-tool-context',
    apply: patchMatchaTeamToolContext,
  },
  {
    id: 'roster-scoped-reload',
    apply: patchOpenClawRosterReload,
  },
]);

function selectOpenClawPatches(patchIds = DEFAULT_PATCH_IDS) {
  const requested = new Set(patchIds);
  const selected = OPENCLAW_PATCHES.filter((patch) => requested.has(patch.id));
  if (selected.length !== requested.size) {
    const known = new Set(OPENCLAW_PATCHES.map((patch) => patch.id));
    const unknown = [...requested].filter((id) => !known.has(id));
    throw new Error(`unknown OpenClaw patch id(s): ${unknown.join(', ')}`);
  }
  return selected;
}

export function applyOpenClawBundlePatches(openclawDir, options = {}) {
  const { allowMissing = false, log = printLine, patchIds } = options;
  if (!fs.existsSync(openclawDir)) {
    if (allowMissing) {
      log('ℹ️  openclaw 包未安装，跳过 OpenClaw bundle patches');
      return [];
    }
    throw new Error(`openclaw package not found: ${openclawDir}`);
  }

  const results = [];
  for (const patch of selectOpenClawPatches(patchIds)) {
    const result = patch.apply(openclawDir);
    results.push({ id: patch.id, ...result });
    const icon = result.status === 'applied' ? '🧩' : result.status === 'clean' ? '✅' : 'ℹ️';
    log(`${icon} OpenClaw patch ${patch.id} [${result.status}]: ${result.detail}`);
  }
  return results;
}

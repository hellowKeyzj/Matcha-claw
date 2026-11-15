import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, type Stats } from 'node:fs';
import { lstat, mkdir, open, readdir, readFile, readlink, rename, symlink, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { ensurePrivateDirectory, replaceFileAtomically } from '../../utils/private-file';
import { ordinaryFsPath } from '../../utils/fs-path';
import { isDisposableDesktopPath, relocateDesktopStorage, writeMatchaProjectRelocation } from './desktop-relocation';
import { assertStorageAvailable, readStorageConfiguration } from './configuration';
import { existingStorageConfiguration, hasExistingStorage, storageLayout, type StorageConfiguration, type StorageRelocation } from './layout';
import { assertOpenClawStorageRelocationSupported, relocateOpenClawStorage } from './openclaw-relocation';

const PRODUCT_FACTS = [
  'matchaclaw-provider-accounts.json', 'matchaclaw-provider-models.json', 'matchaclaw-capability-routing.json',
  'matchaclaw-settings.json', 'provider-cascade.v1.json', 'provider-cascade.v1.json.generation-bindings',
  'provider-recovery.v1.json', 'provider-backups', 'settings-desired.v1.json', 'security-policy.v1.json',
  'security-operation-receipts.v1.json', 'external-connectors', 'team-skill-selections.v1.json', 'host-diagnostics',
] as const;
const OWNER_NAMES = ['desktop', 'host', 'openClaw', 'matchaAgent', 'runtimeLocal', 'tools', 'cache', 'logs', 'temp'] as const;
const SYSTEM_DIRECTORY = join(process.env.SystemRoot || 'C:\\Windows', 'System32');
const POWERSHELL = join(SYSTEM_DIRECTORY, 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const PRIVATE_ACL_SCRIPT = `
  $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User;
  $junctions=@{};
  function Reference-Path([string]$path) {
    $prefix=[string][char]92+[char]92+'?'+[char]92;
    if($path.StartsWith($prefix+'UNC'+[char]92,[StringComparison]::OrdinalIgnoreCase)) { $path=[string][char]92+[char]92+$path.Substring(8) }
    elseif($path.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase)) { $path=$path.Substring(4) }
    return [IO.Path]::GetFullPath($path);
  }
  function Assert-Junction([string]$path,[string]$reference) {
    $item=Get-Item -LiteralPath $path -Force;
    if($item.LinkType -ne 'Junction' -or ([int]$item.Attributes -band 1040) -ne 1040 -or @($item.Target).Count -ne 1) { throw 'unsupported-reference' }
    if(-not [string]::Equals((Reference-Path ([string]$item.Target[0])),(Reference-Path $reference),[StringComparison]::OrdinalIgnoreCase)) { throw 'reference-changed' }
  }
  function Set-PrivateAcl([string]$path,[bool]$directory) {
    if(([IO.File]::GetAttributes($path) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'redirected-target' }
    # Persist clears modified flags; every target needs a fresh security descriptor.
    if($directory) {
      $acl=[Security.AccessControl.DirectorySecurity]::new();
      $acl.SetOwner($sid); $acl.SetAccessRuleProtection($true,$false);
      $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid,[Security.AccessControl.FileSystemRights]::FullControl,[Security.AccessControl.InheritanceFlags]'ObjectInherit,ContainerInherit',[Security.AccessControl.PropagationFlags]::None,[Security.AccessControl.AccessControlType]::Allow));
      [IO.Directory]::SetAccessControl($path,$acl); $acl=[IO.Directory]::GetAccessControl($path);
    } else {
      $acl=[Security.AccessControl.FileSecurity]::new();
      $acl.SetOwner($sid); $acl.SetAccessRuleProtection($true,$false);
      $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid,[Security.AccessControl.FileSystemRights]::FullControl,[Security.AccessControl.AccessControlType]::Allow));
      [IO.File]::SetAccessControl($path,$acl); $acl=[IO.File]::GetAccessControl($path);
    }
    $rules=@($acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]));
    $inheritance=0; if($directory) { $inheritance=3 }
    if(-not $acl.AreAccessRulesProtected -or $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value -or $rules.Count -ne 1) { throw 'private-acl-mismatch' }
    $rule=$rules[0];
    if($rule.IdentityReference.Value -ne $sid.Value -or $rule.IsInherited -or [int]$rule.FileSystemRights -ne 2032127 -or [int]$rule.AccessControlType -ne 0 -or [int]$rule.InheritanceFlags -ne $inheritance -or [int]$rule.PropagationFlags -ne 0) { throw 'private-acl-mismatch' }
  }
  function Protect-Tree([string]$path) {
    $attributes=[IO.File]::GetAttributes($path);
    if($junctions.ContainsKey($path)) { Assert-Junction $path $junctions[$path]; return }
    if(($attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'redirected-target' }
    $directory=($attributes -band [IO.FileAttributes]::Directory) -ne 0;
    Set-PrivateAcl $path $directory;
    if($directory) { foreach($child in [IO.Directory]::EnumerateFileSystemEntries($path)) { Protect-Tree $child } }
  }
`;


type CopyRoot = { source: string; target: string; exclude: readonly string[] };
type SnapshotEntry = { source: string; target: string; kind: 'missing' | 'directory' | 'file' | 'junction'; identity: string; hash?: string; reference?: string };
type WindowsProcess = { pid: number; parent: number; name: string; executable: string | null; command: string | null };

function fail(code: string): never { throw new Error(`storage.${code}`); }
function key(path: string): string { return resolve(path).toLowerCase(); }
function inside(root: string, path: string): boolean {
  const suffix = relative(key(root), key(path));
  return suffix === '' || suffix !== '..' && !suffix.startsWith(`..${sep}`) && !isAbsolute(suffix);
}
function overlaps(a: string, b: string): boolean { return inside(a, b) || inside(b, a); }
function absolutePath(value: string | undefined): string {
  // Local Win32 paths only: UNC/device namespaces and alternate data streams need a separate owner policy.
  if (!value || !/^[a-z]:[/\\]/i.test(value) || /[\0<>"|?*]/.test(value) || value.slice(2).includes(':')) fail('invalid_path');
  const path = resolve(value);
  if (path === parse(path).root || path.split(/[\\/]/).slice(1).some((part) => /[. ]$/.test(part))) fail('invalid_path');
  return path;
}
async function info(path: string): Promise<Stats | undefined> {
  try { return await lstat(path); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; }
}
async function assertPlainAncestors(path: string): Promise<void> {
  for (let current = path; ; current = dirname(current)) {
    const stat = await info(current);
    if (stat && (!stat.isDirectory() || stat.isSymbolicLink())) fail('redirected_directory');
    if (current === dirname(current)) break;
  }
}
function identity(stat: Stats): string {
  return `${stat.dev}:${stat.ino}:${stat.mode}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
}
async function digest(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const bytes of createReadStream(path)) hash.update(bytes);
  return hash.digest('hex');
}
function pidAlive(pid: number): boolean {
  try { process.kill(pid, 0); return true; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ESRCH') return false; fail('process_status_unavailable'); }
}
function parsePid(raw: string): number {
  let value: unknown = raw.trim();
  if (!/^\d+$/.test(value as string)) {
    try {
      const record = JSON.parse(value as string) as Record<string, unknown>;
      if (record.schema !== 'matchaclaw-instance-lock' || record.version !== 1) fail('invalid_lock');
      value = record.pid;
    } catch { fail('invalid_lock'); }
  }
  const pid = Number(value);
  if (!Number.isSafeInteger(pid) || pid < 1 || pid > 0xffff_ffff) fail('invalid_lock');
  return pid;
}
async function lockOwner(path: string): Promise<number | undefined> {
  const stat = await info(path);
  if (!stat) return undefined;
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 1024) fail('invalid_lock');
  const pid = parsePid(await readFile(path, 'utf8'));
  if (pidAlive(pid)) fail('application_or_cli_running');
  return pid;
}

async function run(executable: string, args: readonly string[], input: string, cwd: string, code: string): Promise<string> {
  return new Promise((resolveOutput, reject) => {
    const child = spawn(executable, args, { cwd, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks: Buffer[] = [];
    let size = 0;
    let overflow = false;
    child.stdout.on('data', (bytes: Buffer) => {
      size += bytes.length;
      if (size <= 16 * 1024 * 1024) chunks.push(bytes); else overflow = true;
    });
    // Native owners may diagnose internally, but records, argv, credentials and logs never reach this CLI output.
    child.stderr.on('data', () => undefined);
    child.stdin.on('error', () => undefined);
    child.once('error', () => reject(new Error(`storage.${code}`)));
    child.once('close', (status) => {
      if (status !== 0 || overflow) reject(new Error(`storage.${code}`));
      else resolveOutput(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, ''));
    });
    child.stdin.end(input);
  });
}
async function powershell(script: string, input: unknown, cwd: string, code: string): Promise<string> {
  const command = `$ErrorActionPreference='Stop'; [Console]::InputEncoding=[Text.UTF8Encoding]::new($false); [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $request=[Console]::In.ReadToEnd() | ConvertFrom-Json; ${script} } catch { exit 1 }`;
  return run(POWERSHELL, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(command, 'utf16le').toString('base64')], JSON.stringify(input), cwd, code);
}

async function assertOffline(bootstrap: string, relocation: StorageRelocation, install: string, resources: string): Promise<void> {
  const stalePids = new Set<number>();
  for (const path of new Set([join(bootstrap, 'matchaclaw.instance.lock'), join(relocation.source.desktop, 'matchaclaw.instance.lock')])) {
    const pid = await lockOwner(path);
    if (pid) stalePids.add(pid);
  }
  const leases = join(bootstrap, 'storage-cli');
  const leaseStat = await info(leases);
  if (leaseStat) {
    if (!leaseStat.isDirectory() || leaseStat.isSymbolicLink()) fail('invalid_cli_leases');
    for (const name of await readdir(leases)) {
      if (!/^\d+\.lock$/.test(name)) fail('invalid_cli_leases');
      const pid = await lockOwner(join(leases, name));
      if (pid && pid !== Number(name.slice(0, -5))) fail('invalid_cli_leases');
      if (pid) stalePids.add(pid);
    }
  }
  const raw = await powershell(`
    $processes=@(Get-CimInstance Win32_Process -ErrorAction Stop | ForEach-Object {
      [pscustomobject]@{pid=[int]$_.ProcessId;parent=[int]$_.ParentProcessId;name=$_.Name;executable=$_.ExecutablePath;command=$_.CommandLine}
    });
    [Console]::Out.Write((ConvertTo-Json -InputObject $processes -Compress -Depth 3));
  `, {}, resources, 'process_inspection_failed');
  const processes = JSON.parse(raw) as WindowsProcess[];
  if (!Array.isArray(processes)) fail('process_inspection_failed');
  const roots = [...new Set(Object.values(relocation.source)), install];
  const mentionsRoot = (command: string): boolean => {
    const line = command.toLowerCase().replaceAll('/', '\\');
    return roots.some((root) => {
      const needle = root.toLowerCase().replaceAll('/', '\\');
      let from = 0;
      for (;;) {
        const at = line.indexOf(needle, from);
        if (at < 0) return false;
        const before = at === 0 ? '' : line[at - 1];
        const after = line[at + needle.length] ?? '';
        if ((!before || /[\s"'=]/.test(before)) && (!after || /[\\\s"']/.test(after))) return true;
        from = at + needle.length;
      }
    });
  };
  const owners = new Set(stalePids);
  for (const entry of processes) {
    if (entry.pid === process.pid) continue;
    const nativeName = /^(matchaclaw|runtime-host|runtime-host-guardian|matcha-app-server)(\.exe)?$/i.test(entry.name);
    if (nativeName && !entry.executable) fail('runtime_owner_unconfirmed');
    const ownedExecutable = entry.executable && roots.some((root) => inside(root, entry.executable!));
    const ownedCommand = entry.command && mentionsRoot(entry.command) && /^(node|bun|electron|python(?:w|3(?:\.\d+)?)?|uv|matcha|openclaw|matchaclaw|runtime-host(?:-guardian)?|matcha-app-server)(\.exe)?$/i.test(entry.name);
    const packagedNative = nativeName && entry.executable && (entry.name.toLowerCase().startsWith('matchaclaw') || /[\\/]resources[\\/]bin[\\/]/i.test(entry.executable));
    if (ownedExecutable || ownedCommand || packagedNative) owners.add(entry.pid);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const entry of processes) {
      if (entry.pid !== process.pid && owners.has(entry.parent) && !owners.has(entry.pid)) { owners.add(entry.pid); changed = true; }
    }
  }
  if (processes.some((entry) => entry.pid !== process.pid && owners.has(entry.pid))) fail('runtime_or_descendant_running');
}

async function assertSameUser(paths: readonly string[], resources: string): Promise<void> {
  await powershell(`
    $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User;
    foreach($path in $request.paths) {
      $owner=(Get-Acl -LiteralPath $path -ErrorAction Stop).GetOwner([Security.Principal.SecurityIdentifier]);
      if($owner.Value -ne $sid.Value) { throw 'different-user' }
    }
  `, { paths }, resources, 'different_user_or_owner_unavailable');
}

function copyRoots(relocation: StorageRelocation, bootstrap: string): CopyRoot[] {
  const source = relocation.source;
  const controls = [
    join(bootstrap, 'storage.json'), join(bootstrap, 'storage-operation.lock'), join(bootstrap, 'storage-cli'),
    ...['matchaclaw.instance.lock', 'SingletonLock', 'SingletonCookie', 'SingletonSocket'].map((name) => join(source.desktop, name)),
  ];
  const disposable = [join(source.tools, 'python'), join(source.cache, 'uv'), join(source.host, 'search', 'venv'), join(source.host, 'search', 'prepared.sha256')];
  return OWNER_NAMES.map((name) => ({
    source: source[name], target: relocation.target[name],
    exclude: [
      ...controls, ...disposable,
      ...OWNER_NAMES.filter((child) => child !== name && inside(source[name], source[child])).map((child) => source[child]),
    ].filter((path) => inside(source[name], path) && key(path) !== key(source[name])),
  }));
}

function relocatedReference(entry: SnapshotEntry, roots: readonly CopyRoot[], relocation: StorageRelocation): string {
  const reference = ordinaryFsPath(entry.reference!);
  if (!/^(?:[a-z]:[/\\]|\\\\[^\\]+\\[^\\]+)/i.test(reference)) fail('unsupported_reference_target');
  const owner = [...roots].sort((a, b) => b.source.length - a.source.length).find((root) => inside(root.source, reference));
  if (!owner) return entry.reference!;
  if (owner.exclude.some((path) => inside(path, reference)) || isDisposableDesktopPath(relocation.source.desktop, reference)) fail('uncopied_reference_target');
  if (key(relocation.source.productState) === key(relocation.source.openClaw)) {
    for (const fact of PRODUCT_FACTS) {
      const source = join(relocation.source.productState, fact);
      if (inside(source, reference)) return join(relocation.target.productState, fact, relative(source, reference));
    }
  }
  return join(owner.target, relative(owner.source, reference));
}

async function snapshot(roots: readonly CopyRoot[], relocation: StorageRelocation, resources: string): Promise<SnapshotEntry[]> {
  const entries: SnapshotEntry[] = [];
  const destinations = new Set<string>();
  const visit = async (source: string, target: string, root: CopyRoot): Promise<void> => {
    if (root.exclude.some((path) => inside(path, source)) || isDisposableDesktopPath(relocation.source.desktop, source)) return;
    const stat = await info(source);
    if (!stat) {
      if (source !== root.source) fail('source_changed');
      entries.push({ source, target, kind: 'missing', identity: '' });
      return;
    }
    if (source === root.source && stat.isSymbolicLink()) fail('redirected_directory');
    if (!stat.isSymbolicLink() && !stat.isDirectory() && !stat.isFile()) fail('unsupported_file_owner');
    if (destinations.has(key(target))) fail('target_owner_conflict');
    destinations.add(key(target));
    const entry: SnapshotEntry = { source, target, kind: stat.isSymbolicLink() ? 'junction' : stat.isDirectory() ? 'directory' : 'file', identity: identity(stat) };
    if (entry.kind === 'junction') entry.reference = await readlink(source);
    if (entry.kind === 'file') entry.hash = await digest(source);
    if (entry.kind !== 'directory') {
      const after = await info(source);
      if (!after || identity(after) !== entry.identity) fail('source_changed');
    }
    entries.push(entry);
    if (entry.kind === 'directory') for (const name of (await readdir(source)).sort()) await visit(join(source, name), join(target, name), root);
  };
  for (const root of roots) await visit(root.source, root.target, root);
  const junctions = entries.filter((entry) => entry.kind === 'junction');
  if (junctions.length) await powershell(`${PRIVATE_ACL_SCRIPT}
    foreach($entry in $request.junctions) { Assert-Junction $entry.source $entry.reference }
  `, { junctions }, resources, 'unsupported_or_changed_reference');
  for (const entry of junctions) relocatedReference(entry, roots, relocation);
  return entries;
}
async function protectTarget(root: string, resources: string, entries: readonly SnapshotEntry[], roots: readonly CopyRoot[], relocation: StorageRelocation): Promise<void> {
  const junctions = entries.filter((entry) => entry.kind === 'junction').map((entry) => ({ path: entry.target, reference: relocatedReference(entry, roots, relocation) }));
  await powershell(`${PRIVATE_ACL_SCRIPT}
    foreach($entry in $request.junctions) { Assert-Junction $entry.path $entry.reference; $junctions[$entry.path]=$entry.reference }
    Protect-Tree $request.root;
  `, { root, junctions }, resources, 'target_private_acl_failed');
}

async function copyReferences(entries: readonly SnapshotEntry[], roots: readonly CopyRoot[], relocation: StorageRelocation): Promise<void> {
  for (const entry of entries) if (entry.kind === 'junction') {
    await assertPlainAncestors(dirname(entry.target));
    await symlink(relocatedReference(entry, roots, relocation), entry.target, 'junction');
  }
}

async function copyVerified(entries: readonly SnapshotEntry[], root: string, resources: string): Promise<void> {
  for (const entry of entries) if (entry.kind === 'directory') await mkdir(entry.target, { recursive: true, mode: 0o700 });
  for (const entry of entries) if (entry.kind === 'file') await mkdir(dirname(entry.target), { recursive: true, mode: 0o700 });
  await powershell(`${PRIVATE_ACL_SCRIPT}
    Protect-Tree $request.root;
    foreach($entry in $request.files) {
      if(([IO.File]::GetAttributes($entry.source) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'redirected-file' }
      $source=$null; $target=$null; $hash=$null;
      try {
        $source=[IO.File]::Open($entry.source,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::None);
        $hash=[Security.Cryptography.SHA256]::Create();
        $before=[BitConverter]::ToString($hash.ComputeHash($source)).Replace('-','').ToLowerInvariant();
        if($before -ne $entry.hash) { throw 'source-changed' }
        $source.Position=0;
        $target=[IO.File]::Open($entry.target,[IO.FileMode]::CreateNew,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None);
        $source.CopyTo($target); $target.Flush($true); $target.Position=0;
        $after=[BitConverter]::ToString($hash.ComputeHash($target)).Replace('-','').ToLowerInvariant();
        if($after -ne $entry.hash) { throw 'checksum-failed' }
      } finally { if($hash) {$hash.Dispose()}; if($target) {$target.Dispose()}; if($source) {$source.Dispose()} }
      Set-PrivateAcl $entry.target $false;
      [IO.File]::SetLastWriteTimeUtc($entry.target,[IO.File]::GetLastWriteTimeUtc($entry.source));
    }
  `, { root, files: entries.filter((entry) => entry.kind === 'file').map(({ source, target, hash }) => ({ source, target, hash })) }, resources, 'copy_or_checksum_failed');
}

async function relocateProductFacts(relocation: StorageRelocation, entries: SnapshotEntry[]): Promise<void> {
  if (key(relocation.source.productState) === key(relocation.source.host)) return;
  if (key(relocation.source.productState) !== key(relocation.source.openClaw)) fail('unsupported_product_state_owner');
  for (const fact of PRODUCT_FACTS) {
    const from = join(relocation.target.openClaw, fact);
    if (!await info(from)) continue;
    const target = join(relocation.target.productState, fact);
    if (await info(target)) fail('product_state_conflict');
    await rename(from, target);
    for (const entry of entries) if (inside(from, entry.target)) {
      entry.target = join(target, relative(from, entry.target));
      if (entry.kind === 'file' && await digest(entry.target) !== entry.hash) fail('product_state_checksum_failed');
    }
  }
}

function assertEnvironment(configuration: StorageConfiguration, relocation: StorageRelocation, lark: string): void {
  const legacy = existingStorageConfiguration(relocation.source.desktop);
  if (legacy.kind !== 'existing') fail('invalid_configuration');
  if (process.env.OPENCLAW_CONFIG_DIR?.trim() && key(legacy.openClaw) !== key(relocation.source.openClaw)
    || process.env.MATCHA_AGENT_HOME && key(legacy.matchaAgent) !== key(relocation.source.matchaAgent)) fail('environment_conflict');
  const expected: Record<string, string> = {
    OPENCLAW_STATE_DIR: relocation.source.openClaw,
    OPENCLAW_CONFIG_PATH: join(relocation.source.openClaw, 'openclaw.json'),
    MATCHACLAW_RUNTIME_HOST_DATA_DIR: relocation.source.productState,
    MATCHACLAW_RUNTIME_HOST_PROVIDER_STORE_FILE: join(relocation.source.productState, 'matchaclaw-provider-accounts.json'),
    MATCHACLAW_RUNTIME_HOST_PROVIDER_MODELS_STORE_FILE: join(relocation.source.productState, 'matchaclaw-provider-models.json'),
    MATCHACLAW_RUNTIME_HOST_CAPABILITY_ROUTING_STORE_FILE: join(relocation.source.productState, 'matchaclaw-capability-routing.json'),
    MATCHA_LARK_UAT_DIR: configuration.kind === 'existing' ? lark : join(relocation.source.openClaw, 'credentials', 'feishu-uat'),
  };
  for (const [name, path] of Object.entries(expected)) if (process.env[name]?.trim() && key(process.env[name]!) !== key(path)) fail('environment_conflict');
}

async function main(): Promise<void> {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log('Usage: bun relocate.cjs --root <new-absolute-directory> --bootstrap <fixed-bootstrap-directory> --resources <installed-resources-directory>');
    return;
  }
  if (process.platform !== 'win32' || !['x64', 'arm64'].includes(process.arch)) fail('unsupported_platform');
  const args = parseArgs({ args: process.argv.slice(2), options: { root: { type: 'string' }, bootstrap: { type: 'string' }, resources: { type: 'string' } }, strict: true, allowPositionals: false }).values;
  const root = absolutePath(args.root);
  const bootstrap = absolutePath(args.bootstrap);
  const resources = absolutePath(args.resources);
  const install = dirname(resources);
  await assertPlainAncestors(bootstrap);
  await assertPlainAncestors(resources);
  if (!(await info(bootstrap))?.isDirectory() || !(await info(resources))?.isDirectory()) fail('bootstrap_or_install_unavailable');
  const gatePath = join(bootstrap, 'storage-operation.lock');
  let gate;
  try { gate = await open(gatePath, 'wx', 0o600); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') fail('operation_in_progress'); throw error; }
  const gateIdentity = identity(await gate.stat());
  let gateWritten = false;
  let committed = false;
  try {
    await gate.writeFile(String(process.pid));
    await gate.sync();
    gateWritten = true;
    const configurationPath = join(bootstrap, 'storage.json');
    const stored = readStorageConfiguration(bootstrap);
    const configurationBytes = stored?.bytes;
    const configuration = stored?.configuration ?? existingStorageConfiguration(bootstrap);
    if (stored) assertStorageAvailable(configuration);
    if (!configurationBytes && !hasExistingStorage(configuration)) fail('source_not_identified');
    const next: StorageConfiguration = { version: 1, kind: 'unified', root };
    const relocation: StorageRelocation = { version: 1, source: storageLayout(configuration), target: storageLayout(next) };
    const lark = absolutePath(join(process.env.LOCALAPPDATA || join(process.env.USERPROFILE || homedir(), 'AppData', 'Local'), 'openclaw-feishu-uat'));
    assertEnvironment(configuration, relocation, lark);
    const sourceRoots = OWNER_NAMES.map((name) => absolutePath(relocation.source[name]));
    const nonDesktop = sourceRoots.slice(1);
    if (nonDesktop.some((path, i) => nonDesktop.some((other, j) => i !== j && overlaps(path, other)))) fail('unsupported_source_overlap');
    if (nonDesktop.some((path) => inside(path, relocation.source.desktop))) fail('unsupported_source_overlap');
    for (const path of [...sourceRoots, bootstrap]) await assertPlainAncestors(path);
    const protectedRoots = [...sourceRoots, bootstrap, install, ...(configuration.kind === 'unified' ? [configuration.root] : [lark])];
    if (protectedRoots.some((path) => overlaps(root, path))) fail('target_overlaps_source_or_install');
    if (sourceRoots.some((path) => overlaps(path, install))) fail('source_overlaps_install');
    await assertPlainAncestors(dirname(root));
    if (!(await info(dirname(root)))?.isDirectory()) fail('target_parent_unavailable');
    if (await info(root)) fail('target_exists');
    const binaries = ['runtime-host.exe', 'matcha-app-server.exe'].map((name) => join(resources, 'bin', `win32-${process.arch}`, name));
    for (const binary of binaries) {
      await assertPlainAncestors(dirname(binary));
      const stat = await info(binary);
      if (!stat?.isFile() || stat.isSymbolicLink()) fail('native_relocation_unavailable');
    }
    await assertOffline(bootstrap, relocation, install, resources);
    const owners: string[] = [bootstrap];
    for (const path of sourceRoots) if (await info(path)) owners.push(path);
    if (configuration.kind === 'existing' && await info(lark)) owners.push(lark);
    await assertSameUser([...new Set(owners)], resources);
    await assertOpenClawStorageRelocationSupported(relocation);
    const roots = copyRoots(relocation, bootstrap);
    if (configuration.kind === 'existing') roots.push({ source: lark, target: join(relocation.target.openClaw, 'credentials', 'feishu-uat'), exclude: [] });
    for (const owner of roots) {
      if (overlaps(root, owner.source)) fail('target_overlaps_source_or_install');
      await assertPlainAncestors(dirname(owner.source));
    }
    const before = await snapshot(roots, relocation, resources);
    const snapshotSignature = (entries: readonly SnapshotEntry[]) => JSON.stringify(entries.map(({ source, kind, identity: signature, hash, reference }) => [source, kind, signature, hash, reference]));
    const expectedSnapshot = snapshotSignature(before);
    await mkdir(root, { mode: 0o700 });
    await ensurePrivateDirectory(root);
    for (const directory of new Set(Object.values(relocation.target))) await mkdir(directory, { recursive: true, mode: 0o700 });
    await copyVerified(before, root, resources);
    await copyReferences(before, roots, relocation);
    await relocateProductFacts(relocation, before);
    const copiedFiles = new Set(before.filter((entry) => entry.kind === 'file').map((entry) => key(entry.target)));
    const manifest = join(relocation.target.temp, `storage-relocation-${randomUUID()}.json`);
    const file = await open(manifest, 'wx', 0o600);
    try { await file.writeFile(JSON.stringify(relocation)); await file.sync(); } finally { await file.close(); }
    await writeMatchaProjectRelocation(relocation, manifest);
    await relocateDesktopStorage(relocation, copiedFiles);
    await relocateOpenClawStorage(relocation);
    await protectTarget(root, resources, before, roots, relocation);
    await run(binaries[0], ['relocate-storage', manifest], '', resources, 'runtime_host.relocation_failed');
    await run(binaries[1], ['relocate-storage', manifest], '', resources, 'matcha_agent.relocation_failed');
    await protectTarget(root, resources, before, roots, relocation);
    if (snapshotSignature(await snapshot(roots, relocation, resources)) !== expectedSnapshot) fail('source_changed');
    const assertCommit = async () => {
      const current = readStorageConfiguration(bootstrap)?.bytes;
      if (configurationBytes ? !current?.equals(configurationBytes) : current !== undefined) fail('configuration_changed');
      const stat = await info(gatePath);
      if (!stat?.isFile() || stat.isSymbolicLink() || await readFile(gatePath, 'utf8') !== String(process.pid)) fail('operation_gate_changed');
      await assertOffline(bootstrap, relocation, install, resources);
    };
    await assertCommit();
    await replaceFileAtomically(configurationPath, `${JSON.stringify(next, null, 2)}\n`, assertCommit);
    committed = true;
    console.log('Storage relocation complete. The original data was kept unchanged.');
  } finally {
    const stat = await info(gatePath);
    // No stale-lock recovery here: remove only the exact operation file this process created.
    const ownsGate = stat?.isFile() && !stat.isSymbolicLink()
      && `${stat.dev}:${stat.ino}` === gateIdentity.split(':').slice(0, 2).join(':')
      && (!gateWritten || await readFile(gatePath, 'utf8') === String(process.pid));
    await gate.close();
    if (!ownsGate) {
      if (committed) console.error('storage.operation_gate_changed_after_commit. Storage was switched; the operation gate was left untouched.');
      else fail('operation_gate_changed');
    } else {
      try { await unlink(gatePath); }
      catch {
        if (committed) console.error('storage.operation_gate_release_failed_after_commit. Storage was switched; remove only this finished operation gate after confirming its PID is no longer running.');
        else fail('operation_gate_release_failed');
      }
    }
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof Error && /^storage\.[a-z0-9_.]+$/.test(error.message) ? error.message : 'storage.relocation_failed';
  console.error(`${message}. No source data was removed; an incomplete new target may remain. Do not reuse that target.`);
  process.exitCode = 1;
});

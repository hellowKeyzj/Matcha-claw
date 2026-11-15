import { Ability } from '@serenity-js/core';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, lstat, mkdtemp, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { licensedProfileRoot, repositoryRoot } from '../config/electron.js';
import type { UseElectron, PublicHostApiReply } from './use-electron.ability.js';

type Receipt = { archiveId: string; terminal: string; entries: number; bytes: number };
type Call = { callId: string; module: string; command: string; status: string; detail: { kind: string; failure: string | null; receipt?: Receipt; archiveId?: string; bytes?: number } };

function body(reply: PublicHostApiReply): Record<string, unknown> {
  if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !reply.data.json || typeof reply.data.json !== 'object') {
    throw new Error('Diagnostics public read is unavailable');
  }
  return reply.data.json as Record<string, unknown>;
}

export class DiagnosticsArchive extends Ability {
  private readonly destination: string;
  private exportStarted = false;
  private baseline: string[] = [];
  private verifiedSha?: string;
  private evidence: Record<string, unknown> = {};

  constructor(private readonly electron: UseElectron) {
    super();
    this.destination = join(electron.profileRoot, 'user-data', 'diagnostics-archive.zip');
  }

  async prepare(): Promise<void> {
    if (resolve(this.electron.profileRoot) !== resolve(licensedProfileRoot)) {
      throw new Error('Diagnostics export requires the dedicated licensed E2E profile');
    }
    if (this.exportStarted) throw new Error('The previous diagnostics export has not been discarded');
    const existing = await this.metadata();
    if (existing) throw new Error('An older diagnostics export exists; do not read or overwrite it');
    // Fixed by the product E2E save contract; inspect only this newly created export, never other profile contents.
    this.baseline = (await this.calls()).map(call => call.callId);
    this.evidence = { callsBefore: this.baseline, hostBefore: body(await this.electron.fetchHostApi({ path: '/api/runtime-host/status', method: 'GET' })), exportSubmissions: 1, modelMessagesSubmitted: 0 };
    this.exportStarted = true;
    await this.save();
  }

  async savedBytes(): Promise<number> {
    const saved = await this.metadata();
    if (!this.exportStarted || !saved?.isFile() || saved.isSymbolicLink() || saved.size === 0) {
      throw new Error('The current diagnostics export did not create a regular non-empty local archive');
    }
    return saved.size;
  }

  private async calls(): Promise<Call[]> {
    const catalog = body(await this.electron.fetchHostApi({ path: '/api/calls/list', method: 'POST', body: { module: 'diagnostics', limit: 200 } }));
    if (!Array.isArray(catalog.items)) throw new Error('Diagnostics call catalog is unavailable');
    return catalog.items as Call[];
  }

  async inspectSaved(archiveId: string, metadata: string, savedConfirmation: string): Promise<number> {
    const bytes = await this.savedBytes();
    if (!/^[a-f0-9]{32}$/.test(archiveId) || bytes > 50 * 1024 * 1024) throw new Error('Diagnostics archive identity or size is invalid');
    const ui = /^(?:Entries: |条目数：)([0-9]+)(?:, bytes: |，字节数：)([0-9]+)$/.exec(metadata);
    const saved = /^(?:Diagnostics archive exported, entries: |诊断归档已导出，条目数：)([0-9]+)$/.exec(savedConfirmation);
    if (!ui || !saved || ui[1] !== saved[1]) throw new Error('Diagnostics UI entry and byte counts do not match the saved confirmation');
    const calls = (await this.calls()).filter(call => !this.baseline.includes(call.callId));
    const collected = calls.filter(call => call.command === 'diagnostics.archive');
    const downloaded = calls.filter(call => call.command === 'diagnostics.archive.download');
    this.evidence = { ...this.evidence, archiveId, ui: { entries: Number(ui[1]), bytes: Number(ui[2]), savedConfirmation }, calls };
    await this.save();
    if (calls.length !== 2 || collected.length !== 1 || downloaded.length !== 1
      || calls.some(call => call.module !== 'diagnostics' || call.status !== 'succeeded' || call.detail.failure !== null)) {
      throw new Error('The single UI export has no exact succeeded collect and download calls');
    }
    const call = body(await this.electron.fetchHostApi({ path: '/api/calls/get', method: 'POST', body: { callId: collected[0].callId } })) as unknown as Call;
    const receipt = call.detail.receipt;
    if (call.callId !== collected[0].callId || call.command !== 'diagnostics.archive' || call.module !== 'diagnostics' || call.status !== 'succeeded'
      || call.detail.kind !== 'collectArchive' || call.detail.failure !== null || receipt?.archiveId !== archiveId
      || receipt.terminal !== 'completed' || receipt.bytes !== bytes || receipt.entries !== Number(ui[1]) || receipt.bytes !== Number(ui[2])
      || downloaded[0].detail.kind !== 'downloadArchive' || downloaded[0].detail.archiveId !== archiveId || downloaded[0].detail.bytes !== bytes) {
      throw new Error('The displayed archive and saved bytes do not match the same native call receipt');
    }
    const directory = await mkdtemp(join(this.electron.outputDirectory, 'diagnostics-export-'));
    const archive = join(directory, 'diagnostics.zip');
    await copyFile(this.destination, archive);
    const sha256 = createHash('sha256').update(await readFile(archive)).digest('hex');
    if (sha256 !== createHash('sha256').update(await readFile(this.destination)).digest('hex')) throw new Error('The current diagnostics export changed while preserving it');
    this.verifiedSha = sha256;
    this.evidence = { ...this.evidence, call, receipt, archive, sha256, savedBytes: bytes };
    await this.save();
    const script = `import hashlib, json, re, sys, zipfile
from pathlib import Path
path = Path(sys.argv[1])
raw = path.read_bytes()
assert 0 < len(raw) <= 50 * 1024 * 1024
with zipfile.ZipFile(path) as archive:
    entries = archive.infolist()
    names = [entry.filename for entry in entries]
    assert 1 <= len(entries) <= 128 and len(set(names)) == len(names) and names[0] == 'diagnostics.json'
    assert all(not entry.is_dir() and not entry.flag_bits & 1 and entry.compress_type in [0, 8] and 0 <= entry.file_size <= 10 * 1024 * 1024 for entry in entries)
    assert sum(entry.file_size for entry in entries) <= 100 * 1024 * 1024
    assert all(re.fullmatch(r'diagnostics\\.json|runtime/(?:openclaw|matcha-agent)-logs\\.txt|(?:runtime(?:/matcha-agent)?|userdata)/logs/log-[0-9]{3}\\.txt', name) for name in names)
    assert archive.testzip() is None
    contents = {entry.filename: archive.read(entry).decode('utf-8', errors='strict') for entry in entries}
def object_pairs(pairs):
    assert len(dict(pairs)) == len(pairs)
    return dict(pairs)
state = json.loads(contents['diagnostics.json'], object_pairs_hook=object_pairs)
assert set(state) in [set(['ok', 'lifecycle', 'matcha', 'openClaw']), set(['ok', 'lifecycle', 'matcha', 'openClaw', 'observations'])]
assert type(state['ok']) is bool and state['lifecycle'] in ['created', 'starting', 'ready', 'shuttingDown', 'shutDown']
for runtime in ['matcha', 'openClaw']:
    value = state[runtime]
    assert set(value) <= set(['lifecycle', 'failure', 'startupDiagnostic']) and 'lifecycle' in value
    assert value['lifecycle'] in ['unavailable', 'idle', 'starting', 'running', 'stopping', 'waitingToRestart', 'failed', 'shutDown']
    if 'failure' in value:
        assert value['failure'] in ['artifactUnavailable', 'permissionDenied', 'resourceUnavailable', 'platformRejected', 'stdio', 'readiness', 'unexpectedExit', 'authorityLost', 'cleanupUnconfirmed', 'materialCleanupFailed']
    if 'startupDiagnostic' in value:
        assert value['startupDiagnostic'] in ['portConflict', 'configurationRejected', 'appServerReportedError', 'unclassifiedStderr', 'invalidUtf8', 'lineTooLong', 'listenerReported', 'bindRejected', 'startupFailed', 'invalidEncoding', 'diagnosticLimitReached']
if 'observations' in state:
    observations = state['observations']
    assert set(observations) == set(['mode', 'archive', 'counters', 'records'])
    assert observations['mode'] in ['normal', 'diagnostic'] and observations['archive'] is True
    assert set(observations['counters']) == set(['accepted', 'lockDropped', 'expired', 'overwritten'])
    assert all(type(value) is int and value >= 0 for value in observations['counters'].values())
    assert len(observations['records']) <= (256 if observations['mode'] == 'normal' else 1024)
    for value in observations['records']:
        assert value['plane'] in ['ownerRuntime', 'operation', 'control', 'event', 'shutdown', 'peer']
        assert set(value) <= set(['observedAtMs', 'plane', 'traceId', 'ownerId', 'ownerKind', 'stage', 'item', 'route', 'keyHash', 'queueDepth', 'reason', 'operationKind', 'commandKind', 'eventKind', 'step', 'peerKind'])
logs = []
def assert_sanitized_log_body(body):
    assert '://' not in body
    assert 'PRIVATE KEY-----' not in body
    assert re.search(r'(?:^|[\\s(\\'"=:])(?:[A-Za-z]:[\\\\/]|\\\\\\\\)', body) is None
    assert re.search(r'(?i)\\bAuthorization\\s*[:=]\\s*(?:Bearer|Basic)\\s+(?!\\[redacted\\])[^\\s\\'"\\r\\n]+', body) is None
    assert re.search(r'(?i)\\bBearer\\s+(?!\\[redacted\\])[^\\s\\'"\\r\\n]+', body) is None
    assert re.search(r'\\b(?:sk-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9_]{8,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,})', body) is None
    assert re.search(r'(?i)(?:["\\']?\\b(?:token|secret|password|apikey|api_key)\\b["\\']?\\s*[:=]\\s*)(?!["\\']?\\[redacted\\]["\\']?(?:$|[\\s,;}\\]]))(?:["\\']?[^\\s\\'",;}\\]]+)', body) is None
for name, text in contents.items():
    if name == 'diagnostics.json':
        continue
    if name in ['runtime/openclaw-logs.txt', 'runtime/matcha-agent-logs.txt']:
        expected_source = 'openclaw' if name == 'runtime/openclaw-logs.txt' else 'matcha-agent'
        header = re.match(rf'source={re.escape(expected_source)}\\ncoverage=(?:unavailable\\n|boundedSnapshot\\ntruncated=(?:true|false)\\nlifecycleTailEvicted=(?:true|false)\\nreset=(?:true|false)\\n\\n)', text)
        assert header is not None
        assert_sanitized_log_body(text[header.end():])
        logs.append(dict(name=name, bytes=len(text.encode('utf-8')), sha256=hashlib.sha256(text.encode('utf-8')).hexdigest(), boundedSnapshot=text.startswith(f'source={expected_source}\\ncoverage=boundedSnapshot\\n'), sanitizedVerified=True))
    else:
        meta_only = re.fullmatch(r'redacted=true\\nkind=diagnosticLog\\ncoverage=metadataOnly\\nbytes=([0-9]+)\\nlines=0\\ntruncated=(true|false)\\nutf8=(true|false)\\n', text)
        if meta_only:
            logs.append(dict(name=name, bytes=len(text.encode('utf-8')), sha256=hashlib.sha256(text.encode('utf-8')).hexdigest(), coverage='metadataOnly', originalBytes=int(meta_only.group(1)), lines=0, truncated=meta_only.group(2) == 'true', sanitizedVerified=True))
        else:
            header = re.match(r'redacted=true\\nkind=diagnosticLog\\ncoverage=sanitizedTail\\nbytes=([0-9]+)\\nlines=([0-9]+)\\ntruncated=(true|false)\\nutf8=true\\n', text)
            assert header is not None
            declared_lines = int(header.group(2))
            rest = text[header.end():]
            if declared_lines == 0:
                assert rest == ''
            else:
                assert rest.startswith('\\n') and rest.endswith('\\n')
                body = rest[1:-1]
                body_lines = body.split('\\n')
                assert len(body_lines) == declared_lines
                assert all(len(line.encode('utf-8')) <= 2048 and not any(ord(ch) < 32 or ord(ch) == 127 or ch in '\\u0085\\u2028\\u2029' for ch in line) for line in body_lines)
                assert_sanitized_log_body(body)
            logs.append(dict(name=name, bytes=len(text.encode('utf-8')), sha256=hashlib.sha256(text.encode('utf-8')).hexdigest(), coverage='sanitizedTail', originalBytes=int(header.group(1)), lines=declared_lines, truncated=header.group(3) == 'true', sanitizedVerified=True))
assert 'runtime/openclaw-logs.txt' in names and 'runtime/matcha-agent-logs.txt' in names
print(json.dumps(dict(archiveBytes=len(raw), archiveSha256=hashlib.sha256(raw).hexdigest(), entries=len(entries), expandedBytes=sum(entry.file_size for entry in entries), state=state, logs=logs, contentVerified=True)))`;
    const output = await new Promise<string>((accept, reject) => {
      execFile('python', ['-I', '-X', 'utf8', '-c', script, archive],
        { cwd: repositoryRoot, encoding: 'utf8', timeout: 15_000, maxBuffer: 512 * 1024, windowsHide: true },
        (error, stdout) => { if (error) reject(new Error('The owned diagnostics ZIP contents failed validation; evidence retained')); else accept(stdout); });
    });
    const content = JSON.parse(output) as { archiveBytes: number; archiveSha256: string; entries: number; state: { ok: boolean; lifecycle: string }; contentVerified: boolean };
    const host = body(await this.electron.fetchHostApi({ path: '/api/runtime-host/status', method: 'GET' }));
    const matches = content.contentVerified && content.archiveBytes === bytes && content.archiveSha256 === sha256
      && content.entries === receipt.entries && content.state.ok && content.state.lifecycle === host.hostLifecycle && host.status === 'running';
    this.evidence = { ...this.evidence, content, hostAfter: host, contentMatchesReceiptAndHost: matches };
    await this.save();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, 'diagnostics-archive-saved.png') });
    if (!matches) throw new Error('The full archive, same-call receipt, displayed metadata or current native Host state differ');
    return bytes;
  }

  private async save(): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'diagnostics-archive.json'), JSON.stringify(this.evidence, null, 2));
  }

  async discard(): Promise<void> {
    if (!this.exportStarted) return;
    const saved = await this.metadata();
    if (saved) {
      if (!saved.isFile() || saved.isSymbolicLink() || !this.verifiedSha
        || createHash('sha256').update(await readFile(this.destination)).digest('hex') !== this.verifiedSha) {
        throw new Error('Refusing to remove an unconfirmed or changed diagnostics export; evidence retained');
      }
      await unlink(this.destination);
    }
    this.exportStarted = false;
    this.evidence.savedCopyReleased = true;
    await this.save();
  }

  private async metadata() {
    try {
      return await lstat(this.destination);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
      throw error;
    }
  }
}

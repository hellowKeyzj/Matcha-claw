import { spawn } from 'node:child_process';
import { closeSync, lstatSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs';
import { constants } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertStorageDirectory, inspectStorageConfiguration } from './configuration';
import { defaultStorageBootstrapDirectory, storageEnvironment, storageLayout } from './layout';
import { initializeStorageConfiguration } from './setup';

function assertNoMigration(bootstrap: string): void {
  try {
    lstatSync(join(bootstrap, 'storage-operation.lock'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  throw new Error('storage.migrating');
}

function acquireLease(bootstrap: string, pid: number): () => void {
  const directory = join(bootstrap, 'storage-cli');
  assertStorageDirectory(directory);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = join(directory, `${pid}.lock`);
  const fd = openSync(file, 'wx', 0o600);
  try { writeSync(fd, String(pid)); } finally { closeSync(fd); }
  return () => {
    try {
      if (readFileSync(file, 'utf8') === String(pid)) unlinkSync(file);
    } catch {
      // A stale lease remains fail-closed until the offline coordinator checks its PID.
    }
  };
}

async function hasNativeStorageSelector(entry: string, args: string[]): Promise<boolean> {
  if (['OPENCLAW_STATE_DIR', 'OPENCLAW_CONFIG_PATH', 'OPENCLAW_HOME', 'OPENCLAW_PROFILE'].some((name) => process.env[name]?.trim())) return true;
  const sdk = createRequire(entry).resolve('openclaw/plugin-sdk/cli-argv');
  const { consumeRootOptionToken, getRootOptionAwareCommandPath } = await import(/* @vite-ignore */ pathToFileURL(sdk).href) as {
    consumeRootOptionToken(args: readonly string[], index: number): number;
    getRootOptionAwareCommandPath(argv: readonly string[], depth: number): string[];
  };
  for (let index = 0; index < args.length && args[index] !== '--'; index++) {
    const arg = args[index];
    const [primary, secondary] = getRootOptionAwareCommandPath([process.execPath, entry, ...args.slice(0, index)], 2);
    if ((arg === '--profile' || arg.startsWith('--profile=')) && !(primary === 'qa' && secondary === 'matrix')
      || arg === '--dev' && primary !== 'gateway') return true;
    index += Math.max(0, consumeRootOptionToken(args, index) - 1);
  }
  return false;
}

async function run(): Promise<void> {
  const [entry, ...args] = process.argv.slice(2);
  if (!entry || !isAbsolute(entry) || !lstatSync(entry).isFile()) throw new Error('storage.invalid_cli_entry');
  const bootstrap = defaultStorageBootstrapDirectory();
  assertNoMigration(bootstrap);
  const release = acquireLease(bootstrap, process.pid);
  process.once('exit', release);
  assertNoMigration(bootstrap);
  let environment = process.env;
  if (!await hasNativeStorageSelector(entry, args)) {
    const inspected = inspectStorageConfiguration(bootstrap);
    const configuration = inspected.status === 'configured' ? inspected.configuration
      : await initializeStorageConfiguration({ bootstrap, installDirectory: dirname(dirname(dirname(entry))) });
    const layout = storageLayout(configuration);
    assertStorageDirectory(layout.temp);
    mkdirSync(layout.temp, { recursive: true, mode: 0o700 });
    environment = { ...process.env, ...storageEnvironment(configuration, layout) };
  }
  assertNoMigration(bootstrap);
  const child = spawn(process.execPath, [entry, ...args], {
    stdio: 'inherit',
    shell: false,
    env: { ...environment, ELECTRON_RUN_AS_NODE: '1' },
  });
  const signals: NodeJS.Signals[] = process.platform === 'win32'
    ? ['SIGINT', 'SIGTERM', 'SIGBREAK']
    : ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT'];
  const listeners = signals.map((signal) => {
    const forward = () => { child.kill(signal === 'SIGBREAK' ? 'SIGTERM' : signal); };
    process.on(signal, forward);
    return [signal, forward] as const;
  });
  let releaseChild = () => {};
  const finish = (code: number) => {
    for (const [signal, listener] of listeners) process.off(signal, listener);
    releaseChild();
    release();
    process.off('exit', release);
    process.exitCode = code;
  };
  child.once('error', () => {
    if (child.pid !== undefined) return;
    process.stderr.write('openclaw: could not start the bundled CLI.\n');
    finish(1);
  });
  child.once('exit', (code, signal) => {
    finish(code ?? (signal ? 128 + constants.signals[signal] : 1));
  });
  if (child.pid !== undefined) {
    try {
      releaseChild = acquireLease(bootstrap, child.pid);
    } catch {
      process.stderr.write('openclaw: could not reserve the CLI data location.\n');
      child.kill('SIGKILL');
    }
  }
}

void run().catch((error: unknown) => {
  process.stderr.write((error as Error).message === 'storage.migrating'
    ? 'openclaw: finish the offline data migration before starting the CLI.\n'
    : 'openclaw: could not load the MatchaClaw data location or start the bundled CLI.\n');
  process.exitCode = 1;
});

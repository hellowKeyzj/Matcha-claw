import { lstatSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { inspectStorageConfiguration } from './configuration';
import { initializeStorageConfiguration } from './setup';

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  if (!['inspect', 'apply'].includes(command) || args.length % 2) throw new Error('storage.invalid_arguments');
  const options = new Map<string, string>();
  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];
    const value = args[index + 1];
    if (!['--bootstrap', '--install', ...(command === 'inspect' ? ['--output'] : ['--root'])].includes(flag)
      || options.has(flag) || !value?.trim() || value.includes('\0') || !isAbsolute(value)) throw new Error('storage.invalid_arguments');
    options.set(flag, value);
  }
  const bootstrap = options.get('--bootstrap');
  const installDirectory = options.get('--install');
  if (!bootstrap || !installDirectory) throw new Error('storage.invalid_arguments');
  if (command === 'apply') {
    await initializeStorageConfiguration({ bootstrap, installDirectory, root: options.get('--root') });
    return;
  }
  try {
    lstatSync(join(bootstrap, 'storage-operation.lock'));
    throw new Error('storage.migrating');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const current = inspectStorageConfiguration(bootstrap);
  const path = current.status === 'fresh' ? current.root
    : current.configuration.kind === 'unified' ? current.configuration.root : current.configuration.desktop;
  const output = options.get('--output');
  if (output) writeFileSync(output, Buffer.from(path, 'utf16le'), { flag: 'wx', mode: 0o600 });
  else process.stdout.write(`${path}\n`);
  process.exitCode = current.status === 'configured' ? 0 : current.status === 'legacy' ? 10 : 20;
}

void main().catch((error: unknown) => {
  const message = error instanceof Error && /^storage\.[a-z0-9_.]+$/.test(error.message) ? error.message : 'storage.setup_failed';
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});

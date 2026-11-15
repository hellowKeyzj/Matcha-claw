import { mkdir, open, readdir, readFile, lstat, unlink } from 'node:fs/promises';
import { isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { ordinaryFsPath } from '../../utils/fs-path';
import { ensurePrivateDirectory, replaceFileAtomically } from '../../utils/private-file';
import { assertStorageDirectory, inspectStorageConfiguration } from './configuration';
import { storageLayout, type StorageConfiguration } from './layout';

interface StorageSetupOptions {
  bootstrap: string;
  installDirectory: string;
  root?: string;
}

function absoluteDirectory(path: string): string {
  if (!path.trim() || path.includes('\0') || !isAbsolute(path)) throw new Error('storage.invalid_directory');
  return resolve(ordinaryFsPath(path));
}

function contains(parent: string, path: string): boolean {
  const suffix = relative(parent, path);
  return !suffix || !isAbsolute(suffix) && suffix !== '..' && !suffix.startsWith(`..${sep}`);
}

async function createStorageDirectories(configuration: StorageConfiguration): Promise<void> {
  const directories = [...new Set(Object.values(storageLayout(configuration)))];
  for (const path of directories) assertStorageDirectory(path);
  if (configuration.kind === 'unified') await ensurePrivateDirectory(configuration.root);
  for (const path of directories) {
    if (configuration.kind === 'unified') await ensurePrivateDirectory(path);
    else await mkdir(path, { recursive: true, mode: 0o700 });
  }
}

export async function initializeStorageConfiguration(options: StorageSetupOptions): Promise<StorageConfiguration> {
  const bootstrap = absoluteDirectory(options.bootstrap);
  const install = absoluteDirectory(options.installDirectory);
  assertStorageDirectory(bootstrap);
  await mkdir(bootstrap, { recursive: true, mode: 0o700 });
  const gatePath = join(bootstrap, 'storage-operation.lock');
  const gate = await open(gatePath, 'wx', 0o600).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'EEXIST') throw new Error('storage.migrating');
    throw error;
  });
  const identity = await gate.stat();
  const owner = String(process.pid);
  let written = false;
  const releaseGate = async (): Promise<void> => {
    await gate.close();
    const current = await lstat(gatePath);
    if (!current.isFile() || current.isSymbolicLink() || current.dev !== identity.dev || current.ino !== identity.ino
      || written && await readFile(gatePath, 'utf8') !== owner) throw new Error('storage.operation_gate_changed');
    await unlink(gatePath);
  };
  try {
    await gate.writeFile(owner);
    await gate.sync();
    written = true;
    const current = inspectStorageConfiguration(bootstrap);
    if (current.status === 'configured') return current.configuration;
    let configuration: StorageConfiguration;
    if (current.status === 'legacy') configuration = current.configuration;
    else {
      const root = absoluteDirectory(options.root ?? current.root);
      if (root === parse(root).root || contains(install, root) || contains(root, install)
        || contains(bootstrap, root) || contains(root, bootstrap)) throw new Error('storage.invalid_directory');
      assertStorageDirectory(root);
      try {
        if ((await readdir(root)).length) throw new Error('storage.directory_not_empty');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
      configuration = { version: 1, kind: 'unified', root };
    }
    await createStorageDirectories(configuration);
    await replaceFileAtomically(join(bootstrap, 'storage.json'), `${JSON.stringify(configuration, null, 2)}\n`, async () => {
      const gateInfo = await lstat(gatePath);
      if (gateInfo.dev !== identity.dev || gateInfo.ino !== identity.ino
        || await readFile(gatePath, 'utf8') !== owner) throw new Error('storage.operation_gate_changed');
      try {
        await lstat(join(bootstrap, 'storage.json'));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
        throw error;
      }
      throw new Error('storage.configuration_changed');
    });
    return configuration;
  } finally {
    await releaseGate();
  }
}

import { lstatSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { defaultStorageDataRoot, existingStorageConfiguration, hasExistingStorage, parseStorageConfiguration, storageLayout, type StorageConfiguration } from './layout';

export function assertStorageDirectory(path: string, required = false): void {
  const directory = resolve(path);
  for (let current = directory; ; current = dirname(current)) {
    try {
      const info = lstatSync(current);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('storage.invalid_directory');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || required && current === directory) throw error;
    }
    if (current === dirname(current)) return;
  }
}

export function readStorageConfiguration(bootstrap: string): Readonly<{
  configuration: StorageConfiguration;
  bytes: Buffer;
}> | undefined {
  const file = join(bootstrap, 'storage.json');
  let info;
  try {
    info = lstatSync(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
  if (!info.isFile() || info.isSymbolicLink() || info.size > 16 * 1024) throw new Error('storage.invalid_configuration');
  assertStorageDirectory(bootstrap, true);
  const bytes = readFileSync(file);
  return { configuration: parseStorageConfiguration(JSON.parse(bytes.toString('utf8'))), bytes };
}

export function assertStorageAvailable(configuration: StorageConfiguration): void {
  const paths = storageLayout(configuration);
  if (configuration.kind === 'unified') assertStorageDirectory(configuration.root, true);
  for (const path of [paths.desktop, paths.host, paths.openClaw, paths.matchaAgent]) assertStorageDirectory(path, true);
}

export type StorageConfigurationStatus =
  | Readonly<{ status: 'configured'; configuration: StorageConfiguration }>
  | Readonly<{ status: 'legacy'; configuration: StorageConfiguration }>
  | Readonly<{ status: 'fresh'; root: string }>;

export function inspectStorageConfiguration(bootstrap: string): StorageConfigurationStatus {
  const stored = readStorageConfiguration(bootstrap);
  if (stored) {
    assertStorageAvailable(stored.configuration);
    return { status: 'configured', configuration: stored.configuration };
  }
  const configuration = existingStorageConfiguration(bootstrap);
  if (hasExistingStorage(configuration)) return { status: 'legacy', configuration };
  return { status: 'fresh', root: defaultStorageDataRoot() };
}

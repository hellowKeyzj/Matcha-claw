import { invokeIpc } from '@/lib/api-client';

export type DesktopStorageStatus = {
  directories: {
    desktop: string;
    host: string;
    openClaw: string;
    matchaAgent: string;
  };
} & (
  | { kind: 'unified'; root: string }
  | { kind: 'existing'; root: null }
);

export type DesktopStorageDirectory = 'root' | keyof DesktopStorageStatus['directories'];

export function getDesktopStorageStatus(): Promise<DesktopStorageStatus> {
  return invokeIpc<DesktopStorageStatus>('app:storage-status');
}

export function openDesktopStorageDirectory(directory: DesktopStorageDirectory): Promise<void> {
  return invokeIpc<void>('app:open-storage-directory', directory);
}

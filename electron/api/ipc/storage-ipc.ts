import { ipcMain, shell, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import { realpath, stat } from 'node:fs/promises';
import { getStorageConfiguration, getStorageLayout } from '../../main/storage';

export function registerStorageHandlers(getMainWindow: () => BrowserWindow | null): () => void {
  const assertSender = (event: IpcMainInvokeEvent) => {
    const window = getMainWindow();
    if (!window || window.isDestroyed() || event.sender !== window.webContents
      || event.senderFrame !== window.webContents.mainFrame) {
      throw new Error('Storage settings require the application main frame');
    }
  };
  ipcMain.handle('app:storage-status', (event, ...args: unknown[]) => {
    assertSender(event);
    if (args.length !== 0) throw new Error('Storage status takes no arguments');
    const configuration = getStorageConfiguration();
    const { desktop, host, openClaw, matchaAgent } = getStorageLayout();
    return {
      kind: configuration.kind,
      root: configuration.kind === 'unified' ? configuration.root : null,
      directories: { desktop, host, openClaw, matchaAgent },
    };
  });
  ipcMain.handle('app:open-storage-directory', async (event, ...args: unknown[]) => {
    assertSender(event);
    if (args.length !== 1) throw new Error('Storage directory requires one target');
    const [target] = args;
    let path: string | null;
    switch (target) {
      case 'root': {
        const configuration = getStorageConfiguration();
        path = configuration.kind === 'unified' ? configuration.root : null;
        break;
      }
      case 'desktop':
      case 'host':
      case 'openClaw':
      case 'matchaAgent':
        path = getStorageLayout()[target];
        break;
      default:
        throw new Error('Storage directory target is invalid');
    }
    if (!path) throw new Error('Storage directory is unavailable');
    try {
      const directory = await realpath(path);
      if (!(await stat(directory)).isDirectory() || await shell.openPath(directory) !== '') {
        throw new Error('Storage directory could not be opened');
      }
    } catch {
      throw new Error('Storage directory could not be opened');
    }
  });
  return () => {
    ipcMain.removeHandler('app:storage-status');
    ipcMain.removeHandler('app:open-storage-directory');
  };
}

import { app, BrowserWindow, dialog, ipcMain, nativeTheme, type IpcMainInvokeEvent } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { initializeStorageConfiguration } from './setup';
import type { StorageSetupConfirmation, StorageSetupState } from './setup-contract';

export async function chooseInitialStorage(options: { bootstrap: string; installDirectory: string; root: string }): Promise<boolean> {
  await app.whenReady();
  const page = join(__dirname, 'storage/setup/index.html');
  const entryUrl = pathToFileURL(page).href;
  const window = new BrowserWindow({
    title: 'MatchaClaw', width: 640, height: 420, useContentSize: true,
    show: false, resizable: false, maximizable: false, fullscreenable: false, autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/storage-setup.js'), partition: 'storage-setup',
      nodeIntegration: false, contextIsolation: true, sandbox: true, devTools: false, spellcheck: false,
    },
  });
  const contents = window.webContents;
  const session = contents.session;
  const language = app.getLocale().split('-')[0];
  const locale = language === 'zh' || language === 'ja' || language === 'ru' ? language : 'en';
  let selectedRoot = options.root;
  let failed = false;
  let busy: 'choose' | 'confirm' | undefined;
  let settled = false;
  let failure: Error | undefined;
  const state = (): StorageSetupState => ({ root: selectedRoot, locale, dark: nativeTheme.shouldUseDarkColors, failed });

  return new Promise<boolean>((resolve, reject) => {
    const channels: string[] = [];
    const cleanup = (): boolean => {
      if (settled) return false;
      settled = true;
      for (const channel of channels) ipcMain.removeHandler(channel);
      app.removeListener('before-quit', onQuit);
      window.removeListener('close', onClose);
      window.removeListener('closed', onClosed);
      contents.removeListener('will-navigate', preventNavigation);
      contents.removeListener('will-frame-navigate', preventNavigation);
      contents.removeListener('did-start-navigation', onNavigation);
      contents.removeListener('preload-error', onPreloadError);
      contents.removeListener('render-process-gone', onRendererGone);
      session.removeListener('will-download', preventNavigation);
      session.setPermissionCheckHandler(null);
      session.setPermissionRequestHandler(null);
      if (!window.isDestroyed()) window.destroy();
      return true;
    };
    const complete = (completed: boolean): void => { if (cleanup()) resolve(completed); };
    const fail = (error: unknown): void => {
      if (settled) return;
      failure = error instanceof Error ? error : new Error('storage.setup_unavailable');
      // Keep the commit outcome authoritative even if its renderer disappears.
      if (busy !== 'confirm' && cleanup()) reject(failure);
    };
    const assertSender = (event: IpcMainInvokeEvent): void => {
      if (settled || window.isDestroyed() || contents.isDestroyed() || event.sender !== contents
        || event.senderFrame !== contents.mainFrame || event.senderFrame.url !== entryUrl) {
        throw new Error('storage.setup_unavailable');
      }
    };
    const preventNavigation = (event: Electron.Event): void => { event.preventDefault(); };
    const onNavigation = (details: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>): void => {
      if (!settled && (!details.isMainFrame || details.url !== entryUrl)) {
        contents.stop();
        fail(new Error('storage.setup_unavailable'));
      }
    };
    const onClose = (event: Electron.Event): void => { if (busy === 'confirm') event.preventDefault(); };
    const onQuit = (event: Electron.Event): void => { if (busy === 'confirm') event.preventDefault(); };
    const onClosed = (): void => {
      if (busy === 'confirm') fail(new Error('storage.setup_unavailable'));
      else complete(false);
    };
    const onPreloadError = (_event: Electron.Event, _path: string, error: Error): void => { fail(error); };
    const onRendererGone = (): void => { fail(new Error('storage.setup_unavailable')); };

    try {
      window.setMenu(null);
      contents.on('will-navigate', preventNavigation);
      contents.on('will-frame-navigate', preventNavigation);
      contents.on('did-start-navigation', onNavigation);
      contents.on('preload-error', onPreloadError);
      contents.on('render-process-gone', onRendererGone);
      contents.setWindowOpenHandler(() => ({ action: 'deny' }));
      session.setPermissionCheckHandler(() => false);
      session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
      session.on('will-download', preventNavigation);
      app.on('before-quit', onQuit);
      window.on('close', onClose);
      window.once('closed', onClosed);
      const handlers = {
        'storage-setup:state': (event: IpcMainInvokeEvent) => { assertSender(event); return state(); },
        'storage-setup:choose': async (event: IpcMainInvokeEvent): Promise<StorageSetupState> => {
          assertSender(event);
          if (busy) return state();
          busy = 'choose';
          try {
            const selection = await dialog.showOpenDialog(window, {
              defaultPath: selectedRoot, properties: ['openDirectory', 'createDirectory', 'promptToCreate'],
            });
            if (!settled && !window.isDestroyed() && !selection.canceled && selection.filePaths[0]) {
              selectedRoot = selection.filePaths[0];
              failed = false;
            }
          } catch {
            if (!settled) failed = true;
          } finally { busy = undefined; }
          return state();
        },
        'storage-setup:confirm': async (event: IpcMainInvokeEvent): Promise<StorageSetupConfirmation> => {
          assertSender(event);
          if (busy) return { completed: false };
          busy = 'confirm';
          failed = false;
          try {
            await initializeStorageConfiguration({ ...options, root: selectedRoot });
            complete(true);
            return { completed: true };
          } catch {
            if (!settled) failed = true;
            return { completed: false };
          } finally {
            busy = undefined;
            if (failure) fail(failure);
          }
        },
        'storage-setup:cancel': (event: IpcMainInvokeEvent) => { assertSender(event); window.close(); },
      };
      for (const [channel, handler] of Object.entries(handlers)) {
        ipcMain.handle(channel, handler);
        channels.push(channel);
      }
      void window.loadFile(page).then(() => { if (!settled && !window.isDestroyed()) window.show(); }).catch(fail);
    } catch (error) { fail(error); }
  });
}

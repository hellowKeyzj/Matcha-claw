import { app, dialog } from 'electron';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, rmSync, unlinkSync } from 'node:fs';
import { dirname, join, parse, resolve } from 'node:path';
import { acquireProcessInstanceFileLock } from '../lifecycle/instance-lock';
import { assertStorageDirectory, inspectStorageConfiguration } from './configuration';
import { storageEnvironment, storageLayout, type StorageConfiguration, type StorageLayout } from './layout';
import { initializeStorageConfiguration } from './setup';

let configuration: StorageConfiguration | undefined;
let layout: StorageLayout | undefined;
let bootstrapDirectory: string;

export function getStorageBootstrapDirectory(): string {
  return bootstrapDirectory;
}

export function getStorageConfiguration(): StorageConfiguration {
  if (!configuration) throw new Error('storage.not_initialized');
  return configuration;
}

export function getStorageLayout(): StorageLayout {
  if (!layout) throw new Error('storage.not_initialized');
  return layout;
}

const messages = {
  en: { error: 'The data folder is unavailable. Check the drive, folder permissions, and storage.json. Existing data has not been reset.', migrating: 'Close the offline migration before starting MatchaClaw.' },
  zh: { error: '数据目录不可用。请检查磁盘、目录权限和 storage.json；现有数据不会被重置。', migrating: '离线迁移尚未结束，请结束迁移后再启动 MatchaClaw。' },
  ja: { error: 'データフォルダーを利用できません。ドライブ、アクセス権、storage.json を確認してください。既存のデータはリセットされていません。', migrating: 'オフライン移行を終了してから MatchaClaw を起動してください。' },
  ru: { error: 'Папка данных недоступна. Проверьте диск, права доступа и storage.json. Существующие данные не сброшены.', migrating: 'Завершите автономный перенос перед запуском MatchaClaw.' },
};

function text(): typeof messages.en {
  const language = app.getLocale().split('-')[0] as keyof typeof messages;
  return messages[language] ?? messages.en;
}

function applyStorage(selected: StorageConfiguration): void {
  const paths = storageLayout(selected);
  if (process.platform === 'win32' && !existsSync(parse(paths.desktop).root)) throw new Error('storage.missing_drive');
  const directories = [...new Set(Object.values(paths))];
  for (const path of directories) assertStorageDirectory(path);
  for (const path of directories) mkdirSync(path, { recursive: true, mode: 0o700 });
  const writeCheck = join(paths.temp, `startup-${process.pid}`);
  const fd = openSync(writeCheck, 'wx', 0o600);
  closeSync(fd);
  unlinkSync(writeCheck);
  configuration = selected;
  layout = paths;
  app.setPath('userData', paths.desktop);
  app.setPath('sessionData', paths.desktop);
  app.setAppLogsPath(paths.logs);
  app.setPath('temp', paths.temp);
  Object.assign(process.env, storageEnvironment(selected, paths));
}

function exitStorageFailure(error: unknown): void {
  void app.whenReady().then(() => {
    dialog.showErrorBox('MatchaClaw', (error as Error).message === 'storage.migrating' ? text().migrating : text().error);
    app.quit();
  });
}

export function initializeStorage(): boolean {
  const bootstrap = app.getPath('userData');
  bootstrapDirectory = bootstrap;
  const e2eDirectory = process.env.MATCHACLAW_E2E_USER_DATA_DIR?.trim();
  if (process.env.MATCHACLAW_E2E === '1' && e2eDirectory) {
    configuration = { version: 1, kind: 'existing', desktop: resolve(e2eDirectory), openClaw: resolve(join(e2eDirectory, 'openclaw')), matchaAgent: resolve(join(e2eDirectory, 'matcha-agent')) };
    applyStorage(configuration);
    return true;
  }
  if (!app.requestSingleInstanceLock()) { app.exit(0); return false; }
  const lock = acquireProcessInstanceFileLock({ userDataDir: bootstrap, lockName: 'matchaclaw', force: true });
  if (!lock.acquired) { app.exit(0); return false; }
  process.once('exit', lock.release);
  app.once('will-quit', lock.release);
  try {
    if (existsSync(join(bootstrap, 'storage-operation.lock'))) throw new Error('storage.migrating');
    const inspected = inspectStorageConfiguration(bootstrap);
    if (inspected.status === 'configured') {
      applyStorage(inspected.configuration);
      return true;
    }
    // Setup may await OS permissions; relaunch applies storage before Electron is ready.
    const installDirectory = app.isPackaged ? dirname(process.execPath) : app.getAppPath();
    if (inspected.status === 'fresh') {
      // Chromium can write its default session before asynchronous setup finishes.
      const profile = mkdtempSync(join(app.getPath('temp'), 'matchaclaw-setup-'));
      app.setPath('userData', profile);
      app.setPath('sessionData', profile);
      process.once('exit', () => {
        try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chromium may still hold temporary files during exit. */ }
      });
    }
    void (async () => {
      if (inspected.status === 'fresh' && (process.platform === 'darwin' || process.platform === 'linux')) {
        const { chooseInitialStorage } = await import('./first-run');
        if (!await chooseInitialStorage({ bootstrap, installDirectory, root: inspected.root })) {
          app.quit();
          return;
        }
      } else {
        await initializeStorageConfiguration({ bootstrap, installDirectory });
      }
      await app.whenReady();
      app.relaunch();
      app.quit();
    })().catch(exitStorageFailure);
    return false;
  } catch (error) {
    exitStorageFailure(error);
    return false;
  }
}

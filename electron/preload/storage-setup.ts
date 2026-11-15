import { contextBridge, ipcRenderer } from 'electron';
import type { StorageSetupApi } from '../main/storage/setup-contract';

const api: StorageSetupApi = {
  getState: () => ipcRenderer.invoke('storage-setup:state'),
  choose: () => ipcRenderer.invoke('storage-setup:choose'),
  confirm: () => ipcRenderer.invoke('storage-setup:confirm'),
  cancel: () => ipcRenderer.invoke('storage-setup:cancel'),
};

contextBridge.exposeInMainWorld('storageSetup', Object.freeze(api));

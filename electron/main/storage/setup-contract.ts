export interface StorageSetupState {
  root: string;
  locale: 'en' | 'zh' | 'ja' | 'ru';
  dark: boolean;
  failed: boolean;
}

export interface StorageSetupConfirmation {
  completed: boolean;
}

export interface StorageSetupApi {
  getState(): Promise<StorageSetupState>;
  choose(): Promise<StorageSetupState>;
  confirm(): Promise<StorageSetupConfirmation>;
  cancel(): Promise<void>;
}

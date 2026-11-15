import type { StorageSetupApi, StorageSetupState } from '../setup-contract';

declare global {
  interface Window {
    storageSetup: StorageSetupApi;
  }
}
const api = window.storageSetup;

const WORDS = {
  en: {
    title: 'Data location',
    description: 'Your chats, settings, and plugins will be saved here.',
    choose: 'Change location', confirm: 'Continue', cancel: 'Quit', location: 'Save to',
    failed: 'Couldn’t use this location. Try again or choose another folder.',
  },
  zh: {
    title: '数据存放位置',
    description: '聊天记录、设置和插件将保存在这里。',
    choose: '更改位置', confirm: '继续', cancel: '退出', location: '保存至',
    failed: '无法使用此位置，请重试或更改位置。',
  },
  ja: {
    title: 'データの保存先',
    description: 'チャット履歴、設定、プラグインはここに保存されます。',
    choose: '保存先を変更', confirm: '続ける', cancel: '終了', location: '保存先',
    failed: 'この場所を使用できません。もう一度試すか、別のフォルダーを選んでください。',
  },
  ru: {
    title: 'Место хранения данных',
    description: 'Здесь будут храниться история чатов, настройки и плагины.',
    choose: 'Изменить папку', confirm: 'Продолжить', cancel: 'Выйти', location: 'Сохранять в',
    failed: 'Не удалось использовать эту папку. Повторите попытку или выберите другую.',
  },
};

const page = document.querySelector('main')!;
const heading = document.getElementById('heading')!;
const description = document.getElementById('description')!;
const directory = document.getElementById('location')!;
const directoryLabel = document.getElementById('location-label')!;
const confirmLabel = document.getElementById('confirm-label')!;
const error = document.getElementById('error')!;
const buttons = {
  choose: document.getElementById('choose') as HTMLButtonElement,
  confirm: document.getElementById('confirm') as HTMLButtonElement,
  cancel: document.getElementById('cancel') as HTMLButtonElement,
};
let state: StorageSetupState | undefined;
let pending = false;

function showFailure(failed: boolean): void {
  const message = WORDS[state?.locale ?? 'en'].failed;
  if (failed && error.textContent !== message) error.textContent = message;
  if (error.hidden === failed) error.hidden = !failed;
}

function render(next: StorageSetupState): void {
  if (state?.locale !== next.locale) {
    const words = WORDS[next.locale];
    document.documentElement.lang = next.locale;
    document.title = words.title;
    heading.textContent = words.title;
    description.textContent = words.description;
    buttons.choose.textContent = words.choose;
    confirmLabel.textContent = words.confirm;
    buttons.cancel.textContent = words.cancel;
    directoryLabel.textContent = words.location;
  }
  if (state?.dark !== next.dark) document.documentElement.classList.toggle('dark', next.dark);
  if (state?.root !== next.root) {
    directory.textContent = next.root;
    directory.hidden = false;
  }
  state = next;
  showFailure(next.failed);
}

function setPending(value: boolean): void {
  pending = value;
  page.setAttribute('aria-busy', String(value));
  buttons.choose.disabled = value;
  buttons.confirm.disabled = value || !state;
  buttons.cancel.disabled = value;
}

async function perform(action: 'load' | keyof typeof buttons): Promise<void> {
  if (pending) return;
  setPending(true);
  try {
    if (action === 'cancel') {
      await api.cancel();
      return;
    }
    if (action === 'confirm' && (await api.confirm()).completed) return;
    render(await (action === 'choose' ? api.choose() : api.getState()));
  } catch {
    showFailure(true);
  }
  setPending(false);
  const focus = action === 'load' ? (state ? buttons.confirm : buttons.choose) : buttons[action];
  focus.focus();
}

buttons.choose.addEventListener('click', () => { void perform('choose'); });
buttons.confirm.addEventListener('click', () => { void perform('confirm'); });
buttons.cancel.addEventListener('click', () => { void perform('cancel'); });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    void perform('cancel');
  }
});
void perform('load');

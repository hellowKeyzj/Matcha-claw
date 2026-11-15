import type { Answerable } from '@serenity-js/core';
import { Ensure, equals, matches, not } from '@serenity-js/assertions';
import { Check, Task, Wait } from '@serenity-js/core';
import { Clear, Click, Enter, Navigate, Press, Text, isActive, isEnabled } from '@serenity-js/web';
import { ObserveQuickPhrases, RememberQuickPhrases, RestoreQuickPhraseDraft } from '../interactions/quick-phrases.interaction.js';
import { ChatPage } from '../pages/chat.page.js';
import { QuickPhrasesPage } from '../pages/quick-phrases.page.js';
import { ChatInputValue } from '../questions/chat.question.js';
import { OwnedQuickPhrases, QuickPhraseComposerText, QuickPhraseDraft, QuickPhraseTexts, QuickPhrasesWereSaved } from '../questions/quick-phrases.question.js';
import { EnterChat } from './chat.task.js';

const OpenQuickPhraseList = () => Task.where('#actor opens Quick phrases through the normal composer menu',
  Click.on(QuickPhrasesPage.more), Wait.until(QuickPhrasesPage.menus.count(), equals(1)), Click.on(QuickPhrasesPage.menu),
  Wait.until(QuickPhrasesPage.dialogs.count(), equals(1)),
  Ensure.that(Text.of(QuickPhrasesPage.heading), matches(/^(快捷短语|Quick phrases|定型文|Быстрые фразы)$/)),
);
const CloseQuickPhraseList = () => Task.where('#actor closes Quick phrases and regains composer focus',
  Click.on(QuickPhrasesPage.close), Wait.until(QuickPhrasesPage.dialogs.count(), equals(0)), Wait.until(ChatPage.input, isActive()),
);
const OpenQuickPhraseForm = () => Task.where('#actor starts a fresh phrase with blank save disabled',
  Click.on(QuickPhrasesPage.add), Wait.until(QuickPhrasesPage.drafts.count(), equals(1)),
  Ensure.that(QuickPhraseDraft(), equals('')), Ensure.that(QuickPhrasesPage.save, not(isEnabled())),
);
const SaveQuickPhrase = (text: Answerable<string>) => Task.where('#actor saves one owned phrase through the form',
  OpenQuickPhraseForm(), Enter.theValue(text).into(QuickPhrasesPage.draft), Ensure.that(QuickPhrasesPage.save, isEnabled()),
  Click.on(QuickPhrasesPage.save), Wait.until(QuickPhrasesPage.drafts.count(), equals(0)),
);

export const OpenQuickPhrasesJourney = () => Task.where('#actor captures an empty dedicated list before cancelling an unsaved phrase',
  EnterChat(), RememberQuickPhrases(), OpenQuickPhraseList(), Ensure.that(QuickPhrasesPage.entries.count(), equals(0)),
  Ensure.that(Text.of(QuickPhrasesPage.empty), matches(/^(还没有快捷短语，点击“新增短语”添加。|No saved phrases. Choose “Add phrase” to create one.|定型文がありません。「定型文を追加」で作成してください。|Сохранённых фраз нет. Нажмите «Добавить фразу».)$/u)),
  OpenQuickPhraseForm(), Enter.theValue('   ').into(QuickPhrasesPage.draft), Ensure.that(QuickPhrasesPage.save, not(isEnabled())),
  Enter.theValue(OwnedQuickPhrases().first).into(QuickPhrasesPage.draft), Click.on(QuickPhrasesPage.cancel),
  Wait.until(QuickPhrasesPage.drafts.count(), equals(0)), Ensure.that(QuickPhrasesPage.entries.count(), equals(0)), ObserveQuickPhrases([]),
);
export const SaveAndReorderQuickPhrases = () => Task.where('#actor saves trimmed phrases and moves the exact persisted identities in both directions',
  SaveQuickPhrase(OwnedQuickPhrases().first.as(text => `  ${text}  `)),
  Wait.until(QuickPhraseTexts(), equals(OwnedQuickPhrases().as(({ first }) => [first]))), ObserveQuickPhrases(OwnedQuickPhrases().as(({ first }) => [first])),
  SaveQuickPhrase(OwnedQuickPhrases().second),
  Wait.until(QuickPhraseTexts(), equals(OwnedQuickPhrases().as(({ first, second }) => [first, second]))),
  Ensure.that(QuickPhrasesPage.up(OwnedQuickPhrases().first), not(isEnabled())), Ensure.that(QuickPhrasesPage.down(OwnedQuickPhrases().second), not(isEnabled())),
  Click.on(QuickPhrasesPage.up(OwnedQuickPhrases().second)),
  Wait.until(QuickPhraseTexts(), equals(OwnedQuickPhrases().as(({ first, second }) => [second, first]))), ObserveQuickPhrases(OwnedQuickPhrases().as(({ first, second }) => [second, first])),
  Click.on(QuickPhrasesPage.down(OwnedQuickPhrases().second)),
  Wait.until(QuickPhraseTexts(), equals(OwnedQuickPhrases().as(({ first, second }) => [first, second]))), ObserveQuickPhrases(OwnedQuickPhrases().as(({ first, second }) => [first, second])),
  Click.on(QuickPhrasesPage.up(OwnedQuickPhrases().second)),
  Wait.until(QuickPhraseTexts(), equals(OwnedQuickPhrases().as(({ first, second }) => [second, first]))), CloseQuickPhraseList(),
);
export const ReloadAndApplyQuickPhrase = () => Task.where('#actor reloads the saved order, then replaces selected text without sending a message',
  Navigate.reloadPage(), EnterChat(), RestoreQuickPhraseDraft(), OpenQuickPhraseList(),
  Wait.until(QuickPhraseTexts(), equals(OwnedQuickPhrases().as(({ first, second }) => [second, first]))), ObserveQuickPhrases(OwnedQuickPhrases().as(({ first, second }) => [second, first])),
  CloseQuickPhraseList(), Enter.theValue(QuickPhraseComposerText()).into(ChatPage.input),
  Press.the('Control', 'End'), Press.the('Control', 'Shift', 'ArrowLeft'), OpenQuickPhraseList(), Click.on(QuickPhrasesPage.apply(OwnedQuickPhrases().first)),
  Wait.until(QuickPhrasesPage.dialogs.count(), equals(0)), Wait.until(ChatPage.input, isActive()),
  Wait.until(ChatInputValue(), equals(OwnedQuickPhrases().first.as(text => `head ${text}`))),
);
export const RestoreQuickPhrases = () => Task.where('#actor deletes only the two exact owned phrases and draft, preserving all original native conversations',
  Check.whether(QuickPhrasesWereSaved(), equals(true)).andIfSo(
    Check.whether(QuickPhrasesPage.dialogs.count(), equals(0)).andIfSo().otherwise(CloseQuickPhraseList()),
    Check.whether(QuickPhrasesPage.menus.count(), equals(0)).andIfSo().otherwise(Press.the('Escape'), Wait.until(QuickPhrasesPage.menus.count(), equals(0))),
    OpenQuickPhraseList(),
    Check.whether(QuickPhrasesPage.ownedEntries(OwnedQuickPhrases().first).count(), equals(0)).andIfSo().otherwise(
      Ensure.that(QuickPhrasesPage.ownedEntries(OwnedQuickPhrases().first).count(), equals(1)), Click.on(QuickPhrasesPage.remove(OwnedQuickPhrases().first)),
      Wait.until(QuickPhrasesPage.ownedEntries(OwnedQuickPhrases().first).count(), equals(0)),
    ),
    Check.whether(QuickPhrasesPage.ownedEntries(OwnedQuickPhrases().second).count(), equals(0)).andIfSo().otherwise(
      Ensure.that(QuickPhrasesPage.ownedEntries(OwnedQuickPhrases().second).count(), equals(1)), Click.on(QuickPhrasesPage.remove(OwnedQuickPhrases().second)),
      Wait.until(QuickPhrasesPage.ownedEntries(OwnedQuickPhrases().second).count(), equals(0)),
    ),
    Ensure.that(QuickPhrasesPage.entries.count(), equals(0)), CloseQuickPhraseList(),
    Check.whether(ChatInputValue(), equals('')).andIfSo().otherwise(
      Check.whether(ChatInputValue(), equals(QuickPhraseComposerText())).andIfSo().otherwise(Ensure.that(ChatInputValue(), equals(OwnedQuickPhrases().first.as(text => `head ${text}`)))),
      Clear.theValueOf(ChatPage.input),
    ),
    RestoreQuickPhraseDraft(), ObserveQuickPhrases([], true),
  ),
);

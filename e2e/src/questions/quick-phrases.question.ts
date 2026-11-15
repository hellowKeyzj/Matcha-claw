import { notes } from '@serenity-js/core';
import { Text, Value } from '@serenity-js/web';
import { QuickPhrasesPage } from '../pages/quick-phrases.page.js';

type Phrases = { first: string; second: string };
export const OwnedQuickPhrases = () => notes<{ quickPhrases: Phrases }>().get('quickPhrases');
export const QuickPhrasesWereSaved = () => notes().has('quickPhrases');
export const QuickPhraseTexts = () => Text.ofAll(QuickPhrasesPage.entries);
export const QuickPhraseDraft = () => Value.of(QuickPhrasesPage.draft);
export const QuickPhraseComposerText = () => 'head tail';

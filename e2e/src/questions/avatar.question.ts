import { notes } from '@serenity-js/core';
import { AppearancePage } from '../pages/appearance.page.js';

type AvatarNotes = { avatarBaselineSaved: boolean; avatarMatches: boolean; avatarNeedsCleanup: boolean };
export const AvatarBaselineWasSaved = () => notes<AvatarNotes>().has('avatarBaselineSaved');
export const AvatarMatches = () => notes<AvatarNotes>().get('avatarMatches');
export const AvatarNeedsCleanup = () => notes<AvatarNotes>().get('avatarNeedsCleanup');
export const AvatarPreviewCount = () => AppearancePage.avatarPreviews.count();
export const AvatarClearIsEnabled = () => AppearancePage.clearAvatar.isEnabled();

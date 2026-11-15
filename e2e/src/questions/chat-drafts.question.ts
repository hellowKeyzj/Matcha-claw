import { notes } from '@serenity-js/core';

type PeerDraftNotes = { chatPeerDrafts: { openclaw: string; matcha: string }; chatPeerDraftsSidebarVisible: boolean };
export const PeerDraftsWereSaved = () => notes<PeerDraftNotes>().has('chatPeerDrafts');
export const PeerDraftSidebarWasVisible = () => notes<PeerDraftNotes>().get('chatPeerDraftsSidebarVisible');
export const PeerDraftLine = (runtime: 'openclaw' | 'matcha-agent') => notes<PeerDraftNotes>().get('chatPeerDrafts')
  .as(drafts => runtime === 'openclaw' ? drafts.openclaw : drafts.matcha);

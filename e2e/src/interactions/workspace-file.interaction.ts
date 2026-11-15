import { Interaction, notes } from '@serenity-js/core';
import { CallLog } from '../abilities/call-log.ability.js';
import { Subagents } from '../abilities/subagents.ability.js';
import { UseChat } from '../abilities/use-chat.ability.js';

type WorkspaceAuditNotes = { workspaceAudit: string | null };

export const AnchorWorkspaceFileReads = () => Interaction.where('#actor records the current native workspace audit position', async actor => {
  await notes<WorkspaceAuditNotes>().set('workspaceAudit', await actor.abilityTo(CallLog).auditHead('workspace')).performAs(actor);
});

export const AuditWorkspaceFileReads = (kind: Parameters<Subagents['recordWorkspaceFileAudit']>[0]) => Interaction.where('#actor records the original native workspace calls without replaying file operations', async actor => {
  const log = actor.abilityTo(CallLog);
  const anchor = await actor.answer(notes<WorkspaceAuditNotes>().get('workspaceAudit'));
  const pages = (await log.auditSince('workspace', anchor)).map(page => ({
    ...page, items: page.items.map(({ callId, command, status, start, end, detail }) => ({ callId, command, status, start, end, detail })),
  }));
  await actor.abilityTo(Subagents).recordWorkspaceFileAudit(kind, anchor, pages);
});

export const RememberWorkspaceDraft = () => Interaction.where('#actor records the original empty Agent draft and native catalogs', actor =>
  actor.abilityTo(UseChat).rememberOriginalAgentDraft());

export const RestoreWorkspaceDraft = (evidence: Parameters<UseChat['restoreOriginalAgentDraft']>[0]) => Interaction.where('#actor restores the original draft and its unchanged native catalogs', actor =>
  actor.abilityTo(UseChat).restoreOriginalAgentDraft(evidence));

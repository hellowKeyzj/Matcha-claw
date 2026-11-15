import { equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Select } from '@serenity-js/web';
import { ObserveTeamStartWebhook, PrepareTeamCanvas, PrepareTeamNodeDraft } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive, TeamNodeDraft } from '../questions/team-boundaries.question.js';

export const ExerciseOwnedTeamStartWebhookDraft = () => Task.where('#actor previews normalized Webhook routes and public URLs, rejects invalid saves and discards all drafts without registering an endpoint or copying a token',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamNodeDraft(),
  notes().set('teamNodeEditorOwned', true), Click.on(TeamBoundariesPage.canvasNode(TeamNodeDraft().selector)),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Select.value('webhook').from(TeamBoundariesPage.nodeTrigger), ObserveTeamStartWebhook('empty'),
  Enter.theValue(' ///e2e-preview/// ').into(TeamBoundariesPage.nodeWebhookPath), ObserveTeamStartWebhook('path-preview'),
  Enter.theValue('https://e2e.example.invalid/root///').into(TeamBoundariesPage.nodeWebhookBaseUrl), ObserveTeamStartWebhook('public-preview'),
  Enter.theValue('file:///e2e-preview').into(TeamBoundariesPage.nodeWebhookBaseUrl), ObserveTeamStartWebhook('invalid-base'),
  Enter.theValue('https://e2e.example.invalid/root///').into(TeamBoundariesPage.nodeWebhookBaseUrl),
  Enter.theValue('e2e/../blocked').into(TeamBoundariesPage.nodeWebhookPath), ObserveTeamStartWebhook('invalid-path'),
  Click.on(TeamBoundariesPage.saveNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamStartWebhook('invalid-save-rejected'),
  Clear.theValueOf(TeamBoundariesPage.nodeWebhookPath), Click.on(TeamBoundariesPage.saveNode),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamStartWebhook('empty-save-rejected'),
  Click.on(TeamBoundariesPage.cancelNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  Click.on(TeamBoundariesPage.canvasNode(TeamNodeDraft().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamStartWebhook('reopened'),
  Select.value('webhook').from(TeamBoundariesPage.nodeTrigger), ObserveTeamStartWebhook('reopened-webhook'),
  Click.on(TeamBoundariesPage.cancelNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
);

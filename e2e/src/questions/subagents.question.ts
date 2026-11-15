import { Question, notes } from '@serenity-js/core';
import { Attribute, Selected, Text, Value } from '@serenity-js/web';
import { AccountPage } from '../pages/account.page.js';
import { AgentPage } from '../pages/agent.page.js';
import { SubagentsPage } from '../pages/subagents.page.js';

type SubagentNotes = {
  subagentsBoundary: { ids: string[]; missingAgentId: string; requestedAgentId: string; support: { supportType: string; reason?: string }; redacted: boolean };
  subagentsNative: { nativeRosterReady: boolean; defaultId: string; rejected: unknown; redacted: boolean };
  subagentsDeletedRoute: { rejected: boolean; message?: string; redacted: boolean };
  subagentsTemplate: { knownId: string; detailId: string; redacted: boolean };
  subagentsConfiguration: { skillMode: string; skillKeys: string[]; toolMode: string; toolPolicy: unknown; redacted: boolean };
  subagentsSkillKey: string; subagentsSkillLabel: string; subagentsRecoveryId: string;
};

type DraftNotes = {
  agentDraft: { name: string; description: string; model: string; openclaw: string; matcha: string };
  agentDraftUi: { runtime: string; search: string; list: boolean; sidebarCollapsed: boolean };
};

export const AgentDraftWasPrepared = () => notes<DraftNotes>().has('agentDraft');
export const AgentDraftUiWasSaved = () => notes<DraftNotes>().has('agentDraftUi');
export const AgentDraftName = () => notes<DraftNotes>().get('agentDraft').name;
export const AgentDraftDescription = () => notes<DraftNotes>().get('agentDraft').description;
export const AgentDraftModel = () => notes<DraftNotes>().get('agentDraft').model;
export const AgentDraftExistingId = (runtime: 'openclaw' | 'matcha-agent') => notes<DraftNotes>().get('agentDraft').as(draft => runtime === 'openclaw' ? draft.openclaw : draft.matcha);
export const AgentDraftOriginalUi = () => notes<DraftNotes>().get('agentDraftUi');
export const AgentDraftRuntime = () => Attribute.called('aria-label').of(AgentPage.selectedRuntime);
export const AgentDraftUiState = () => Question.about('Agent management selection, search, view and sidebar before draft changes', async actor => ({
  runtime: await actor.answer(AgentDraftRuntime()), search: await actor.answer(Value.of(AgentPage.search)),
  list: await actor.answer(Attribute.called('aria-pressed').of(AgentPage.listView)) === 'true',
  sidebarCollapsed: await actor.answer(notes<{ agentDraftSidebarCollapsed: boolean }>().get('agentDraftSidebarCollapsed')),
}));
export const AgentDraftSidebarCollapsed = () => AccountPage.expandSidebar.isVisible();
export const AgentDraftAvatarLabel = (index: number) => Attribute.called('aria-label').of(AgentPage.avatarOption(index));
export const AgentDraftSelectedAvatar = () => Attribute.called('aria-label').of(AgentPage.selectedAvatar);
export const AgentDraftImageSource = () => Attribute.called('src').of(AgentPage.avatarImage(0));
export const AgentDraftImageHasChanged = (note: string) => Question.about('the first avatar image source differs from its previous style or batch', async actor =>
  await actor.answer(AgentDraftImageSource()) !== await actor.answer(notes<Record<string, string>>().get(note)),
);
export const AgentDraftObservation = () => Question.about('the complete visible Agent draft and avatar option sources', async actor => ({
  runtimeName: await actor.answer(AgentDraftRuntime()), name: await actor.answer(Value.of(AgentPage.name)),
  description: await actor.answer(Value.of(AgentPage.description)), model: await actor.answer(Value.of(AgentPage.model)),
  initialModel: await actor.answer(notes<{ agentDraftInitialModel: string }>().get('agentDraftInitialModel')),
  workspaceReadOnly: await actor.answer(Attribute.called('readonly').of(AgentPage.workspace)) !== null,
  duplicateNames: await actor.answer(AgentPage.duplicateNames.count()), enabled: await actor.answer(AgentPage.create.isEnabled()),
  tabs: await actor.answer(AgentPage.createTabs.count()), selectedAvatar: await actor.answer(AgentDraftSelectedAvatar()),
  avatars: await Promise.all(Array.from({ length: await actor.answer(AgentPage.avatarOptions.count()) }, async (_, index) => ({
    label: await actor.answer(AgentDraftAvatarLabel(index)), src: await actor.answer(Attribute.called('src').of(AgentPage.avatarImage(index))),
  }))),
}));

type TemplateNotes = {
  agentTemplates: { id: string; category: string; categoryCount: number; total: number; name: string; model: string };
  agentTemplateOriginalUi: { search: string; category: string; list: boolean };
  agentTemplateOriginalTab: string | null; agentTemplateOriginalRuntime: string | null;
  agentTemplateSidebarCollapsed: boolean;
};
export const AgentTemplatesWerePrepared = () => notes<TemplateNotes>().has('agentTemplates');
export const AgentTemplateUiWasSaved = () => notes<TemplateNotes>().has('agentTemplateOriginalUi');
export const AgentTemplateTarget = () => notes<TemplateNotes>().get('agentTemplates');
export const AgentTemplateOriginalUi = () => notes<TemplateNotes>().get('agentTemplateOriginalUi');
export const AgentTemplateOriginalTab = () => notes<TemplateNotes>().get('agentTemplateOriginalTab');
export const AgentTemplateOriginalRuntime = () => notes<TemplateNotes>().get('agentTemplateOriginalRuntime').as(name => {
  if (!name) throw new Error('The original Agent template runtime must be explicitly selected');
  return name;
});
export const AgentTemplateSidebarWasCollapsed = () => notes<TemplateNotes>().get('agentTemplateSidebarCollapsed');
export const AgentTemplateSelectedTab = () => Attribute.called('data-state').of(SubagentsPage.templatesTab);
export const AgentTemplateFilteredCount = () => Text.of(SubagentsPage.templateCount).as(text => Number(text.replace(/\D/g, '')));
export const AgentTemplateUiState = () => Question.about('template search, category and presentation before changes', async actor => ({
  search: await actor.answer(Value.of(SubagentsPage.templateSearch)), category: await actor.answer(Selected.valueOf(SubagentsPage.templateCategory)),
  list: await actor.answer(Attribute.called('aria-pressed').of(SubagentsPage.templateList)) === 'true',
}));
export const AgentTemplateObservation = () => Question.about('all visible localized template cards and category counts', async actor => ({
  ...await actor.answer(AgentTemplateUiState()), runtime: await actor.answer(AgentDraftRuntime()),
  count: await actor.answer(Text.of(SubagentsPage.templateCount)), empty: await actor.answer(SubagentsPage.templateEmpty.count()),
  categories: await Promise.all((await actor.answer(SubagentsPage.templateCategories)).map(async option => ({
    id: await actor.answer(Attribute.called('value').of(option)), text: await actor.answer(Text.of(option)),
  }))),
  cards: await Promise.all((await actor.answer(SubagentsPage.templateCards)).map(async card => ({
    name: await actor.answer(Text.of(SubagentsPage.templateCardName.of(card))), category: await actor.answer(Text.of(SubagentsPage.templateCardCategory.of(card))),
    summary: (await actor.answer(Text.ofAll(SubagentsPage.templateCardSummaries.of(card)))).join('\n'),
  }))),
}));
export const AgentTemplatePreviewObservation = () => Question.about('the selected template preview identity and current runtime model control', async actor => ({
  runtime: await actor.answer(AgentDraftRuntime()), title: await actor.answer(Attribute.called('aria-label').of(SubagentsPage.templateDialog)),
  name: await actor.answer(Text.of(SubagentsPage.templatePreviewName)), id: await actor.answer(Text.of(SubagentsPage.templatePreviewId)),
  summary: (await actor.answer(Text.ofAll(SubagentsPage.templatePreviewSummaries))).join('\n'),
  model: await actor.answer(Value.of(SubagentsPage.templateModel)), nativeModel: await actor.answer(SubagentsPage.templateNativeModels.count()),
  enabled: await actor.answer(SubagentsPage.templateApply.isEnabled()),
}));

type PersonaNotes = {
  agentPersona: { targets: Record<'openclaw' | 'matcha-agent', { agentId: string; contents: Record<string, string> }> };
};
export const AgentPersonaTarget = (runtime: 'openclaw' | 'matcha-agent') => notes<PersonaNotes>().get('agentPersona').as(state => runtime === 'openclaw' ? state.targets.openclaw : state.targets['matcha-agent']);
export const AgentPersonaCard = (runtime: 'openclaw' | 'matcha-agent') => AgentPersonaTarget(runtime).as(target => `article:has(p[title=${JSON.stringify(target.agentId)}])`);
export const AgentPersonaExpected = (runtime: 'openclaw' | 'matcha-agent', name: string) => AgentPersonaTarget(runtime).as(target => Object.entries(target.contents).find(([file]) => file === name)![1]);
export const AgentPersonaBasic = () => Question.about('the unchanged Agent basic fields before viewing persona files', async actor => ({
  name: await actor.answer(Value.of(SubagentsPage.editName)), description: await actor.answer(Value.of(SubagentsPage.editDescription)),
  workspace: await actor.answer(Value.of(SubagentsPage.editWorkspace)), model: await actor.answer(Value.of(SubagentsPage.editModel)),
}));
export const AgentPersonaObservation = () => Question.about('the four real persona file selectors and the complete read-only content', async actor => ({
  runtime: await actor.answer(AgentDraftRuntime()), title: await actor.answer(Text.of(SubagentsPage.personaHeading)),
  content: await actor.answer(Text.of(SubagentsPage.personaContent)), editors: await actor.answer(SubagentsPage.personaEditors.count()),
  files: await Promise.all((await actor.answer(SubagentsPage.personaFiles)).map(async file => ({
    name: await actor.answer(Text.of(file)), selected: await actor.answer(Attribute.called('aria-pressed').of(file)),
  }))),
  basic: await actor.answer(notes<{ agentPersonaBasic: { name: string; description: string; workspace: string; model: string } }>().get('agentPersonaBasic')),
}));

export const AgentEditAvatarObservation = () => Question.about('the owned Agent edit fields, twelve avatar choices and exact selected style', async actor => ({
  basic: await actor.answer(AgentPersonaBasic()), preview: await actor.answer(Attribute.called('src').of(SubagentsPage.editAvatarPreview)),
  selected: await Promise.all((await actor.answer(SubagentsPage.editSelectedAvatars)).map(option => actor.answer(Attribute.called('aria-label').of(option)))),
  styles: await Promise.all((await actor.answer(SubagentsPage.editAvatarStyles)).map(async option => ({
    label: await actor.answer(Attribute.called('aria-label').of(option)), selected: (await actor.answer(Attribute.called('class').of(option)))?.split(' ').includes('bg-card') === true,
  }))),
  avatars: await Promise.all((await actor.answer(SubagentsPage.editAvatarOptions)).map(async option => ({
    label: await actor.answer(Attribute.called('aria-label').of(option)), src: await actor.answer(Attribute.called('src').of(SubagentsPage.editAvatarImage.of(option))),
  }))),
}));

type MatchaAgentNotes = { matchaLifecycle: { name: string; editedName: string; description: string }; matchaPeerLifecycle: { name: string }; matchaOwnedAgentId: string; matchaPeerAgentId: string };
export const AgentImportExpectedError = (id: string) => notes<{ agentImportRejections: { inputs: { id: string; expectedError: string }[] } }>().get('agentImportRejections').as(state => state.inputs.find(input => input.id === id)!.expectedError);
export const AgentImportRejectionsWerePrepared = () => notes().has('agentImportRejections');
export const MatchaTemplateId = () => notes<{ matchaTemplate: { id: string } }>().get('matchaTemplate').id;
export const MatchaTemplateContent = (name: string) => notes<{ matchaTemplate: { contents: Record<string, string> } }>().get('matchaTemplate').as(state => Object.entries(state.contents).find(([file]) => file === name)![1]);
const matchaAgentIdKey = (slot: 'primary' | 'peer') => slot === 'primary' ? 'matchaOwnedAgentId' : 'matchaPeerAgentId';
export const MatchaAgentName = (slot: 'primary' | 'peer' = 'primary') => notes<MatchaAgentNotes>().get(slot === 'primary' ? 'matchaLifecycle' : 'matchaPeerLifecycle').name;
export const MatchaAgentEditedName = () => notes<MatchaAgentNotes>().get('matchaLifecycle').editedName;
export const MatchaAgentDescription = () => notes<MatchaAgentNotes>().get('matchaLifecycle').description;
export const MatchaAgentWasConfirmed = (slot: 'primary' | 'peer' = 'primary') => notes<MatchaAgentNotes>().has(matchaAgentIdKey(slot));
export const MatchaAgentCard = (slot: 'primary' | 'peer' = 'primary') => notes<MatchaAgentNotes>().get(matchaAgentIdKey(slot)).as(id => `article:has(p[title=${JSON.stringify(id)}])`);
export const MatchaAgentToolObservation = () => Question.about('the owned Matcha Agent native tool profile and unchanged basic fields', async actor => ({
  basic: await actor.answer(AgentPersonaBasic()), inherit: await actor.answer(Attribute.called('aria-checked').of(SubagentsPage.nativeToolsInherit)),
  profile: await actor.answer(SubagentsPage.nativeToolProfiles.count()) === 1 ? await actor.answer(Selected.valueOf(SubagentsPage.nativeToolProfile)) : null,
  profiles: await Promise.all((await actor.answer(SubagentsPage.nativeToolProfileOptions)).map(option => actor.answer(Attribute.called('value').of(option)))),
  toolSelectors: await actor.answer(SubagentsPage.nativeToolSelectors.count()),
}));
export const MatchaDeleteDialogMatches = (slot: 'primary' | 'peer' = 'primary') => Question.about('the delete dialog targets only the confirmed newly created Matcha Agent', async actor => {
  const id = await actor.answer(notes<MatchaAgentNotes>().get(matchaAgentIdKey(slot)));
  const title = await actor.answer(Attribute.called('aria-label').of(AgentPage.deleteDialog));
  return title === `删除 ${id}` || title === `Delete ${id}`;
});

export const MissingSubagentSupport = () => notes<SubagentNotes>().get('subagentsBoundary').as(boundary => boundary.support);
export const MissingSubagentIdentityMatches = () => notes<SubagentNotes>().get('subagentsBoundary').as(boundary => boundary.missingAgentId === boundary.requestedAgentId);
export const PublicRosterMatchesSubagentUI = () => Question.about('each public OpenClaw Agent has the same identity in the Renderer roster', async actor => {
  const ids = await actor.answer(notes<SubagentNotes>().get('subagentsBoundary').as(boundary => boundary.ids));
  const visibleIds = await actor.answer(Text.ofAll(AgentPage.ids));
  return ids.length === visibleIds.length && ids.every(id => visibleIds.includes(id));
});
export const NativeSubagentRosterIsReady = () => notes<SubagentNotes>().get('subagentsNative').as(result => result.nativeRosterReady);
export const InvalidSubagentRejection = () => notes<SubagentNotes>().get('subagentsNative').as(result => result.rejected);
export const DeletedSubagentRoute = () => notes<SubagentNotes>().get('subagentsDeletedRoute');
export const KnownSubagentTemplateMatches = () => notes<SubagentNotes>().get('subagentsTemplate').as(template => template.knownId === template.detailId && template.redacted);
export const SubagentConfiguration = () => notes<SubagentNotes>().get('subagentsConfiguration');
export const BoundedSubagentConfiguration = () => notes<SubagentNotes>().get('subagentsSkillKey').as(skillKey => ({
  skillMode: 'usesExplicitSkillAllowlist', skillKeys: [skillKey], toolMode: 'usesAgentToolPolicy',
  toolPolicy: { profile: 'minimal', allow: [], deny: ['gateway', 'nodes'] }, redacted: true,
}));
export const SubagentSkillsInherit = () => Attribute.called('aria-checked').of(SubagentsPage.inheritSkills);
export const SubagentToolsInherit = () => Attribute.called('aria-checked').of(SubagentsPage.inheritTools);
export const ChosenSubagentSkillIsChecked = () => Attribute.called('aria-checked').of(SubagentsPage.skill(notes<SubagentNotes>().get('subagentsSkillLabel')));
export const SubagentToolProfile = () => Value.of(SubagentsPage.toolProfile);
export const SubagentRecoveryIsNeeded = () => notes<SubagentNotes>().has('subagentsRecoveryId');
export const SubagentRecoverySelector = () => notes<SubagentNotes>().get('subagentsRecoveryId').as(id => `article:has(p[title=${JSON.stringify(id)}])`);

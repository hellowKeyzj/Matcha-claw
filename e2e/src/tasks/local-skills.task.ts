import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Clear, Click, Enter, Navigate, Select, Text, isEnabled, isVisible } from '@serenity-js/web';
import {
  ArmLocalSkillMutation, BeginLocalSkillStateJourney, CheckLocalSkillCleanup, ChooseLocalSkillSource, ConfirmLocalSkillImport, ConfirmLocalSkillJourneyRestored, ConfirmLocalSkillState, ObserveLocalSkillState,
  ConfirmLocalSkillRejection, ConfirmLocalSkillRemoval, ConfirmLocalSkillSource, PrepareLocalSkillSource, ReadLocalSkill, ReleaseLocalSkillSource,
} from '../interactions/local-skills.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { AgentPage } from '../pages/agent.page.js';
import { LocalSkillsPage } from '../pages/local-skills.page.js';
import { SkillsDirectoryPage } from '../pages/skills-directory.page.js';
import { OpenClawManagementIsAvailable, OpenClawManagementIsSelected } from '../questions/agent.question.js';
import { LocalSkillCleanupIsRequired, LocalSkillIsEnabled, LocalSkillName, LocalSkillSourceName, LocalSkillStateObservation } from '../questions/local-skills.question.js';
import { SkillsDirectorySelectedRuntime, SkillsDirectorySidebarCollapsed, SkillsDirectoryUiState } from '../questions/skills-directory.question.js';
import { EnterChat } from './chat.task.js';

export const OpenLocalSkills = () => Task.where('#actor opens the current OpenClaw Skills page through the Agent workbench',
  EnterChat(),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(AgentPage.navigation),
  Wait.upTo(Duration.ofSeconds(45)).until(OpenClawManagementIsAvailable(), equals(true)),
  Check.whether(AgentPage.openClawRuntime, isVisible()).andIfSo(Click.on(AgentPage.openClawRuntime)),
  Wait.until(OpenClawManagementIsSelected(), equals(true)),
  Click.on(LocalSkillsPage.navigation),
  Wait.until(LocalSkillsPage.installedTab, isVisible()),
  Click.on(LocalSkillsPage.installedTab),
  Clear.theValueOf(LocalSkillsPage.search),
  Select.value('all').from(LocalSkillsPage.sourceFilter),
  Select.value('all').from(LocalSkillsPage.statusFilter),
  Click.on(LocalSkillsPage.grid),
);

export const PrepareLocalSkill = (files: number) => Task.where('#actor prepares only a unique synthetic skill source', PrepareLocalSkillSource(files));

export const ChooseLocalSkill = () => Task.where('#actor chooses a local skill from the real upload form and native directory picker',
  Click.on(LocalSkillsPage.marketplaceTab),
  Wait.until(LocalSkillsPage.upload, isEnabled()),
  Click.on(LocalSkillsPage.upload),
  Wait.until(LocalSkillsPage.uploadHeadings.count(), equals(1)),
  Ensure.that(LocalSkillsPage.install.isEnabled(), equals(false)),
  Click.on(LocalSkillsPage.chooseSource),
  ChooseLocalSkillSource(),
  Wait.until(Text.of(LocalSkillsPage.selectedSource), equals(LocalSkillSourceName())),
  ConfirmLocalSkillSource(),
  Wait.until(LocalSkillsPage.install, isEnabled()),
);

export const InstallLocalSkill = () => Task.where('#actor imports once through the UI and verifies the same public call',
  ArmLocalSkillMutation('import'), Click.on(LocalSkillsPage.install), ConfirmLocalSkillImport(),
  Wait.upTo(Duration.ofSeconds(45)).until(LocalSkillsPage.uploadHeadings.count(), equals(0)),
  Click.on(LocalSkillsPage.installedTab),
  Enter.theValue(LocalSkillName()).into(LocalSkillsPage.search),
  Wait.upTo(Duration.ofSeconds(45)).until(LocalSkillsPage.cardsNamed(LocalSkillName()).count(), equals(1)),
  ReadLocalSkill(),
);

export const ReloadLocalSkill = () => Task.where('#actor reloads the same Renderer and reads the persisted skill without importing again',
  Navigate.reloadPage(), OpenLocalSkills(),
  Enter.theValue(LocalSkillName()).into(LocalSkillsPage.search),
  Wait.upTo(Duration.ofSeconds(45)).until(LocalSkillsPage.cardsNamed(LocalSkillName()).count(), equals(1)),
  ReadLocalSkill(),
);

export const RejectOversizedLocalSkill = () => Task.where('#actor submits the over-limit directory once and verifies a visible rejection without installation',
  ArmLocalSkillMutation('import'), Click.on(LocalSkillsPage.install),
  Wait.upTo(Duration.ofSeconds(30)).until(LocalSkillsPage.failure, isVisible()),
  Wait.until(LocalSkillsPage.install, isEnabled()),
  Ensure.that(LocalSkillsPage.uploadHeadings.count(), equals(1)),
  ConfirmLocalSkillRejection(),
  Click.on(LocalSkillsPage.cancel),
  Wait.until(LocalSkillsPage.uploadHeadings.count(), equals(0)),
  Click.on(LocalSkillsPage.installedTab),
  Enter.theValue(LocalSkillName()).into(LocalSkillsPage.search),
  Ensure.eventually(LocalSkillsPage.cardsNamed(LocalSkillName()).count(), equals(0)),
);

export const CloseLocalSkillUpload = () => Task.where('#actor closes only the local skill upload form',
  Check.whether(LocalSkillsPage.uploadHeadings.count(), equals(1)).andIfSo(Click.on(LocalSkillsPage.cancel)),
  Wait.until(LocalSkillsPage.uploadHeadings.count(), equals(0)),
);

export const DeleteOwnedLocalSkill = () => Task.where('#actor reconciles and uninstalls only the confirmed owned skill through the UI',
  CheckLocalSkillCleanup(),
  Check.whether(LocalSkillCleanupIsRequired(), equals(true)).andIfSo(
    CloseLocalSkillUpload(), OpenLocalSkills(),
    Enter.theValue(LocalSkillName()).into(LocalSkillsPage.search),
    Wait.upTo(Duration.ofSeconds(45)).until(LocalSkillsPage.cardsNamed(LocalSkillName()).count(), equals(1)),
    Wait.until(LocalSkillsPage.uninstall(LocalSkillName()), isEnabled()),
    ArmLocalSkillMutation('uninstall'), Click.on(LocalSkillsPage.uninstall(LocalSkillName())),
    ConfirmLocalSkillRemoval(),
    Wait.until(LocalSkillsPage.cardsNamed(LocalSkillName()).count(), equals(0)),
  ),
);

export const ReleaseLocalSkill = () => Task.where('#actor releases only the settled local skill fixture', ReleaseLocalSkillSource());

export const OpenOwnedLocalSkillState = () => Task.where('#actor saves the Skills UI before creating a unique local toggle fixture',
  EnterChat(), notes().set('skillsDirectorySidebar', SkillsDirectorySidebarCollapsed()),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(AgentPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(OpenClawManagementIsAvailable(), equals(true)),
  notes().set('skillsDirectoryPreviousRuntime', SkillsDirectorySelectedRuntime()),
  Check.whether(AgentPage.openClawRuntime, isVisible()).andIfSo(Click.on(AgentPage.openClawRuntime)),
  Wait.until(OpenClawManagementIsSelected(), equals(true)), Click.on(LocalSkillsPage.navigation),
  Wait.until(LocalSkillsPage.installedTab, isVisible()), Click.on(LocalSkillsPage.installedTab),
  notes().set('skillsDirectoryUi', SkillsDirectoryUiState()), BeginLocalSkillStateJourney(), OpenLocalSkills(),
);
export const RecordLocalSkillState = (phase: string, detail = false) => Task.where(`#actor records the owned ${phase} skill state`,
  notes().set('localSkillStateUi', LocalSkillStateObservation(detail)), ObserveLocalSkillState(phase),
);
export const DisableOwnedLocalSkill = () => Task.where('#actor disables only the imported fixture through its card switch',
  Wait.until(LocalSkillIsEnabled(), equals('true')), ArmLocalSkillMutation('disable'),
  Click.on(LocalSkillsPage.enabled(LocalSkillName())), ConfirmLocalSkillState(false),
  Wait.until(LocalSkillIsEnabled(), equals('false')), RecordLocalSkillState('disabled-card'),
);
export const EnableOwnedLocalSkillFromDetail = () => Task.where('#actor re-enables only the owned fixture through its normal detail switch',
  Click.on(LocalSkillsPage.openDetail(LocalSkillName())), Wait.until(SkillsDirectoryPage.details.count(), equals(1)),
  Wait.until(Text.of(SkillsDirectoryPage.detailTitle), equals(LocalSkillName())),
  Ensure.that(SkillsDirectoryPage.detailSwitches.count(), equals(1)),
  RecordLocalSkillState('disabled-detail', true), ArmLocalSkillMutation('enable'),
  Click.on(SkillsDirectoryPage.detailSwitches.first()), ConfirmLocalSkillState(true),
  Wait.until(LocalSkillIsEnabled(), equals('true')),
  Wait.until(Attribute.called('aria-checked').of(SkillsDirectoryPage.detailSwitches.first()), equals('true')),
  RecordLocalSkillState('enabled-detail', true),
  Click.on(SkillsDirectoryPage.detailClose), Wait.until(SkillsDirectoryPage.details.count(), equals(0)),
);
export const ConfirmOwnedLocalSkillRestored = () => Task.where('#actor verifies native restoration after removing only the owned fixture',
  EnterChat(), ConfirmLocalSkillJourneyRestored(),
);

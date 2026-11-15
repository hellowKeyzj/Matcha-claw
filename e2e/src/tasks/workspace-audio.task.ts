import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Text, isVisible } from '@serenity-js/web';
import { ObserveWorkspaceAudioRecovery, PlayAndPauseWorkspaceAudio, PrepareWorkspaceAudioFixture, ReplaceDamagedWorkspaceAudio, VerifyWorkspaceAudioReleased } from '../interactions/workspace-audio.interaction.js';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { WorkspaceAudioPage } from '../pages/workspace-audio.page.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

const OpenOwnedAudio = () => Task.where('#actor opens the exact owned WAV from the workspace tree',
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(1)),
  notes().set('workspaceAudioPath', Attribute.called('data-path').of(WorkspaceFilePage.node(WorkspaceFileName()))),
  notes().set('workspaceAudioOpenedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(WorkspaceFileName())),
  Wait.until(WorkspaceTabsPage.tabs(WorkspaceFileTab()).count(), equals(1)),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
);

export const PreviewWorkspaceAudio = () => Task.where('#actor opens an owned WAV, plays and pauses it, then closes the player and releases the source',
  OpenOwnedWorkspace('workspace-audio', PrepareWorkspaceAudioFixture()), ExpandOwnedWorkspaceFolder(), OpenOwnedAudio(),
  PlayAndPauseWorkspaceAudio(), CloseOwnedFilePreview(), VerifyWorkspaceAudioReleased(), AuditWorkspaceFileReads('audio'),
);

export const RecoverWorkspaceAudio = () => Task.where('#actor closes a failed audio preview and reopens the same path after its recording is repaired on disk',
  OpenOwnedWorkspace('workspace-audio-recovery', PrepareWorkspaceAudioFixture('audio-recovery')), ExpandOwnedWorkspaceFolder(), OpenOwnedAudio(),
  Wait.upTo(Duration.ofSeconds(15)).until(WorkspaceAudioPage.decodeFailure, isVisible()),
  notes().set('workspaceAudioFailure', Text.of(WorkspaceAudioPage.decodeFailure)), ObserveWorkspaceAudioRecovery('damaged'),
  CloseOwnedFilePreview(), Wait.until(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')),
  ReplaceDamagedWorkspaceAudio(), OpenOwnedAudio(), ObserveWorkspaceAudioRecovery('reopened'),
  Ensure.that(WorkspaceAudioPage.decodeFailures.count(), equals(0)), CloseOwnedFilePreview(), VerifyWorkspaceAudioReleased(),
  AuditWorkspaceFileReads('audio-recovery'),
);

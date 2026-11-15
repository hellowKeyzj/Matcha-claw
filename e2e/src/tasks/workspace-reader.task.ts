import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Press, Text, isEnabled, isVisible } from '@serenity-js/web';
import { ArmApplicationPlugin, CheckApplicationPluginCleanup, ConfirmApplicationPlugin } from '../interactions/application-plugin.interaction.js';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { AttachWorkspaceReader, ObserveWorkspaceReader, PrepareWorkspaceReader, ReadWorkspaceReaderText } from '../interactions/workspace-reader.interaction.js';
import { PrepareWorkspaceTextFixture } from '../interactions/workspace-text.interaction.js';
import { ApplicationPluginPage } from '../pages/application-plugin.page.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceReaderPage } from '../pages/workspace-reader.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { ApplicationPluginCleanupRequired, ApplicationPluginIdentity } from '../questions/application-plugin.question.js';
import { WorkspaceFileName, WorkspaceFileTab, WorkspaceFileWasPrepared } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

const target = () => WorkspaceFilePage.node(WorkspaceFileName());
const owned = () => WorkspaceReaderPage.installed(ApplicationPluginIdentity().name);
const CloseReaderMenus = () => Task.where('#actor dismisses an open reader actions menu',
  Check.whether(ApplicationPluginPage.menus.count(), equals(1)).andIfSo(
    Press.the('Escape'), Wait.until(ApplicationPluginPage.menus.count(), equals(0)),
  ),
);
export const CloseWorkspaceReaderManager = () => Task.where('#actor closes the reader manager before leaving the preview',
  CloseReaderMenus(), Check.whether(WorkspaceReaderPage.managers.count(), equals(1)).andIfSo(Click.on(WorkspaceReaderPage.close)),
  Wait.until(WorkspaceReaderPage.managers.count(), equals(0)),
);

const OpenReaderText = () => Task.where('#actor opens the exact same workspace text from the file tree',
  Wait.upTo(Duration.ofSeconds(25)).until(target(), isVisible()), notes().set('workspaceReaderPath', Attribute.called('data-path').of(target())),
  notes().set('workspaceReaderOpenedAt', WorkspaceActionTime()), notes().set('workspaceReaderFileName', WorkspaceFileName()), Click.on(target()),
  Wait.until(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
);
const OpenReaderManager = () => Task.where('#actor opens File reader plugins from the exact preview header',
  Click.on(WorkspaceReaderPage.manage), Wait.until(WorkspaceReaderPage.managers.count(), equals(1)),
  Wait.until(WorkspaceReaderPage.managerTitle, isVisible()), Wait.until(WorkspaceReaderPage.add, isEnabled()),
);
const ImportReader = () => Task.where('#actor imports and confirms the exact reader package through the file preview manager',
  OpenReaderManager(), Click.on(WorkspaceReaderPage.add), Wait.until(ApplicationPluginPage.menus.count(), equals(1)), AttachWorkspaceReader(),
  Wait.until(WorkspaceReaderPage.confirmImport, isEnabled()), Ensure.that(Text.of(WorkspaceReaderPage.packageName), equals(ApplicationPluginIdentity().name)),
  Ensure.that(Text.of(WorkspaceReaderPage.packageId), equals(ApplicationPluginIdentity().id)), ArmApplicationPlugin('import'),
  Click.on(WorkspaceReaderPage.confirmImport), Wait.upTo(Duration.ofSeconds(45)).until(WorkspaceReaderPage.enabled, isEnabled()),
  Ensure.that(Text.of(WorkspaceReaderPage.detailId), equals(ApplicationPluginIdentity().id)),
  Ensure.that(Text.of(WorkspaceReaderPage.detailVersion), equals('v1.0.0')),
  Ensure.that(Attribute.called('aria-checked').of(WorkspaceReaderPage.enabled), equals('true')), ConfirmApplicationPlugin(),
  CloseWorkspaceReaderManager(),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
);

export const RemoveOwnedWorkspaceReader = () => Task.where('#actor uninstalls only the confirmed reader package and leaves other plugins untouched',
  CheckApplicationPluginCleanup(), Check.whether(ApplicationPluginCleanupRequired(), equals(true)).andIfSo(
    CloseWorkspaceReaderManager(),
    Check.whether(WorkspaceTabsPage.tabs(WorkspaceFileTab()).count(), equals(0)).andIfSo(OpenReaderText()),
    OpenReaderManager(), Wait.until(owned().count(), equals(1)), Click.on(WorkspaceReaderPage.openInstalled(ApplicationPluginIdentity().name)),
    Ensure.that(Text.of(WorkspaceReaderPage.detailId), equals(ApplicationPluginIdentity().id)),
    Click.on(WorkspaceReaderPage.more), Click.on(WorkspaceReaderPage.uninstall), Wait.until(WorkspaceReaderPage.confirmUninstall, isEnabled()),
    Ensure.that(Text.of(WorkspaceReaderPage.packageId), equals(ApplicationPluginIdentity().id)), ArmApplicationPlugin('uninstall'),
    Click.on(WorkspaceReaderPage.confirmUninstall), Wait.until(WorkspaceReaderPage.add, isEnabled()), Wait.until(owned().count(), equals(0)),
    ConfirmApplicationPlugin(), CloseWorkspaceReaderManager(),
  ),
);

export const SwitchWorkspaceTextReader = () => Task.where('#actor uses the installed reader for its text format and returns to the built-in preview after uninstall',
  PrepareWorkspaceReader(), OpenOwnedWorkspace('workspace-reader', PrepareWorkspaceTextFixture('reader')), ExpandOwnedWorkspaceFolder(),
  OpenReaderText(), ReadWorkspaceReaderText(), ObserveWorkspaceReader('builtin'),
  ImportReader(), ObserveWorkspaceReader('installed-live'), CloseOwnedFilePreview(), OpenReaderText(), ObserveWorkspaceReader('installed'),
  RemoveOwnedWorkspaceReader(), Ensure.that(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  ObserveWorkspaceReader('removed-live'), CloseOwnedFilePreview(), OpenReaderText(), ObserveWorkspaceReader('removed'),
  CloseOwnedFilePreview(), AuditWorkspaceFileReads('reader'),
);

export const CleanUpWorkspaceReader = () => Task.where('#actor closes the reader dialog and reevaluates confirmed ownership before cleanup',
  CloseWorkspaceReaderManager(), Check.whether(WorkspaceFileWasPrepared(), equals(true)).andIfSo(RemoveOwnedWorkspaceReader()),
);

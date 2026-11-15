import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, TakeScreenshot, Text, isActive, isEnabled, isVisible } from '@serenity-js/web';
import { ConfirmNoRuntimeMutation, ObserveRuntimeLifecycle, RefreshMatchaRuntimeStatus, RememberRuntimeControl } from '../interactions/runtime-lifecycle.interaction.js';
import { RuntimeLifecyclePage } from '../pages/runtime-lifecycle.page.js';
import { OpenClawSettingsStatus, RuntimeHostSettingsStatus } from '../questions/runtime-lifecycle.question.js';

export const ObservePublicRuntimeReadiness = () => Task.where('#actor waits for the retained public runtime lifecycle projections',
  ObserveRuntimeLifecycle(),
);

export const OpenRuntimeLifecycleSettings = () => Task.where('#actor opens the current runtime status UI',
  Click.on(RuntimeLifecyclePage.openSettings),
  Wait.until(RuntimeLifecyclePage.settings, isVisible()),
  Click.on(RuntimeLifecyclePage.runtimeStatus),
  Wait.until(RuntimeLifecyclePage.hostRow, isVisible()),
  Wait.upTo(Duration.ofSeconds(45)).until(RuntimeHostSettingsStatus(), equals('running')),
  Wait.upTo(Duration.ofSeconds(45)).until(OpenClawSettingsStatus(), equals('running')),
);

export const RefreshRuntimeStatusAndCancelRepair = () => Task.where('#actor refreshes Matcha Agent status and cancels the OpenClaw repair confirmation',
  RememberRuntimeControl(), OpenRuntimeLifecycleSettings(),
  Wait.upTo(Duration.ofSeconds(45)).until(Text.of(RuntimeLifecyclePage.matchaStatus), equals('running')),
  Wait.until(RuntimeLifecyclePage.matchaRefresh, isEnabled()), RefreshMatchaRuntimeStatus(),
  Ensure.that(RuntimeLifecyclePage.repairDialogs.count(), equals(0)),
  Ensure.that(RuntimeLifecyclePage.openClawRepair, isEnabled()),
  notes().set('runtimeRepairDialogOpenedByTest', true), Click.on(RuntimeLifecyclePage.openClawRepair),
  Wait.until(RuntimeLifecyclePage.repairDialogs.count(), equals(1)), Wait.until(RuntimeLifecyclePage.repairCancel, isActive()),
  Ensure.that(RuntimeLifecyclePage.repairConfirm, isEnabled()), TakeScreenshot.of('OpenClaw repair confirmation before cancellation'),
  CloseRuntimeRepairConfirmation(),
  Ensure.that(OpenClawSettingsStatus(), equals('running')),
  Ensure.that(Text.of(RuntimeLifecyclePage.matchaStatus), equals('running')),
);

export const CloseRuntimeRepairConfirmation = () => Task.where('#actor cancels only the repair confirmation opened by this scenario',
  Check.whether(notes().has('runtimeRepairDialogOpenedByTest'), equals(true)).andIfSo(
    Check.whether(RuntimeLifecyclePage.repairDialogs.count(), equals(1)).andIfSo(Click.on(RuntimeLifecyclePage.repairCancel)),
    Wait.until(RuntimeLifecyclePage.repairDialogs.count(), equals(0)),
  ),
);

export const VerifyRuntimeStatusWithoutMutations = () => Task.where('#actor checks that no lifecycle command was admitted',
  Check.whether(notes().has('runtimeControlBaseline'), equals(true)).andIfSo(ConfirmNoRuntimeMutation()),
);

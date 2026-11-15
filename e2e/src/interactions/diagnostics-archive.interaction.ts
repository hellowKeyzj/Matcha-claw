import { equals, not } from '@serenity-js/assertions';
import { Duration, Interaction, Wait, notes } from '@serenity-js/core';
import { Click, Text, Value, isEnabled, isVisible } from '@serenity-js/web';
import { DiagnosticsArchive } from '../abilities/diagnostics-archive.ability.js';
import { DiagnosticsArchivePage } from '../pages/diagnostics-archive.page.js';

export const ExportFreshDiagnosticsArchive = () => Interaction.where('#actor saves and verifies only this run\'s diagnostics archive and exact native receipt', async actor => {
  const archive = actor.abilityTo(DiagnosticsArchive);
  const previousId = await actor.answer(DiagnosticsArchivePage.archiveId.isPresent())
    ? await actor.answer(Value.of(DiagnosticsArchivePage.archiveId)) : '';
  const failures: unknown[] = [];
  try {
    await archive.prepare();
    await Click.on(DiagnosticsArchivePage.export).performAs(actor);
    await Wait.upTo(Duration.ofSeconds(45)).until(DiagnosticsArchivePage.saved, isVisible()).performAs(actor);
    const saved = await actor.answer(Text.of(DiagnosticsArchivePage.saved));
    await Wait.until(DiagnosticsArchivePage.export, isEnabled()).performAs(actor);
    await Wait.until(Value.of(DiagnosticsArchivePage.archiveId), not(equals(previousId))).performAs(actor);
    const bytes = await archive.inspectSaved(
      await actor.answer(Value.of(DiagnosticsArchivePage.archiveId)), await actor.answer(Text.of(DiagnosticsArchivePage.metadata)), saved,
    );
    await notes().set('diagnosticsArchiveSavedBytes', bytes).set('diagnosticsArchiveSavedConfirmation', saved).performAs(actor);
  } catch (error) { failures.push(error); }
  finally {
    try { await archive.discard(); } catch (error) { failures.push(error); }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Diagnostics export failed; cleanup errors retain the original failure');
});

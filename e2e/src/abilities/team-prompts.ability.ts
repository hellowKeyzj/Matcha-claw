import { Ability } from '@serenity-js/core';
import { createHash, randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { CallLog } from './call-log.ability.js';
import type { UseElectron } from './use-electron.ability.js';

const bodyKey = 'discussion.body.body';
const designBodyKey = 'design.body.body';
const introSystemKey = 'introduction.system.body';
const introInputKey = 'introduction.input.body';
const roleSlot = '{{角色标识}}';
const introMaterials = '\n\n【已有描述】\n示例资料：负责活动视觉方案与画面交付。\n\n【AGENTS.md】\n示例资料：根据已确认文案产出 1:1 和 3:4 活动画面，并检查尺寸。\n\n【SOUL.md】\n示例资料：不负责活动定价；信息不足时明确标注待确认。';
const introSlots: Record<string, string> = { '{{成员名称}}': '示例设计师', [roleSlot]: 'designer', '{{成员资料}}': introMaterials };
const unexpectedSlot = '{{e2e_unexpected_slot}}';
type Catalog = { revision: number; values: Record<string, string>; defaults: Record<string, string> };
type Gate = { mode: string | null; navigation: number };
type Editor = { body: string; invalid: string | null; saveEnabled: boolean; discards: number; alerts: string[] };
type SavedEditor = Pick<Editor, 'body' | 'saveEnabled' | 'discards' | 'alerts'> & { status: string };
type DeclarationExample = { summary: string; decision: string; files: string[] };
export type TeamPromptEditPhase = 'original' | 'edited' | 'empty' | 'invalid-slot' | 'discarded';
type PromptAuditCall = { callId: string; command: string; status: string; start: number; end: number | null };
export type RepairExample = 'missing' | 'declared' | 'unreadable';
export type ExecutionExample = 'work' | 'review' | 'workContinuation' | 'reviewContinuation';

const repairErrors: Record<RepairExample, string> = {
  missing: 'missing <team_message>...</team_message> envelope',
  declared: 'invalid JSON',
  unreadable: 'exactly one <team_message> envelope must end the final reply',
};

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const catalogDigests = ({ revision, values, defaults }: Catalog) => ({
  revision, values: Object.fromEntries(Object.entries(values).map(([key, text]) => [key, sha256(text)])),
  defaults: Object.fromEntries(Object.entries(defaults).map(([key, text]) => [key, sha256(text)])),
});

export class TeamPrompts extends Ability {
  private baseline?: { catalog: Catalog; anchor: string | null; gate: Gate; draft: string; invalidDraft: string };
  private readonly observations: unknown[] = [];
  private readonly previewCallIds = new Set<string>();
  private saveStarted?: number;
  private restoreStarted?: number;

  constructor(private readonly electron: UseElectron, private readonly calls: CallLog) { super(); }

  async prepare(gate: Gate) {
    const catalog = await this.readCatalog();
    const anchor = await this.calls.auditHead('organization');
    const draft = `E2E team prompt draft ${randomUUID()}\n预览草稿 · Preview only\n\nKeep this line.`;
    const invalidDraft = `${draft}\n${unexpectedSlot}`;
    this.baseline = { catalog, anchor, gate, draft, invalidDraft };
    await this.record({ phase: 'initial-gate', gate });
    if ((gate.mode !== 'checked' && gate.mode !== 'unchecked') || gate.navigation !== Number(gate.mode === 'checked')) {
      throw new Error('Team prompts navigation disagrees with the original developer-mode switch');
    }
    return { original: catalog.values[bodyKey], draft, invalidDraft,
      design: { original: catalog.values[designBodyKey], defaultBody: catalog.defaults[designBodyKey] },
      introduction: this.introductionDrafts(),
    };
  }

  private introductionDrafts() {
    const { catalog, draft } = this.requireBaseline();
    const original = catalog.values[introInputKey];
    return { original, edited: `${draft}\n\n${original}`, missingRole: original.replace(roleSlot, ''), duplicateRole: `${original}\n${roleSlot}` };
  }

  async observeIntroductionEditor(phase: 'system' | 'original' | 'missingRole' | 'duplicateRole' | 'edited' | 'discarded', view: Editor, rule: string) {
    const { catalog } = this.requireBaseline();
    const { original, edited, missingRole, duplicateRole } = this.introductionDrafts();
    const expected = { system: catalog.values[introSystemKey], original, edited, missingRole, duplicateRole, discarded: original }[phase];
    const invalid = phase === 'missingRole' || phase === 'duplicateRole';
    const dirty = invalid || phase === 'edited';
    const agrees = view.body === expected && rule === (phase === 'system' ? 'system' : 'input') && view.invalid === String(invalid)
      && view.discards === Number(dirty) && view.saveEnabled === (dirty && !invalid)
      && view.alerts.length === Number(invalid) && (!invalid || view.alerts[0].includes(roleSlot));
    const { body, ...state } = view;
    await this.record({ phase: `intro-${phase}-editor`, ...state, rule, bodySha256: sha256(body), agrees });
    if (!agrees) throw new Error(`Member introduction ${phase} disagrees with the expected field, slot validation or save state`);
  }

  async observeIntroductionPreview(phase: 'original' | 'edited' | 'discarded', selector: string) {
    const { catalog } = this.requireBaseline();
    const input = this.introductionDrafts()[phase === 'edited' ? 'edited' : 'original'];
    const rendered = input.replace(/\{\{[^{}]+\}\}/gu, slot => introSlots[slot]);
    const output = `${catalog.values[introSystemKey]}\n\n────────────────────\n\n${rendered}`;
    await this.observeNativePreview(`intro-${phase}-preview`, selector, text => text === output, { group: 'introduction' });
    if (phase === 'edited') await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, 'team-prompts-introduction-preview.png'), timeout: 5_000 });
  }

  async observeDesignEditor(phase: 'original' | 'edited' | 'default' | 'discarded', view: Editor & { restoreEnabled: boolean }) {
    const { catalog, draft } = this.requireBaseline();
    const original = catalog.values[designBodyKey];
    const defaultBody = catalog.defaults[designBodyKey];
    const expected = { original, edited: draft, default: defaultBody, discarded: original }[phase];
    const dirty = expected !== original;
    const agrees = view.body === expected && view.invalid === 'false' && view.alerts.length === 0
      && view.discards === Number(dirty) && view.saveEnabled === dirty && view.restoreEnabled === (expected !== defaultBody);
    const { body, ...state } = view;
    await this.record({ phase: `design-${phase}-editor`, ...state, bodySha256: sha256(body), agrees });
    if (!agrees) throw new Error(`Workflow design ${phase} editor disagrees with the native body, restore or save state`);
  }

  async observeDesignPreview(phase: 'original' | 'edited' | 'default', selector: string) {
    const { catalog, draft } = this.requireBaseline();
    const body = { original: catalog.values[designBodyKey], edited: draft, default: catalog.defaults[designBodyKey] }[phase];
    const suffix = `\n</team_design_context>\n<team_design_protocol>\n${body}\n</team_design_protocol>`;
    await this.observeNativePreview(`design-${phase}-preview`, selector, output =>
      output !== null && output.startsWith('<team_design_context>\n{') && output.endsWith(suffix)
      && output.includes('"teamId":"team:preview"') && output.includes('"runId":"run:preview"')
      && output.includes('"roleId":"leader"') && output.includes('"roleId":"designer"'), { group: 'design' });
    if (phase === 'edited') await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, 'team-prompts-design-preview.png'), timeout: 5_000 });
  }

  async observeEditor(phase: TeamPromptEditPhase, view: Editor) {
    const { catalog, draft, invalidDraft } = this.requireBaseline();
    const original = catalog.values[bodyKey];
    const expected = { original, edited: draft, empty: '', 'invalid-slot': invalidDraft, discarded: original }[phase];
    const dirty = expected !== original;
    const invalid = phase === 'empty' || phase === 'invalid-slot';
    const agrees = view.body === expected && view.invalid === String(invalid)
      && view.saveEnabled === (dirty && !invalid) && view.discards === Number(dirty) && view.alerts.length === Number(invalid)
      && (phase !== 'invalid-slot' || view.alerts[0]?.includes(unexpectedSlot));
    const { body, ...state } = view;
    await this.record({ phase, ...state, bodySha256: sha256(body), agrees });
    if (!agrees) throw new Error(`Team prompt ${phase} editor disagrees with the expected body, validation or save state`);
  }

  async observePreview(phase: 'original' | 'edited', selector: string) {
    const { catalog, draft } = this.requireBaseline();
    const expected = phase === 'original' ? catalog.values[bodyKey] : draft;
    await this.observeNativePreview(`${phase}-preview`, selector, output => output === expected);
    if (phase === 'edited') await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, 'team-prompts-edited-preview.png'), timeout: 5_000 });
  }

  async observeRepairExample(phase: string, variant: RepairExample, rule: string, selector: string) {
    const { catalog } = this.requireBaseline();
    const repairRule = catalog.values[`repair.${variant}.body`].replaceAll('{{原流向}}', '"rework"').replaceAll('{{原文件列表}}', '[]');
    const target = {
      summary: catalog.values[`repair.${variant}.targetSummary`],
      decision: variant === 'missing' ? catalog.values['repair.missing.targetDecision'] : variant === 'declared' ? 'rework' : '',
      files: [],
    };
    const refusal = { summary: catalog.values['repair.fallback.targetSummary'], decision: '', files: [] };
    await this.observeNativePreview(phase, selector, output => {
      if (output === null) return false;
      const declarations = [...output.matchAll(/(?:^|\n)<team_message>([^\n]+)<\/team_message>(?=\n|$)/g)].flatMap(([, text]) => {
        try { return [JSON.parse(text) as unknown]; } catch { return []; } // The format-repair input deliberately has a trailing comma.
      });
      return output.includes(repairRule) && output.includes(repairErrors[variant])
        && isDeepStrictEqual(declarations.slice(-2), [target, refusal])
        && output.startsWith('<teamrun_message_repair>\n') && output.endsWith('\n</teamrun_message_repair>')
        && !/\{\{[^{}]+\}\}/u.test(output);
    }, { variant, rule, target, refusal });
    if (phase === 'preview-unreadable') await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, 'team-prompts-repair-preview.png'), timeout: 5_000 });
  }

  async observeExecutionExample(phase: string, variant: ExecutionExample, rule: string, selector: string) {
    const { catalog: { values } } = this.requireBaseline();
    const review = variant === 'review' || variant === 'reviewContinuation';
    const continuation = variant.endsWith('Continuation');
    const completion = values['execution.completion.body']
      .replace('{{输出结构}}', '<team_message>{"summary":"","decision":"","files":[]}</team_message>')
      .replace('{{节点流向}}', () => [
        `- \`completed\`：${values[review ? 'execution.reviewCompleted.body' : 'execution.work.body']}`,
        ...(review ? [`- \`rework\`：${values['execution.reviewRework.body']}`] : []),
        '- `needs_human`：需要用户补充材料或决定，当前节点尚未完成；在summary说明问题及所需补充。',
      ].join('\n'));
    const protocol = `<teamrun_completion_protocol>\n${completion}\n</teamrun_completion_protocol>`;
    await this.observeNativePreview(phase, selector, output => {
      if (!output || output.includes('{{输出结构}}') || output.includes('{{节点流向}}')) return false;
      if (continuation) {
        return output.startsWith('程序提示：节点最终回复仍不符合完成协议，三次补答已耗尽。\n\n<teamrun_execution_rules>\n根据用户本轮补充续办当前节点：')
          && !output.includes('<team_run_context>') && !output.includes('<teamrun_upstream_context>') && !output.includes('<node_task>')
          && output.endsWith(`${protocol}\n\n价格和日期稍后确认，先按现有文案继续；画面中保留对应占位。`);
      }
      const node = review ? 'review-preview' : 'work-preview';
      const task = review ? '示例任务：审核上游活动方案及两种比例画面，缺失必要内容时指出返工要求。'
        : '示例任务：根据已确认活动文案制作 1:1 和 3:4 画面，交付到 outputs/，不编造价格和日期。';
      return output.startsWith('<team_run_context>') && output.includes(`"nodeId":"${node}"`)
        && output.includes('<teamrun_upstream_context>\n') && output.includes('"files":["outputs/campaign-copy.md"]')
        && output.includes('示例上游摘要：活动文案已完成，价格、地址和日期待确认。')
        && output.endsWith(`<node_task>${task}</node_task>\n\n<teamrun_execution_rules>\n${values['execution.rules.body']}\n</teamrun_execution_rules>\n\n${protocol}`);
    }, { variant, rule });
    if (variant === 'reviewContinuation') await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, 'team-prompts-execution-preview.png'), timeout: 5_000 });
  }

  private async observeNativePreview(phase: string, selector: string, matches: (output: string | null) => boolean,
    example?: { variant: RepairExample; rule: string; target: DeclarationExample; refusal: DeclarationExample } | { variant: ExecutionExample; rule: string } | { group: 'design' | 'introduction' }) {
    const output = await this.electron.page.locator(selector).textContent({ timeout: 5_000 });
    const audit = await this.audit();
    const calls = audit.added.filter(call => call.command === 'team.prompts.preview' && !this.previewCallIds.has(call.callId));
    for (const call of calls) this.previewCallIds.add(call.callId);
    const agrees = matches(output) && calls.length === 1 && calls[0].status === 'succeeded' && calls[0].end !== null;
    await this.record({ phase, bodySha256: output === null ? null : sha256(output), calls, auditPages: audit.pages, agrees,
      ...(example === undefined ? {} : { ...example, output }),
    });
    if (!agrees) throw new Error(`Team prompt ${phase} did not show the expected output from a new native preview call`);
  }

  async observeRestoredGate(gate: Gate) {
    if (!this.baseline) return;
    const agrees = isDeepStrictEqual(gate, this.baseline.gate);
    await this.record({ phase: 'restored-gate', gate, agrees });
    if (!agrees) throw new Error('The original developer-mode switch and Team prompts navigation were not restored');
  }

  async confirmUnchanged() {
    if (!this.baseline) return;
    const catalog = await this.readCatalog();
    const audit = await this.audit();
    const saves = audit.added.filter(call => call.command === 'team.prompts.save');
    const unchanged = isDeepStrictEqual(catalog, this.baseline.catalog) && saves.length === 0;
    await this.record({ phase: 'native-final', catalog: catalogDigests(catalog), auditPages: audit.pages, saves, unchanged });
    if (!unchanged) throw new Error('The Team prompts draft changed the native catalog or admitted a save call');
  }

  async beginSave() {
    const { catalog } = this.requireBaseline();
    const current = await this.readCatalog();
    const audit = await this.audit();
    if (this.saveStarted !== undefined || !isDeepStrictEqual(current, catalog) || this.saveCalls(audit).length) {
      throw new Error('Refusing to save over a different native Team prompt baseline');
    }
    this.saveStarted = Date.now();
    await this.record({ phase: 'before-save', at: this.saveStarted, ...catalogDigests(current), auditPages: audit.pages });
  }

  async confirmSaved(reopened: boolean, ui: SavedEditor) {
    const current = await this.readCatalog();
    const audit = await this.audit();
    const agrees = this.isOwnedSave(current, audit);
    const { body, ...controls } = ui;
    await this.record({ phase: reopened ? 'reopened-save' : 'native-saved', at: Date.now(), catalog: catalogDigests(current), auditPages: audit.pages,
      ui: { ...controls, bodySha256: sha256(body) }, agrees });
    if (!agrees) throw new Error('The saved Discussion body, revision or corresponding native save differs');
    if (reopened) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, 'team-prompts-saved-reopened.png'), timeout: 5_000 });
  }

  async beginRestore() {
    if (this.saveStarted === undefined) return false;
    const { catalog } = this.requireBaseline();
    const current = await this.readCatalog();
    const audit = await this.audit();
    const saves = this.saveCalls(audit);
    const original = isDeepStrictEqual(current, catalog) && saves.length === 0;
    const owned = this.restoreStarted === undefined && this.isOwnedSave(current, audit);
    await this.record({ phase: 'restore-ownership', at: Date.now(), catalog: catalogDigests(current), auditPages: audit.pages, original, owned });
    if (original) return false;
    if (!owned) throw new Error('Refusing to restore without the exact owned body, revision and successful native save');
    this.restoreStarted = Date.now();
    return true;
  }

  async confirmSaveRestored() {
    if (!this.baseline) return;
    const { catalog } = this.baseline;
    const current = await this.readCatalog();
    const audit = await this.audit();
    const saves = this.saveCalls(audit);
    const restored = this.restoreStarted === undefined
      ? isDeepStrictEqual(current, catalog) && saves.length === 0
      : isDeepStrictEqual(current, { ...catalog, revision: catalog.revision + 2 }) && saves.length === 2
        && this.successfulSave(saves[1], this.saveStarted) && this.successfulSave(saves[0], this.restoreStarted)
        && saves[1].end <= saves[0].start;
    const otherOperations = audit.added.filter(call => call.command !== 'team.prompts.save' && call.command !== 'team.prompts.read');
    await this.record({ phase: 'native-save-final', at: Date.now(), catalog: catalogDigests(current), auditPages: audit.pages, saves,
      saveStarted: this.saveStarted, restoreStarted: this.restoreStarted, restored, otherOperations });
    if (!restored || otherOperations.length) throw new Error('Original prompt values were not restored or another Team operation was admitted');
  }

  private saveCalls(audit: Awaited<ReturnType<TeamPrompts['audit']>>) {
    return audit.added.filter(call => call.command === 'team.prompts.save');
  }

  private successfulSave(call: PromptAuditCall, started: number | undefined): call is PromptAuditCall & { end: number } {
    return started !== undefined && call.start >= started && call.end !== null && call.end >= call.start && call.status === 'succeeded';
  }

  private isOwnedSave(current: Catalog, audit: Awaited<ReturnType<TeamPrompts['audit']>>) {
    const { catalog, draft } = this.requireBaseline();
    const saves = this.saveCalls(audit);
    return isDeepStrictEqual(current, { ...catalog, revision: catalog.revision + 1, values: { ...catalog.values, [bodyKey]: draft } })
      && saves.length === 1 && this.successfulSave(saves[0], this.saveStarted);
  }

  private async audit() {
    const { anchor } = this.requireBaseline();
    const pages = (await this.calls.auditSince('organization', anchor)).map(({ before, next, items }) => ({
      before, next, items: items.map(({ callId, command, status, start, end }) => ({ callId, command, status, start, end })),
    }));
    const rows = pages.flatMap(page => page.items);
    return { pages, added: anchor === null ? rows : rows.slice(0, rows.findIndex(call => call.callId === anchor)) };
  }

  private async readCatalog(): Promise<Catalog> {
    const reply = await this.electron.fetchHostApi({ path: '/api/team/prompts', method: 'POST', body: { operation: 'team.prompts.read' }, timeoutMs: 5_000 });
    const catalog = reply.ok ? reply.data.json as Catalog | undefined : undefined;
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !catalog || typeof catalog.values?.[bodyKey] !== 'string') {
      throw new Error('Native Team prompts catalog read is unavailable');
    }
    return catalog;
  }

  private requireBaseline() {
    if (!this.baseline) throw new Error('The native Team prompts baseline was not captured');
    return this.baseline;
  }

  private async record(observation: unknown) {
    const { catalog, anchor, gate, draft, invalidDraft } = this.requireBaseline();
    this.observations.push(observation);
    await writeFile(join(this.electron.outputDirectory, 'team-prompts-draft.json'), JSON.stringify({
      anchor, gate, draft, invalidDraft, baseline: catalogDigests(catalog), observations: this.observations,
    }, null, 2));
  }
}

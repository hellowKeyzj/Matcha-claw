import { Interaction, notes } from '@serenity-js/core';
import { UseElectron } from '../abilities/use-electron.ability.js';

type Project = { projectId: string; title: string; rootPath: string; isCurrent: boolean; createdAtMs: number; openedAtMs: number };
type Catalog = { currentProjectId: string | null; projects: Project[] };
type Call = { callId: string; command: string };

async function read(electron: UseElectron, path: string, body?: unknown): Promise<Record<string, unknown>> {
  const reply = await electron.fetchHostApi({ path, method: body === undefined ? 'GET' : 'POST', body });
  if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !reply.data.json || typeof reply.data.json !== 'object') {
    throw new Error(`Wiki library public read failed: ${path}`);
  }
  return reply.data.json as Record<string, unknown>;
}

async function catalog(electron: UseElectron): Promise<Catalog> {
  const value = await read(electron, '/api/wiki/projects') as Partial<Catalog>;
  if (!Array.isArray(value.projects) || !(value.currentProjectId === null || typeof value.currentProjectId === 'string')
    || value.projects.some(project => !project.projectId || !project.title || !project.rootPath || typeof project.isCurrent !== 'boolean'
      || !Number.isSafeInteger(project.createdAtMs) || !Number.isSafeInteger(project.openedAtMs))
    || new Set(value.projects.map(project => project.projectId)).size !== value.projects.length
    || value.projects.filter(project => project.isCurrent).length !== (value.currentProjectId === null ? 0 : 1)
    || value.projects.some(project => project.isCurrent !== (project.projectId === value.currentProjectId))) {
    throw new Error('Wiki library catalog or current project is invalid');
  }
  return value as Catalog;
}

async function calls(electron: UseElectron): Promise<Call[]> {
  const value = await read(electron, '/api/calls/list', { module: 'wiki', limit: 200 });
  if (!Array.isArray(value.items)) throw new Error('Wiki call catalog is invalid');
  return value.items as Call[];
}

export const ReadWikiLibraryBaseline = () => Interaction.where('#actor records the public library catalog, templates and call baseline without opening or creating a project', async actor => {
  const electron = actor.abilityTo(UseElectron);
  const value = await catalog(electron);
  const templates = await read(electron, '/api/wiki/project-templates');
  if (!Array.isArray(templates.templates) || templates.templates.some(template => !template || typeof template.id !== 'string')
    || !templates.templates.some(template => template.id === 'general') || !templates.templates.some(template => template.id === 'research')) {
    throw new Error('Wiki library templates are unavailable');
  }
  const marker = `e2e-wiki-cancel-${Date.now()}`;
  if (value.projects.some(project => `${project.title}\n${project.rootPath}`.toLowerCase().includes(marker))) {
    throw new Error('The cancellation draft must not match an existing library');
  }
  await notes().set('wikiLibraryCatalog', value).performAs(actor);
  await notes().set('wikiLibraryTemplateCount', templates.templates.length).performAs(actor);
  await notes().set('wikiLibraryCalls', (await calls(electron)).map(call => call.callId)).performAs(actor);
  await notes().set('wikiLibraryDraft', { name: marker, path: `${electron.profileRoot}/${marker}` }).performAs(actor);
});

export const ConfirmWikiLibraryUnchanged = () => Interaction.where('#actor confirms the complete project catalog and current selection are unchanged and no project mutation was submitted', async actor => {
  const electron = actor.abilityTo(UseElectron);
  const before = await actor.answer(notes<{ wikiLibraryCatalog: Catalog }>().get('wikiLibraryCatalog'));
  const baseline = await actor.answer(notes<{ wikiLibraryCalls: string[] }>().get('wikiLibraryCalls'));
  const after = await catalog(electron);
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Wiki browsing or cancellation changed project registration, metadata or current selection');
  if ((await calls(electron)).some(call => !baseline.includes(call.callId) && call.command.startsWith('project.'))) {
    throw new Error('Wiki browsing or cancellation submitted a project mutation');
  }
  await notes().set('wikiLibraryUnchanged', true).performAs(actor);
});

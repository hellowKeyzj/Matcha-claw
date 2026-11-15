import { Question, notes } from '@serenity-js/core';
import type { Answerable } from '@serenity-js/core';
import { Attribute, Text } from '@serenity-js/web';
import { AccountPage } from '../pages/account.page.js';
import { AccessManagementPage } from '../pages/access-management.page.js';

type AccessNotes = {
  accessManagement: {
    marker: string;
    access: {
      host: { name: string }; members: { id: string; name: string }[]; roles: { id: string; name: string }[];
      resources: { id: string; name: string; sourceId: string }[];
    };
    peers: { clients: { name: string; phase: string }[]; capabilities: { sourceId: string; name: string; presentation?: { kind: string; targetId: string; targetName: string; operation: string } }[] };
  };
  accessSidebarCollapsed: boolean;
};
type Section = 'available' | 'resources' | 'clients' | 'members' | 'roles';
export const AccessBaselineWasSaved = () => notes<AccessNotes>().has('accessManagement');
export const AccessMarker = () => notes<AccessNotes>().get('accessManagement').marker;
export const AccessHostName = () => notes<AccessNotes>().get('accessManagement').access.host.name;
export const AccessSidebarIsCollapsed = () => AccountPage.expandSidebar.isVisible();
export const AccessSidebarWasCollapsed = () => notes<AccessNotes>().get('accessSidebarCollapsed');

export const AccessObservation = () => Question.about('the visible Access inventory without changing permission or network state', async actor => ({
  heading: await actor.answer(Text.of(AccessManagementPage.heading)),
  section: await actor.answer(Attribute.called('data-section').of(AccessManagementPage.table)),
  selected: await actor.answer(Text.of(AccessManagementPage.selectedSection)),
  busy: await actor.answer(Attribute.called('aria-busy').of(AccessManagementPage.inventory)),
  hostName: await actor.answer(Text.of(AccessManagementPage.hostName)),
  names: await actor.answer(Text.ofAll(AccessManagementPage.names)), rows: await actor.answer(Text.ofAll(AccessManagementPage.rows)),
  counts: await actor.answer(Text.ofAll(AccessManagementPage.counts)), empty: await actor.answer(Text.ofAll(AccessManagementPage.empty)),
  clientOptions: await actor.answer(Text.ofAll(AccessManagementPage.clientOptions)),
  sheets: await actor.answer(AccessManagementPage.sheets.count()), details: await actor.answer(AccessManagementPage.details.count()),
  errors: await actor.answer(Text.ofAll(AccessManagementPage.errors)),
}));

export const AccessInventoryMatches = (section: Section, query: Answerable<string> = '') => Question.about(`the ${section} inventory exactly matches public Access identities and counts`, async actor => {
  const { access, peers } = await actor.answer(notes<AccessNotes>().get('accessManagement'));
  const ui = await actor.answer(AccessObservation());
  const chinese = ui.selected === '可用能力' || ui.selected === '我的共享' || ui.selected === '客户端' || ui.selected === '成员' || ui.selected === '角色';
  const titles = new Map<Section, string>([['available', chinese ? '可用能力' : 'Available capabilities'], ['resources', chinese ? '我的共享' : 'My shares'],
    ['clients', chinese ? '客户端' : 'Clients'], ['members', chinese ? '成员' : 'Members'], ['roles', chinese ? '角色' : 'Roles']]);
  const roleName = (name: string) => name === 'admin' ? chinese ? '管理员' : 'Administrators' : name === 'member' ? chinese ? '普通成员' : 'Members' : name;
  let expected: string[] = [];
  if (section === 'members') expected = access.members.map(value => value.name);
  if (section === 'roles') expected = access.roles.map(value => roleName(value.name));
  if (section === 'clients') expected = peers.clients.map(value => value.name);
  if (section === 'resources') {
    const operations = new Map([['runtime.list', chinese ? '查看运行时' : 'List runtimes'], ['agent.ask', chinese ? '发送消息' : 'Send message'],
      ['wiki.read', chinese ? '读取文档' : 'Read document'], ['wiki.search', chinese ? '搜索文档' : 'Search documents'],
      ['folder.list', chinese ? '列目录' : 'List directory'], ['folder.read', chinese ? '读取文本' : 'Read text'], ['folder.write', chinese ? '写入文本' : 'Write text']]);
    const groups = new Map<string, string[]>();
    for (const resource of access.resources) {
      const capability = peers.capabilities.find(value => value.sourceId === resource.sourceId);
      const presentation = capability?.presentation;
      const key = presentation ? `${presentation.kind}:${presentation.targetId}` : resource.sourceId;
      const names = groups.get(key) ?? [];
      names.push(presentation ? operations.get(presentation.operation) ?? capability!.name : capability?.name ?? resource.name);
      groups.set(key, names);
    }
    expected = [...groups.values()].flat();
  }
  const search = (await actor.answer(query)).trim().toLocaleLowerCase();
  expected = expected.filter(name => !search || name.toLocaleLowerCase().includes(search));
  const counts = [access.resources.length, peers.clients.length, access.members.length, access.roles.length].map(String);
  const clientOptions = [chinese ? '选择已配对客户端' : 'Choose a paired client', ...peers.clients.filter(client => client.phase === 'paired').map(client => client.name)];
  if (section === 'available' && JSON.stringify(ui.clientOptions) !== JSON.stringify(clientOptions)) return false;
  if (ui.section !== section || ui.heading !== titles.get(section) || ui.selected !== ui.heading || ui.busy !== 'false' || ui.errors.length
    || ui.hostName !== access.host.name || JSON.stringify(ui.names) !== JSON.stringify(expected) || ui.rows.length !== expected.length
    || JSON.stringify(ui.counts) !== JSON.stringify(counts)) return false;
  if (expected.length > 0) return ui.empty.length === 0;
  const empty = search ? chinese ? '没有匹配结果' : 'No matching results'
    : section === 'available' ? peers.clients.some(client => client.phase === 'paired') ? chinese ? '选择已配对客户端' : 'Choose a paired client'
      : chinese ? '连接客户端，查看获准能力' : 'Connect a client to see granted capabilities'
      : new Map<Section, string>([['resources', chinese ? '暂无共享' : 'No shares'], ['members', chinese ? '暂无成员' : 'No members'],
        ['roles', chinese ? '暂无角色' : 'No roles'], ['clients', chinese ? '暂无已配对客户端' : 'No paired clients']]).get(section);
  return ui.empty.length === 1 && (section === 'available' && !search ? ui.empty[0].startsWith(empty!) : ui.empty[0] === empty);
});
export const AccessFirstDetailName = (section: Section) => Question.about('the first visible entity full detail title including its shared target', async actor => {
  const name = (await actor.answer(Text.ofAll(AccessManagementPage.names))).at(0) ?? '';
  if (section !== 'resources') return name;
  const { access, peers } = await actor.answer(notes<AccessNotes>().get('accessManagement'));
  const resource = access.resources.at(0);
  const presentation = peers.capabilities.find(capability => capability.sourceId === resource?.sourceId)?.presentation;
  return presentation ? `${presentation.targetName} · ${name}` : name;
});
export const AccessDetailMatches = (name: Answerable<string>) => Question.about('the opened detail belongs to the exact visible inventory name', async actor =>
  await actor.answer(AccessManagementPage.details.count()) === 1 && await actor.answer(Text.of(AccessManagementPage.detailHeading)) === await actor.answer(name),
);
export const AccessSelectedName = () => notes<{ accessSelectedName: string }>().get('accessSelectedName');

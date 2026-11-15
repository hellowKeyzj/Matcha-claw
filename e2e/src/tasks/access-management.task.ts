import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Navigate, Value, isEnabled, isVisible } from '@serenity-js/web';
import { PrepareAccessManagement, RecordAccessManagement } from '../interactions/access-management.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { AccessManagementPage } from '../pages/access-management.page.js';
import {
  AccessBaselineWasSaved, AccessDetailMatches, AccessFirstDetailName, AccessHostName, AccessInventoryMatches, AccessMarker,
  AccessObservation, AccessSelectedName, AccessSidebarIsCollapsed, AccessSidebarWasCollapsed,
} from '../questions/access-management.question.js';
import { EnterChat } from './chat.task.js';

type Section = 'available' | 'resources' | 'clients' | 'members' | 'roles';
const SectionName = (section: Section) => new Map<Section, RegExp>([
  ['available', /^(可用能力|Available capabilities)/], ['resources', /^(我的共享|My shares)/], ['clients', /^(客户端|Clients)/],
  ['members', /^(成员|Members)/], ['roles', /^(角色|Roles)/],
]).get(section)!;
const ObserveAccess = (phase: string) => Task.where(`#actor records ${phase} presentation and independently re-reads unchanged public facts`,
  notes().set('accessManagementUi', AccessObservation()), RecordAccessManagement(phase),
);
const SelectAccessSection = (section: Section) => Task.where(`#actor selects ${section} through Access navigation`,
  Click.on(AccessManagementPage.section(SectionName(section))),
  Wait.upTo(Duration.ofSeconds(45)).until(AccessInventoryMatches(section), equals(true)),
);
const CloseAccessSheet = () => Task.where('#actor cancels the local draft and verifies the sheet collection is empty',
  Click.on(AccessManagementPage.cancel), Wait.until(AccessManagementPage.sheets.count(), equals(0)),
);
const BrowseAccessSection = (section: Section) => Task.where(`#actor checks ${section} exact names, no-match search, clearing and details without mutations`,
  SelectAccessSection(section), ObserveAccess(`${section}-initial`),
  Enter.theValue(AccessMarker()).into(AccessManagementPage.search),
  Wait.until(AccessInventoryMatches(section, AccessMarker()), equals(true)), ObserveAccess(`${section}-search-no-results`),
  Clear.theValueOf(AccessManagementPage.search), Wait.until(AccessInventoryMatches(section), equals(true)), ObserveAccess(`${section}-search-cleared`),
  Check.whether(AccessManagementPage.rows.count(), equals(0)).andIfSo().otherwise(
    notes().set('accessSelectedName', AccessFirstDetailName(section)),
    Click.on(AccessManagementPage.firstEntity),
    Wait.until(AccessDetailMatches(AccessSelectedName()), equals(true)),
    ObserveAccess(`${section}-detail`), Click.on(AccessManagementPage.closeDetail), Wait.until(AccessManagementPage.details.count(), equals(0)),
  ),
);
const GoToAccess = () => Task.where('#actor enters Access management through the real application navigation',
  EnterChat(), Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(AccessManagementPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(AccessManagementPage.refresh, isEnabled()),
);
export const OpenAccessManagement = () => Task.where('#actor opens Access management and binds its original public facts',
  EnterChat(), notes().set('accessSidebarCollapsed', AccessSidebarIsCollapsed()),
  GoToAccess(), PrepareAccessManagement(), Wait.upTo(Duration.ofSeconds(45)).until(AccessInventoryMatches('available'), equals(true)), ObserveAccess('initial'),
);
export const BrowseAccessManagement = () => Task.where('#actor browses shared resources, members, roles and clients without issuing permission or network commands',
  BrowseAccessSection('resources'), BrowseAccessSection('members'), BrowseAccessSection('roles'), BrowseAccessSection('clients'),
  SelectAccessSection('members'), Click.on(AccessManagementPage.refresh), Wait.until(AccessManagementPage.refresh, isEnabled()),
  Wait.until(AccessInventoryMatches('members'), equals(true)), ObserveAccess('refreshed'),
);
export const CancelAccessManagementDrafts = () => Task.where('#actor checks host-name, role, resource and pairing draft gates then cancels without submitting any mutation',
  Click.on(AccessManagementPage.editHostName), Wait.until(AccessManagementPage.sheets.count(), equals(1)),
  Ensure.that(Value.of(AccessManagementPage.sheetInput), equals(AccessHostName())),
  Clear.theValueOf(AccessManagementPage.sheetInput), Ensure.that(AccessManagementPage.submit.isEnabled(), equals(false)),
  Enter.theValue(AccessMarker()).into(AccessManagementPage.sheetInput), Ensure.that(AccessManagementPage.submit.isEnabled(), equals(true)),
  CloseAccessSheet(), ObserveAccess('host-name-cancelled'),
  SelectAccessSection('roles'), Click.on(AccessManagementPage.createRole), Wait.until(AccessManagementPage.sheets.count(), equals(1)),
  Ensure.that(AccessManagementPage.submit.isEnabled(), equals(false)), Enter.theValue(AccessMarker()).into(AccessManagementPage.sheetInput),
  Ensure.that(AccessManagementPage.submit.isEnabled(), equals(true)), CloseAccessSheet(), ObserveAccess('role-cancelled'),
  SelectAccessSection('resources'), Click.on(AccessManagementPage.register), Wait.until(AccessManagementPage.sheets.count(), equals(1)),
  Ensure.that(AccessManagementPage.submit.isEnabled(), equals(false)), CloseAccessSheet(), ObserveAccess('registration-cancelled'),
  SelectAccessSection('clients'), Click.on(AccessManagementPage.invite), Wait.until(AccessManagementPage.sheets.count(), equals(1)),
  Ensure.that(AccessManagementPage.submit.isEnabled(), equals(false)), Enter.theValue(AccessMarker()).into(AccessManagementPage.invitationName),
  Clear.theValueOf(AccessManagementPage.invitationLimit), Enter.theValue('0').into(AccessManagementPage.invitationLimit), Ensure.that(AccessManagementPage.submit.isEnabled(), equals(false)),
  Clear.theValueOf(AccessManagementPage.invitationLimit), Enter.theValue('129').into(AccessManagementPage.invitationLimit), Ensure.that(AccessManagementPage.submit.isEnabled(), equals(false)),
  Clear.theValueOf(AccessManagementPage.invitationLimit), Enter.theValue('128').into(AccessManagementPage.invitationLimit), Ensure.that(AccessManagementPage.submit.isEnabled(), equals(true)),
  CloseAccessSheet(), ObserveAccess('invitation-cancelled'),
  Click.on(AccessManagementPage.connect), Wait.until(AccessManagementPage.sheets.count(), equals(1)),
  Ensure.that(AccessManagementPage.submit.isEnabled(), equals(false)), Enter.theValue(AccessMarker()).into(AccessManagementPage.connectionCode),
  Ensure.that(AccessManagementPage.submit.isEnabled(), equals(true)), CloseAccessSheet(), ObserveAccess('connection-cancelled'),
);
export const ReloadAccessManagement = () => Task.where('#actor reloads the same Renderer and verifies the original native Access facts and default inventory',
  Navigate.reloadPage(), GoToAccess(), Wait.upTo(Duration.ofSeconds(45)).until(AccessInventoryMatches('available'), equals(true)), ObserveAccess('reloaded'),
);
export const RestoreAccessManagement = () => Task.where('#actor closes only this scenario local drafts, restores navigation and verifies public facts remain unchanged',
  Check.whether(AccessBaselineWasSaved(), equals(true)).andIfSo(
    Check.whether(AccessManagementPage.sheets.count(), equals(1)).andIfSo(CloseAccessSheet()),
    Check.whether(AccessManagementPage.page, isVisible()).andIfSo().otherwise(GoToAccess()),
    Clear.theValueOf(AccessManagementPage.search),
    Check.whether(AccessManagementPage.details.count(), equals(1)).andIfSo(Click.on(AccessManagementPage.closeDetail), Wait.until(AccessManagementPage.details.count(), equals(0))),
    SelectAccessSection('available'), ObserveAccess('restored'), EnterChat(),
    Check.whether(AccessSidebarWasCollapsed(), equals(true)).andIfSo(Check.whether(AccountPage.collapseSidebar, isVisible()).andIfSo(Click.on(AccountPage.collapseSidebar))),
  ),
);

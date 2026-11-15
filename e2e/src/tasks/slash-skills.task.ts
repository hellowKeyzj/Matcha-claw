import { Ensure, contain, equals, isGreaterThan, matches } from '@serenity-js/assertions';
import { Check, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Hover, Press, isActive, isEnabled, isVisible } from '@serenity-js/web';
import { ObserveSlashSkills, RememberSlashSkills, RestoreSlashSkillsUi } from '../interactions/slash-skills.interaction.js';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';
import { ChatModelPage } from '../pages/chat-model.page.js';
import { ChatPage } from '../pages/chat.page.js';
import { SlashSkillsPage } from '../pages/slash-skills.page.js';
import { ChatModelAgentIsActive } from '../questions/chat-model.question.js';
import { ChatInputValue } from '../questions/chat.question.js';
import {
  SlashSkillEmptyText, SlashSkillId, SlashSkillNoMatch, SlashSkillOption, SlashSkillOwnedTexts, SlashSkillQueryText, SlashSkillRemoveLabel,
  SlashSkillSearchText, SlashSkillSelectedId, SlashSkillSelectedText, SlashSkillsSidebarWasVisible, SlashSkillsWereOpened, SlashSkillsWereSaved,
} from '../questions/slash-skills.question.js';
import { EnterChat } from './chat.task.js';

const CloseSlashSuggestions = () => Task.where('#actor closes the actual slash listbox without changing its text',
  Press.the('Escape'), Wait.until(SlashSkillsPage.listboxes.count(), equals(0)),
);
const CheckNoSkillResults = () => Task.where('#actor sees an actual empty suggestion list rather than a loading or error state',
  Wait.until(SlashSkillsPage.listboxes.count(), equals(1)), Wait.until(SlashSkillsPage.options.count(), equals(0)),
  Wait.until(SlashSkillEmptyText(), matches(/^(没有匹配的技能|No matching skills|一致するスキルがありません|Подходящих навыков нет)$/)),
);
export const OpenSlashSkillsJourney = () => Task.where('#actor captures an empty Chat and opens the Matcha draft for slash skill selection',
  EnterChat(), notes().set('slashSkillsSidebarVisible', ChatLayoutPage.sessions.isVisible()), RememberSlashSkills(),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
  Hover.over(ChatModelPage.agent('Matcha Agent', 'Matcha')), Wait.until(ChatModelPage.newDraft('Matcha Agent', 'Matcha'), isEnabled()),
  Click.on(ChatModelPage.newDraft('Matcha Agent', 'Matcha')), Wait.until(ChatModelAgentIsActive('Matcha Agent', 'Matcha'), equals(true)),
  Wait.until(ChatPage.input, isEnabled()), Ensure.that(ChatInputValue(), equals('')), Ensure.that(SlashSkillsPage.selectedSkills.count(), equals(0)),
  Click.on(ChatPage.input), Wait.until(ChatPage.input, isActive()),
  notes().set('slashSkillsOpened', true), ObserveSlashSkills('', false, null, 'initial'),
);
export const SearchSlashSkills = () => Task.where('#actor browses native suggestions, filters case-insensitively and cancels an empty result without sending',
  Enter.theValue('/').into(ChatPage.input), Wait.until(SlashSkillsPage.listboxes.count(), equals(1)),
  Wait.until(SlashSkillsPage.options.count(), isGreaterThan(0)), ObserveSlashSkills('/', false, '', 'all-skills'),
  Enter.theValue(SlashSkillSearchText()).into(ChatPage.input), Wait.until(SlashSkillsPage.options.count(), equals(1)),
  Ensure.that(SlashSkillsPage.option(SlashSkillOption()), isVisible()),
  Wait.until(SlashSkillSelectedId(), equals(SlashSkillId().as(id => `/${id}`))),
  ObserveSlashSkills(SlashSkillSearchText(), false, SlashSkillId(), 'case-insensitive-search'),
  Enter.theValue(SlashSkillNoMatch().as(query => `/${query}`)).into(ChatPage.input), CheckNoSkillResults(),
  ObserveSlashSkills(SlashSkillNoMatch().as(query => `/${query}`), false, SlashSkillNoMatch(), 'no-match'),
  CloseSlashSuggestions(), Ensure.that(ChatInputValue(), equals(SlashSkillNoMatch().as(query => `/${query}`))),
);
export const SelectAndRemoveSlashSkill = () => Task.where('#actor selects with Tab only, excludes the selected skill, removes it and selects it again by mouse',
  Enter.theValue(SlashSkillQueryText(true)).into(ChatPage.input), Wait.until(SlashSkillsPage.options.count(), equals(1)),
  Wait.until(SlashSkillSelectedId(), equals(SlashSkillId().as(id => `/${id}`))), Press.the('Tab'),
  Wait.until(SlashSkillsPage.listboxes.count(), equals(0)), Wait.until(SlashSkillsPage.selectedSkills.count(), equals(1)),
  Wait.until(ChatPage.input, isActive()), Ensure.that(ChatInputValue(), equals(SlashSkillSelectedText())),
  ObserveSlashSkills(SlashSkillSelectedText(), true, null, 'tab-selected'),
  Enter.theValue(SlashSkillQueryText(true)).into(ChatPage.input), CheckNoSkillResults(),
  ObserveSlashSkills(SlashSkillQueryText(true), true, SlashSkillId(), 'selected-excluded'), CloseSlashSuggestions(),
  Click.on(SlashSkillsPage.remove(SlashSkillRemoveLabel())), Wait.until(SlashSkillsPage.selectedSkills.count(), equals(0)),
  Click.on(ChatPage.input), Ensure.that(ChatInputValue(), equals(SlashSkillQueryText(true))),
  ObserveSlashSkills(SlashSkillQueryText(true), false, null, 'removed-text-retained'),
  Enter.theValue(SlashSkillQueryText(false)).into(ChatPage.input), Wait.until(SlashSkillsPage.options.count(), equals(1)),
  Ensure.that(SlashSkillsPage.option(SlashSkillOption()), isVisible()), ObserveSlashSkills(SlashSkillQueryText(false), false, SlashSkillId(), 'available-again'),
  Click.on(SlashSkillsPage.option(SlashSkillOption())), Wait.until(SlashSkillsPage.listboxes.count(), equals(0)),
  Wait.until(SlashSkillsPage.selectedSkills.count(), equals(1)), Wait.until(ChatPage.input, isActive()),
  Ensure.that(ChatInputValue(), equals(SlashSkillSelectedText())), ObserveSlashSkills(SlashSkillSelectedText(), true, null, 'mouse-selected'),
);
export const ClearOwnedSlashSkills = () => Task.where('#actor closes owned suggestions and removes only this journey’s exact skill chip and text',
  Check.whether(SlashSkillsWereOpened(), equals(true)).andIfSo(
    Check.whether(SlashSkillsPage.listboxes.count(), equals(0)).andIfSo().otherwise(CloseSlashSuggestions()),
    Check.whether(SlashSkillsPage.selectedSkills.count(), equals(0)).andIfSo().otherwise(
      Ensure.that(SlashSkillsPage.selectedSkills.count(), equals(1)), Click.on(SlashSkillsPage.remove(SlashSkillRemoveLabel())),
      Wait.until(SlashSkillsPage.selectedSkills.count(), equals(0)),
    ),
    Ensure.that(SlashSkillOwnedTexts(), contain(ChatInputValue())), Clear.theValueOf(ChatPage.input), Wait.until(ChatInputValue(), equals('')),
    ObserveSlashSkills('', false, null, 'cleared'),
  ),
);
export const RestoreSlashSkillsJourney = () => Task.where('#actor restores the exact original empty draft after clearing owned slash skill state',
  Check.whether(SlashSkillsWereSaved(), equals(true)).andIfSo(RestoreSlashSkillsUi()),
);
export const RestoreSlashSkillsSidebar = () => Task.where('#actor independently restores the original session sidebar visibility',
  Check.whether(SlashSkillsWereSaved(), equals(true)).andIfSo(
    Check.whether(SlashSkillsSidebarWasVisible(), equals(false)).andIfSo(
      Check.whether(ChatLayoutPage.collapseSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.collapseSessions)),
    ), Wait.until(ChatLayoutPage.sessions.isVisible(), equals(SlashSkillsSidebarWasVisible())),
  ),
);

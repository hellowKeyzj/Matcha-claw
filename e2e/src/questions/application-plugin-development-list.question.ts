import { Question, notes } from '@serenity-js/core';
import { Text } from '@serenity-js/web';
import { ApplicationDevelopmentListPage } from '../pages/application-plugin-development-list.page.js';

const emptyMessages = ['还没有开发实例。', 'No development instances yet.', '開発インスタンスはまだありません。', 'Экземпляров разработки пока нет.'];

export const DevelopmentListHasBaseline = () => notes().has('applicationDevelopmentListBaseline');
export const DevelopmentListActionTime = () => Question.about('the development list action time', () => Date.now());
export const DevelopmentListIsEmpty = () => Text.ofAll(ApplicationDevelopmentListPage.statuses)
  .as(messages => messages.length === 1 && emptyMessages.includes(messages[0]));
export const DevelopmentListView = () => Question.fromObject({
  heading: Text.of(ApplicationDevelopmentListPage.heading), empty: Text.ofAll(ApplicationDevelopmentListPage.statuses),
  alerts: Text.ofAll(ApplicationDevelopmentListPage.alerts), rows: ApplicationDevelopmentListPage.rows.count(), frames: ApplicationDevelopmentListPage.frames.count(),
});

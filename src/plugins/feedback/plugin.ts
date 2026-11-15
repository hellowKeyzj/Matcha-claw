import { MessageSquareWarning } from 'lucide-react';
import { contribute, definePlugin } from '@/plugin-host/core';
import { workspaceLaunchers } from '@/plugins/workspace/extensions';
import { createFeedbackWorkspacePage } from './open';

export const feedbackPlugin = definePlugin({
  id: 'feedback',
  requires: ['app-shell', 'workspace'],
  contributes: [
    contribute(workspaceLaunchers, {
      id: 'feedback:composer',
      order: 95,
      label: 'feedback:tabTitle',
      defaultLabel: 'Feedback',
      icon: MessageSquareWarning,
      execute: ({ workspace }) => {
        workspace.openPage(createFeedbackWorkspacePage(), { target: 'side' });
      },
    }),
  ],
});

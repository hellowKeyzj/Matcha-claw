import { lazy } from 'react';
import { MessageSquareWarning } from 'lucide-react';
import type { NavigateFunction } from 'react-router-dom';
import i18n from '@/i18n';
import { openGlobalWorkspacePage, queueGlobalWorkspacePage } from '@/plugins/workspace/actions';
import type { WorkspacePage } from '@/plugins/workspace/extensions';

const FeedbackWorkspacePage = lazy(async () => ({
  default: (await import('./FeedbackWorkspacePage')).FeedbackWorkspacePage,
}));

export const FEEDBACK_WORKSPACE_PAGE_ID = 'feedback:composer';
export const FEEDBACK_WORKSPACE_PROVIDER_ID = 'feedback';

export function createFeedbackWorkspacePage(): WorkspacePage {
  return {
    id: FEEDBACK_WORKSPACE_PAGE_ID,
    providerId: FEEDBACK_WORKSPACE_PROVIDER_ID,
    title: i18n.t('feedback:tabTitle'),
    icon: MessageSquareWarning,
    initialPane: 'side',
    lifetime: 'workspace',
    render: (props) => <FeedbackWorkspacePage {...props} />,
  };
}

export function openFeedbackWorkspace(navigate: NavigateFunction, currentPathname: string): void {
  const page = createFeedbackWorkspacePage();
  if (currentPathname === '/') {
    openGlobalWorkspacePage({ page, target: 'side' });
    return;
  }
  queueGlobalWorkspacePage({ page, target: 'side' });
  navigate('/');
}

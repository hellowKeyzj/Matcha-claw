export type TeamRunListInvalidation = 'none' | 'changed' | 'unavailable';

export type TeamRunInvalidation = {
  readonly list: TeamRunListInvalidation;
  readonly design: 'none' | 'workspace' | 'all';
  readonly snapshot: boolean;
  readonly reviews: boolean;
};

export type TeamChange =
  | { readonly kind: 'run'; readonly teamId: string | null; readonly runId: string; readonly projections: TeamRunInvalidation; readonly idempotencyKey?: string }
  | { readonly kind: 'team'; readonly teamId: string; readonly list: boolean; readonly snapshot: boolean }
  | { readonly kind: 'resync' };

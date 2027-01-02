import { useCallback, useMemo } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import type { QueueTab, SortKey } from './verificationModel';

export interface QueueParams {
  /** `decided` lists what was approved and sent back before. */
  view: 'waiting' | 'decided';
  tab: QueueTab;
  /** How the checklists of a team are listed. */
  by: 'checklist' | 'day' | 'team';
  sort: SortKey;
  q: string;
  team: string | null;
  store: string | null;
  person: string | null;
  problems: boolean;
  /** Only what the team head has still to decide. */
  withHead: boolean;
  /** Only what has waited more than a day. */
  overDay: boolean;
  /** The team whose tickets and delegations are open as a page. */
  teamPage: string | null;
  open: string | null;
}

export type QueueParamsPatch = Partial<QueueParams>;

const TABS: readonly QueueTab[] = ['all', 'checklists', 'tickets', 'delegations'];
const SORTS: readonly SortKey[] = ['oldest', 'newest', 'score'];

const VIEWS: readonly QueueParams['by'][] = ['checklist', 'day', 'team'];

const DEFAULTS: QueueParams = {
  view: 'waiting', tab: 'all', by: 'checklist', sort: 'oldest', q: '', team: null, store: null, person: null, problems: false, withHead: false, overDay: false, teamPage: null, open: null,
};

const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

const KEYS: Record<keyof QueueParams, string> = {
  view: 'view', tab: 'tab', by: 'by', sort: 'sort', q: 'q', team: 'dept', store: 'store', person: 'person', problems: 'attn', withHead: 'hod', overDay: 'old', teamPage: 'team', open: 'open',
};

const STEPPED_IN = { steppedIn: true };

/** A filter replaces the address. `step` is for opening something: Back returns from it, and so does `stepOut`. */
export const useQueueParams = () => {
  const navigate = useNavigate();
  const state = useLocation().state as Partial<typeof STEPPED_IN> | null;
  const [searchParams, setSearchParams] = useSearchParams();

  const params = useMemo<QueueParams>(() => ({
    view: searchParams.get('view') === 'decided' ? 'decided' : 'waiting',
    tab: pick(searchParams.get('tab'), TABS, 'all'),
    by: pick(searchParams.get('by'), VIEWS, 'checklist'),
    sort: pick(searchParams.get('sort'), SORTS, 'oldest'),
    q: searchParams.get('q') ?? '',
    team: searchParams.get('dept'),
    store: searchParams.get('store'),
    person: searchParams.get('person'),
    problems: searchParams.get('attn') === '1',
    withHead: searchParams.get('hod') === '1',
    overDay: searchParams.get('old') === '1',
    teamPage: searchParams.get('team'),
    open: searchParams.get('open'),
  }), [searchParams]);

  const patch = useCallback((change: QueueParamsPatch, { step = false }: { step?: boolean } = {}) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const key of Object.keys(change) as (keyof QueueParams)[]) {
        const value = change[key];
        const isDefault = value === null || value === undefined || value === false || value === DEFAULTS[key];
        if (isDefault) next.delete(KEYS[key]);
        else next.set(KEYS[key], value === true ? '1' : String(value));
      }
      return next;
    }, { replace: !step, state: step ? STEPPED_IN : state });
  }, [setSearchParams, state]);

  const stepOut = useCallback((fallback: QueueParamsPatch) => {
    if (state?.steppedIn) void navigate(-1);
    else patch(fallback);
  }, [navigate, patch, state]);

  return { params, patch, stepOut };
};

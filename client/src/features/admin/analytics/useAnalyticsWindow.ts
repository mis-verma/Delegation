import { useCallback, useMemo } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import type { DateRangeValue } from '../../../components';
import type { GroupBy } from './GroupByControl';
import { defaultWindow, parseDateParam, toDateParam } from './analyticsDisplay';
import { endOfDay } from '../../../lib/dateRange';
import { useOrgToday } from '../../checklist/useOrgToday';

const DEFAULT_GROUP_BY: GroupBy = 'week';
const MAX_SPAN_DAYS = 366;
const STEPPED_IN = { steppedIn: true };

const capFrom = (from: Date, to: Date): Date => {
  const earliest = new Date(to.getFullYear(), to.getMonth(), to.getDate() - (MAX_SPAN_DAYS - 1));
  return from.getTime() < earliest.getTime() ? earliest : from;
};

const parseGroupBy = (value: string | null): GroupBy =>
  value === 'day' || value === 'week' || value === 'month' || value === 'year' ? value : DEFAULT_GROUP_BY;

type SearchPatch = Record<string, string | null>;

/** A filter replaces the address. `step` is for opening something: Back returns from it. */
export const useSearchPatch = () => {
  const navigate = useNavigate();
  return useCallback(
    (patch: SearchPatch, { step = false }: { step?: boolean } = {}) => {
      const before = new URLSearchParams(window.location.search);
      const next = new URLSearchParams(before);
      for (const [key, value] of Object.entries(patch)) {
        if (value == null || value === '') next.delete(key);
        else next.set(key, value);
      }
      const search = next.toString();
      if (step && search === before.toString()) return;
      navigate({ search: search ? `?${search}` : '' }, { replace: !step, preventScrollReset: true, state: step ? STEPPED_IN : undefined });
    },
    [navigate],
  );
};

/** For a page's own way out of something opened with `step`: the same as Back, unless a filter changed since. */
export const useStepOut = () => {
  const navigate = useNavigate();
  const patch = useSearchPatch();
  const steppedIn = (useLocation().state as typeof STEPPED_IN | null)?.steppedIn === true;
  return useCallback((fallback: SearchPatch) => {
    if (steppedIn) void navigate(-1);
    else patch(fallback);
  }, [navigate, patch, steppedIn]);
};

export const useAnalyticsWindow = () => {
  const [params] = useSearchParams();
  const patch = useSearchPatch();

  const groupBy = parseGroupBy(params.get('by'));
  const fromParam = params.get('from');
  const toParam = params.get('to');

  const today = useOrgToday();
  const showAll = params.get('range') === 'all';

  const range = useMemo<DateRangeValue>(() => {
    const from = parseDateParam(fromParam);
    const to = parseDateParam(toParam);
    if (from && to && from.getTime() <= to.getTime()) return { from: capFrom(from, to), to };
    if (showAll) return { from: null, to: null };
    const now = parseDateParam(today) ?? new Date();
    return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: new Date(now.getFullYear(), now.getMonth(), now.getDate()) };
  }, [fromParam, toParam, showAll, today]);

  const from = useMemo(() => range.from?.toISOString(), [range]);
  const to = useMemo(() => (range.to ? endOfDay(range.to).toISOString() : undefined), [range]);

  const fallbackWindow = useMemo(() => defaultWindow(groupBy === 'year' ? 'month' : groupBy, parseDateParam(today) ?? undefined), [groupBy, today]);
  const windowFrom = from ?? fallbackWindow.from;
  const windowTo = to ?? fallbackWindow.to;

  const handleGroupBy = useCallback((next: GroupBy) => patch({ by: next === DEFAULT_GROUP_BY ? null : next }), [patch]);
  const handleRange = useCallback((next: DateRangeValue) => {
    if (!next.from || !next.to) {
      patch({ from: null, to: null, range: 'all', zf: null, zt: null });
      return;
    }
    const from = capFrom(next.from, next.to);
    if (from.getTime() !== next.from.getTime()) toast.info('Pick up to one year at a time. Showing the last 12 months of what you picked.');
    patch({ from: toDateParam(from), to: toDateParam(next.to), range: null, zf: null, zt: null });
  }, [patch]);

  return { params, patch, groupBy, range, from, to, windowFrom, windowTo, handleGroupBy, handleRange };
};

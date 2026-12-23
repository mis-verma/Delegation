import { useInfiniteQuery, useQuery, keepPreviousData } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import { checklistDecisionApi, type ChecklistDecisionResult } from '../../api/checklistDecisions';
import { handleQueryRetry } from '../../lib/queryHelpers';
import { monthRange } from './decisionMonths';

export type { ChecklistDecision, ChecklistDecisionDay, ChecklistDecisionResult } from '../../api/checklistDecisions';

const DECISIONS_KEY = ['checklist-instances', 'decisions'] as const;
const DAY_PAGE_SIZE = 30;
const STALE_MS = 30_000;

export const useDecidedTodayQuery = (allowed = true) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: [...DECISIONS_KEY, 'today'],
    queryFn: () => checklistDecisionApi.list({ limit: 200 }).then((r) => r.data),
    enabled: !!token && allowed,
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
  });
};

/** How many were approved and sent back on each day of a month. The decisions themselves load a day at a time. */
export const useDecisionMonthQuery = (month: string, enabled: boolean) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: [...DECISIONS_KEY, 'month', month],
    queryFn: () => checklistDecisionApi.list({ ...monthRange(month), limit: 1 }).then((r) => r.meta.days),
    enabled: !!token && enabled,
    retry: handleQueryRetry,
    staleTime: STALE_MS,
  });
};

/** One day's approvals and send-backs, newest first, a page at a time. */
export const useDecisionDayQuery = (day: string, result: ChecklistDecisionResult | undefined, enabled: boolean) => {
  const { token } = useAuth();
  return useInfiniteQuery({
    queryKey: [...DECISIONS_KEY, 'day', day, result ?? 'all'],
    queryFn: ({ pageParam }) => checklistDecisionApi.list({ from: day, to: day, result, page: pageParam, limit: DAY_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.hasNext ? last.meta.page + 1 : undefined),
    enabled: !!token && enabled,
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
  });
};

import { useCallback, useMemo } from 'react';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { useAuth } from '../../context/AuthContext';
import { checklistInstanceApi, type ApprovalResponseStatus } from '../../api/checklistInstances';
import { handleQueryRetry } from '../../lib/queryHelpers';
import { boardGroups, entryKey, RANGE_STEPS, rangeFrom, type RangeDays } from './approvalBoard';

const RESPONSES_PAGE_SIZE = 30;
const STALE_MS = 30_000;

const boardKey = (days: RangeDays) => ['checklist-instances', 'approval-board', days] as const;

/** How far back to look, kept in the address so Back returns to the same view. */
export const useApprovalRange = (): [RangeDays, (days: RangeDays) => void] => {
  const [params, setParams] = useSearchParams();
  const setDays = useCallback((days: RangeDays) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (days === RANGE_STEPS[0]) next.delete('days');
    else next.set('days', String(days));
    return next;
  }, { replace: true }), [setParams]);
  return [rangeFrom(params.get('days')), setDays];
};

export const useApprovalBoardQuery = (days: RangeDays) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: boardKey(days),
    queryFn: () => checklistInstanceApi.getApprovalBoard(days),
    enabled: !!token,
    retry: handleQueryRetry,
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
  });
};

/** The checklist being looked at, with every store that sends it in. After a tap on the board it is there at once. */
export const useBoardGroup = (definitionId: string, storeId: string, days: RangeDays) => {
  const { data } = useApprovalBoardQuery(days);
  return useMemo(() => {
    const key = entryKey({ definitionId, storeId });
    const group = data && boardGroups(data).find(({ stores }) => stores.some((entry) => entryKey(entry) === key));
    return { entry: group?.stores.find((entry) => entryKey(entry) === key), stores: group?.stores };
  }, [data, definitionId, storeId]);
};

export const useApprovalResponsesQuery = (definitionId: string, storeId: string, days: RangeDays, status: ApprovalResponseStatus | undefined) => {
  const { token } = useAuth();
  return useInfiniteQuery({
    queryKey: ['checklist-instances', 'approval-responses', definitionId, storeId, days, status ?? 'all'],
    queryFn: ({ pageParam }) => checklistInstanceApi.getApprovalResponses(definitionId, { storeId, days, status, page: pageParam, limit: RESPONSES_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.hasNext ? last.meta.page + 1 : undefined),
    enabled: !!token && !!definitionId && !!storeId,
    retry: handleQueryRetry,
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
  });
};

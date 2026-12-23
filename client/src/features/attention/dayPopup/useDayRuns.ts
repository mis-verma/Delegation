import { useEffect } from 'react';
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { checklistInstanceApi } from '../../../api/checklistInstances';
import { handleQueryRetry } from '../../../lib/queryHelpers';
import { runsOnDay } from './dayRuns';

const DAY_MS = 86_400_000;
const RUN_LIMIT = 200;

type DayRunsOf = { assigneeId: string } | { definitionId: string };

const dayRunsQuery = (of: DayRunsOf, date: string) => {
  const by = 'assigneeId' in of ? 'due' : 'start';
  return queryOptions({
    queryKey: ['checklist-instances', 'day-runs', of, date],
    queryFn: async () => {
      // One day earlier too: an overnight checklist starts the evening before the morning it is due.
      const from = new Date(Date.parse(`${date}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);
      const { data } = await checklistInstanceApi.list({ ...of, from: by === 'due' ? from : date, to: date, limit: RUN_LIMIT });
      return runsOnDay(data, date, by);
    },
    retry: handleQueryRetry,
    staleTime: 60_000,
  });
};

/** The runs behind one cell. `nearby` days load in the background, so the arrows show them at once. */
export const useDayRuns = (of: DayRunsOf, date: string, nearby: readonly (string | undefined)[] = []) => {
  const client = useQueryClient();
  const query = useQuery(dayRunsQuery(of, date));
  const ready = query.isSuccess;
  const next = nearby.filter(Boolean).join(',');
  const ofKey = JSON.stringify(of);
  useEffect(() => {
    if (!ready || !next) return;
    for (const day of next.split(',')) void client.prefetchQuery(dayRunsQuery(JSON.parse(ofKey) as DayRunsOf, day));
  }, [client, ready, next, ofKey]);
  return query;
};

import { useEffect, useMemo } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { invalidateScoreCaches } from '../../lib/queryHelpers';
import { createSharedRun } from '../../lib/sharedRun';
import { QUEUE_KEY, ROOT_KEY, dropDecided, isQueueKey, type DecisionKind } from './decisionCache';

const QUEUE_SYNC_AFTER_MS = 20_000;
/** Approving one after another reloads the counts and history once per gap, not once per tap. */
const COUNTS_GAP_MS = 4_000;

export interface DecisionTarget {
  id: string;
  kind?: DecisionKind;
}

const createDecisionRefresher = (queryClient: QueryClient) => {
  const syncTimers = new Map<DecisionKind, number>();
  const decidedKinds = new Set<DecisionKind>();

  const markOthersStale = () => {
    void Promise.allSettled([
      queryClient.invalidateQueries({ queryKey: ['analytics'], refetchType: 'none' }),
      queryClient.invalidateQueries({ queryKey: ['audit-logs'], refetchType: 'none' }),
      invalidateScoreCaches(queryClient),
    ]);
  };

  const scheduleQueueSync = (kind: DecisionKind) => {
    window.clearTimeout(syncTimers.get(kind));
    syncTimers.set(kind, window.setTimeout(() => {
      syncTimers.delete(kind);
      void queryClient.refetchQueries({ queryKey: QUEUE_KEY[kind], type: 'active' });
    }, QUEUE_SYNC_AFTER_MS));
  };

  const refreshCounts = createSharedRun(() => {
    const kinds = [...decidedKinds];
    decidedKinds.clear();
    markOthersStale();
    return Promise.allSettled(kinds.map((kind) =>
      queryClient.invalidateQueries({ queryKey: [ROOT_KEY[kind]], predicate: (q) => !isQueueKey(q.queryKey) }),
    ));
  }, COUNTS_GAP_MS);

  const refresh = async (target?: DecisionTarget | DecisionTarget[]) => {
    const targets = (Array.isArray(target) ? target : target ? [target] : []).filter((t): t is Required<DecisionTarget> => !!t.kind);
    if (targets.length === 0) {
      markOthersStale();
      await Promise.all(Object.values(ROOT_KEY).map((root) => queryClient.invalidateQueries({ queryKey: [root] })));
      return;
    }
    for (const kind of new Set(targets.map((t) => t.kind))) {
      dropDecided(queryClient, kind, targets.filter((t) => t.kind === kind).map((t) => t.id));
      void queryClient.invalidateQueries({ queryKey: QUEUE_KEY[kind], refetchType: 'none' });
      decidedKinds.add(kind);
      scheduleQueueSync(kind);
    }
    await refreshCounts();
  };

  const cancelSync = () => {
    for (const timer of syncTimers.values()) window.clearTimeout(timer);
    syncTimers.clear();
  };

  return { refresh, cancelSync };
};

export const useRefreshAfterDecision = () => {
  const queryClient = useQueryClient();
  const { refresh, cancelSync } = useMemo(() => createDecisionRefresher(queryClient), [queryClient]);
  useEffect(() => cancelSync, [cancelSync]);
  return refresh;
};

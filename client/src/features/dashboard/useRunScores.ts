import { useMemo } from 'react';
import { useMyFocusChecklistsQuery, usePendingVerificationChecklistInstancesQuery } from '../checklist/hook';
import { scoresOf } from '../checklist/pointsScore';
import { complianceToneClass } from '../checklist/checklistDisplay';
import { DASHBOARD_QUERY_OPTIONS } from '../../lib/dashboardQuery';
import type { ChecklistInstance } from '../../api/checklistInstances';

export interface RunScore {
  value: string;
  label: string;
  tone: string;
}

const PENDING_PAGE = 50;

const scoreOf = (run: ChecklistInstance): RunScore => {
  const s = scoresOf(run);
  const submitted = run.verificationStatus !== 'NOT_SUBMITTED';
  if (submitted && s.compliance !== null) return { value: `${s.compliance}%`, label: 'Score', tone: complianceToneClass(s.compliance) };
  return { value: `${s.done}/${s.total}`, label: 'Done', tone: s.total > 0 && s.done === s.total ? 'text-success' : 'text-text' };
};

/** Scores of the checklist runs a popup lists, read from data Home already loads: the user's own runs and the approval queue. */
export const useRunScores = (runIds: readonly string[], enabled: boolean): ReadonlyMap<string, RunScore> => {
  const wanted = enabled && runIds.length > 0;
  const own = useMyFocusChecklistsQuery({ ...DASHBOARD_QUERY_OPTIONS });
  const pending = usePendingVerificationChecklistInstancesQuery(PENDING_PAGE, wanted);
  return useMemo(() => {
    const scores = new Map<string, RunScore>();
    if (!wanted) return scores;
    const ids = new Set(runIds);
    const runs = [...(own.data ?? []), ...(pending.data?.pages.flatMap((p) => p.data) ?? [])];
    for (const run of runs) if (ids.has(run.id) && !scores.has(run.id)) scores.set(run.id, scoreOf(run));
    return scores;
  }, [wanted, runIds, own.data, pending.data]);
};

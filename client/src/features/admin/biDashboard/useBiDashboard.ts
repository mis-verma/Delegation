import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { leaveStatsApi } from '../../../api/leave';
import { reportApi } from '../../../api/reports';
import type { ExplorerParams, ExplorerView, MatrixParams } from '../../../api/scores';
import { useAuth } from '../../../context/AuthContext';
import { handleQueryRetry } from '../../../lib/queryHelpers';
import { orgDayWindow } from '../../dashboard/scoreDrill';
import { useScoreExplorer } from '../../scores/useScoreExplorer';
import { useBiMatrix } from '../analytics/bi/useBiMatrix';
import { trendPeriodFor } from './biDashboardData';

export interface DayWindow { from: string; to: string }
export interface BiScope { storeId: string; departmentId: string; personId: string }

/** The view the headline figures are read from: heads list people, everyone else departments, so the page fetches it once. */
export type TeamView = 'department' | 'person';

const OPTIONS = { staleTime: 60_000, refetchOnWindowFocus: false, retry: handleQueryRetry, placeholderData: keepPreviousData } as const;

const filters = (scope: BiScope) => ({
  ...(scope.storeId ? { storeId: scope.storeId } : {}),
  ...(scope.departmentId ? { departmentId: scope.departmentId } : {}),
});

/** Scores for the picked store and department, split by department or person. */
export const useScopedExplorer = (win: DayWindow | null, scope: BiScope, view: ExplorerView, enabled = true) =>
  useScoreExplorer(win ? { from: win.from, to: win.to, view, ...filters(scope) } : null, enabled);

/** Every store side by side. Stores sit above departments, so this view takes no store or department filter. */
export const useStoreExplorer = (win: DayWindow | null, enabled: boolean) =>
  useScoreExplorer(win ? { from: win.from, to: win.to, view: 'store' } : null, enabled);

const focusExplorer = (win: DayWindow, scope: BiScope, teamView: TeamView): ExplorerParams =>
  scope.personId
    ? { from: win.from, to: win.to, view: 'module', parentId: scope.personId }
    : { from: win.from, to: win.to, view: teamView, ...filters(scope) };

/** The headline figures: one person's when a person is picked, else the picked store and department's. */
export const useFocusExplorer = (win: DayWindow | null, scope: BiScope, teamView: TeamView) =>
  useScoreExplorer(win ? focusExplorer(win, scope, teamView) : null);

const focusMatrix = (win: DayWindow, scope: BiScope, teamView: TeamView): MatrixParams => {
  const base = { from: win.from, to: win.to, period: trendPeriodFor(win.from, win.to) };
  return scope.personId
    ? { ...base, view: 'checklist', parentId: scope.personId }
    : { ...base, view: teamView, ...filters(scope) };
};

/** The score trend for the same focus as the headline figures. */
export const useScopedTrend = (win: DayWindow | null, scope: BiScope, teamView: TeamView) =>
  useBiMatrix(win ? focusMatrix(win, scope, teamView) : null);

export const useApprovalTat = (win: DayWindow | null, scope: BiScope) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['analytics', 'approval-tat', 'bi', win?.from, win?.to, scope.storeId, scope.departmentId] as const,
    queryFn: () => {
      const { start, end } = orgDayWindow(win!.from, win!.to);
      return reportApi.approvalTat(start, end, filters(scope));
    },
    ...OPTIONS,
    enabled: !!token && !!win,
  });
};

export const useLeaveStats = (win: DayWindow | null, scope: BiScope) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['leave', 'stats', win?.from, win?.to, scope.storeId, scope.departmentId] as const,
    queryFn: () => leaveStatsApi.get(win!.from, win!.to, filters(scope)),
    ...OPTIONS,
    enabled: !!token && !!win,
  });
};

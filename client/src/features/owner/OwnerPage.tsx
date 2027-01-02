import { useMemo, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { SlidingTabs, type SlidingTabOption } from '../../components';
import { MoveCards } from '../../components/moveCards';
import { useAuth } from '../../context/AuthContext';
import { useSavedOrder } from '../../lib/savedOrder';
import { useAnalyticsRefresh } from '../admin/analytics/useAnalyticsQueries';
import { useOrgToday } from '../checklist/useOrgToday';
import { ExceptionsCard } from '../dashboard/ExceptionsCard';
import { windowFor } from '../dashboard/scorePeriods';
import { RefreshButton } from '../scores/RefreshButton';
import { capWindowAtToday } from '../scores/useScoreWindow';
import { useScoreExplorer } from '../scores/useScoreExplorer';
import { DepartmentHeadsCard } from './DepartmentHeadsCard';
import { OwnerApprovalsCard } from './OwnerApprovalsCard';
import { OwnerDayByDay } from './OwnerDayByDay';
import { OwnerScoreStrip } from './OwnerScoreStrip';
import { OwnerStoresCard } from './OwnerStoresCard';
import { likeForLikeBefore } from './ownerWindow';
import { useKeptOnBack } from '../../lib/useKeptOnBack';

type OwnerPeriod = 'day' | 'week' | 'month';

const PERIODS: readonly SlidingTabOption<OwnerPeriod>[] = [
  { value: 'day', label: 'Today' },
  { value: 'week', label: 'This week', shortLabel: 'Week' },
  { value: 'month', label: 'This month', shortLabel: 'Month' },
];

const OWNER_CARDS = ['score', 'days', 'heads', 'exceptions'] as const;
type OwnerCard = (typeof OWNER_CARDS)[number];

export const OwnerPage = () => {
  const { user } = useAuth();
  const today = useOrgToday();
  const [period, setPeriod] = useKeptOnBack<OwnerPeriod>('period', 'month');

  const current = useMemo(() => {
    const raw = windowFor(period, 0, today);
    return capWindowAtToday(raw.from, raw.to, today);
  }, [period, today]);
  const before = useMemo(() => likeForLikeBefore(period, current.from, current.to), [period, current.from, current.to]);

  const now = useScoreExplorer({ from: current.from, to: current.to, view: 'department' });
  const prior = useScoreExplorer({ from: before.from, to: before.to, view: 'department' });
  const nowFresh = now.updating ? undefined : now.data;
  const priorFresh = prior.updating ? undefined : prior.data;
  const failed = now.isError && !nowFresh;
  const retry = () => void now.refetch();

  const queryClient = useQueryClient();
  const { updatedAt, isRefreshing, refresh } = useAnalyticsRefresh();
  const refreshAll = () => {
    void refresh();
    void queryClient.invalidateQueries({ queryKey: ['exceptions'] });
    void queryClient.invalidateQueries({ queryKey: ['assignable-users'] });
  };

  const [order, moveCard] = useSavedOrder(`tm-owner-order:${user?.id ?? 'anon'}`, OWNER_CARDS);
  const cards: Record<OwnerCard, ReactNode> = {
    score: (
      <OwnerScoreStrip
        total={nowFresh?.total}
        before={priorFresh?.total}
        failed={failed}
        onRetry={retry}
        detailHref={`/admin/scores?${new URLSearchParams({ view: 'module', from: current.from, to: current.to }).toString()}`}
      />
    ),
    days: (
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <OwnerDayByDay />
        <div className="flex min-w-0 flex-col gap-3">
          <OwnerApprovalsCard from={current.from} to={current.to} />
          <OwnerStoresCard from={current.from} to={current.to} />
        </div>
      </div>
    ),
    heads: <DepartmentHeadsCard departments={nowFresh?.rows} loading={!nowFresh && !now.isError} failed={failed} onRetry={retry} from={current.from} to={current.to} />,
    exceptions: <ExceptionsCard />,
  };

  return (
    <div className="flex w-full flex-col gap-3 pt-2.5">
      <h1 className="sr-only">Owner view</h1>
      <div className="flex items-center justify-between gap-2">
        <SlidingTabs label="Period" options={PERIODS} value={period} onChange={setPeriod} size="sm" fill="phone" className="max-sm:min-w-0 max-sm:flex-1" />
        <RefreshButton updatedAt={updatedAt} isRefreshing={isRefreshing} onRefresh={refreshAll} />
      </div>

      <MoveCards cards={order.map((id) => ({ id, node: cards[id] }))} onMove={moveCard} className="gap-3" />
    </div>
  );
};

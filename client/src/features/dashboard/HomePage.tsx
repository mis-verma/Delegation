import { Suspense, lazy, startTransition, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { Globe2, SlidersHorizontal, User, Users } from 'lucide-react';
import { HomeSection } from './HomeSection';
import { CustomizeHomeSheet } from './CustomizeHomeSheet';
import { useHomeLayout, type HomeSectionId } from './homeLayout';
import { haptic } from '../../lib/haptics';
import { useAuth } from '../../context/AuthContext';
import { useNow } from '../../lib/useNow';
import { Skeleton, type SlidingTabOption } from '../../components';
import { useTicketsPagedQuery } from '../tickets/hook';
import { NumbersTodaySection } from './NumbersTodaySection';
import type { StatScope } from './HomeStats';
import { clearDashboardOrigin } from '../../lib/dashboardOrigin';
import { teamApprovalFigure } from './approvalFigures';
import { OvertimeNotice } from './OvertimeNotice';
import { OverdueTicketsPopup } from './OverdueTicketsPopup';
import { EnableAlertsBanner } from '../notifications/EnableAlertsBanner';
import { useOrgToday } from '../checklist/useOrgToday';
import { StreakGoalCard } from './StreakGoalCard';
import { CoverBanner } from './CoverBanner';
import { dashboardViewFor } from './dashboardView';
import { canUseScoreExplorer } from '../scores/teamScoreView';
import { useDashboardSummaries } from './useDashboardSummaries';
import { useApprovalSources } from './useApprovalSources';
import { usePcApprovalBuckets } from '../pc/usePcApprovalBuckets';
import type { Ticket } from '../../api/ticket';

const TeamWeekHeat = lazy(() => import('./TeamWeekHeat').then((m) => ({ default: m.TeamWeekHeat })));
const CriticalRunsPanel = lazy(() => import('../checklist/instance/CriticalRunsPanel').then((m) => ({ default: m.CriticalRunsPanel })));
const MyTeamCard = lazy(() => import('../attention/MyTeamCard').then((m) => ({ default: m.MyTeamCard })));

const NO_TICKETS: Ticket[] = [];

const STAT_SCOPE_KEY = 'tm-home-stat-scope';

const readStatScope = (): StatScope => {
  try {
    return window.localStorage.getItem(STAT_SCOPE_KEY) === 'mine' ? 'mine' : 'overall';
  } catch {
    return 'overall';
  }
};

const PANEL_FALLBACK = <Skeleton className="h-64 rounded-2xl" />;

const HomeHeading = () => {
  const now = useNow();
  return <h1 className="sr-only">Today, {new Date(now).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h1>;
};

export const HomePage = () => {
  const { user } = useAuth();
  const userId = user?.id;
  const dashboardView = useMemo(() => dashboardViewFor(user?.role), [user?.role]);
  const hasTabs = dashboardView.hasTeamTabs;
  const orgToday = useOrgToday();
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');

  const approvalSources = useApprovalSources();
  const queueHref = approvalSources.queueHref ?? '/verify';

  useEffect(() => clearDashboardOrigin(), []);

  const layout = useHomeLayout(userId);
  const [customizing, setCustomizing] = useState<HomeSectionId | 'menu' | null>(null);

  const rawScope = params.get('scope');
  const statScope: StatScope = rawScope === 'mine' || rawScope === 'overall' ? rawScope : readStatScope();
  const ownStats = hasTabs && statScope === 'mine';
  const changeStatScope = (next: StatScope) => {
    if (next === statScope) return;
    haptic('tap');
    startTransition(() => {
      setParams((prev) => {
        const out = new URLSearchParams(prev);
        out.set('scope', next);
        return out;
      }, { replace: true });
    });
    try {
      window.localStorage.setItem(STAT_SCOPE_KEY, next);
    } catch {
      return;
    }
  };

  const summaries = useDashboardSummaries(!hasTabs || ownStats ? 'mine' : undefined);
  const lateTicketsQuery = useTicketsPagedQuery({ page: 1, bucket: 'delayed', assigneeIds: userId ? [userId] : [] }, !!userId);
  const approvalBuckets = usePcApprovalBuckets();
  const myLateTickets = lateTicketsQuery.data?.data ?? NO_TICKETS;
  const myLateTotal = lateTicketsQuery.data?.meta?.total;

  const scopeOptions: readonly SlidingTabOption<StatScope>[] = [
    { value: 'overall', label: dashboardView.orgWide ? 'Overall' : 'My team', icon: dashboardView.orgWide ? Globe2 : Users },
    { value: 'mine', label: 'My own', icon: User },
  ];

  const approvalSourcesLoading = approvalSources.isPending;
  const approvalTotal = approvalBuckets.total;
  const approvalFailed = approvalSources.hasError;
  const teamApproval = useMemo(
    () => teamApprovalFigure(
      approvalTotal,
      queueHref,
      approvalSourcesLoading && approvalTotal.pending === 0,
      approvalFailed && approvalTotal.pending === 0,
      { delegation: approvalBuckets.delegation, tickets: approvalBuckets.ticket, checklist: approvalBuckets.checklist },
    ),
    [approvalTotal, approvalBuckets.delegation, approvalBuckets.ticket, approvalBuckets.checklist, queueHref, approvalSourcesLoading, approvalFailed],
  );
  const currentScope: StatScope = hasTabs ? statScope : 'mine';
  const teamLabel = dashboardView.orgWide ? 'Overall' : 'My team';
  const statSection = () => (
    <NumbersTodaySection
      view="work"
      scope={currentScope}
      teamLabel={teamLabel}
      kpi={summaries.kpi}
      approval={teamApproval}
      scopeOptions={hasTabs ? scopeOptions : undefined}
      onScopeChange={hasTabs ? changeStatScope : undefined}
    />
  );

  const sectionIds: readonly HomeSectionId[] = hasTabs
    ? ['stats', 'streak', ...(dashboardView.isHod ? (['myTeam'] as const) : []), ...(canUseScoreExplorer(user?.role) ? (['teamWeek'] as const) : [])]
    : ['stats', 'streak'];
  const shown = (id: HomeSectionId) => !layout.isHidden(id);
  const hiddenCount = layout.hiddenCount(sectionIds);
  const section = (id: HomeSectionId, node: ReactNode) =>
    shown(id) ? <HomeSection id={id} onHold={setCustomizing}>{node}</HomeSection> : null;

  const customizeFooter = (
    <div className="flex flex-col items-center gap-2 pt-2">
      {hiddenCount === sectionIds.length && (
        <p className="t-card font-display font-semibold text-text-secondary">Everything on Home is hidden.</p>
      )}
      <button
        type="button"
        onClick={() => setCustomizing('menu')}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border/60 bg-surface px-4 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 ease-out cursor-pointer hover:border-primary-500/40 hover:text-text active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40"
      >
        <SlidersHorizontal size={14} aria-hidden="true" />
        Customize Home
        {hiddenCount > 0 && (
          <span className="rounded-full bg-primary-500/10 px-2 py-0.5 tabular-nums text-primary-700 dark:bg-primary-500/15 dark:text-primary-300">{hiddenCount} hidden</span>
        )}
      </button>
      <p className="t-meta text-text-muted">
        <span className="pointer-fine:hidden">Press and hold any section to hide or show it.</span>
        <span className="pointer-coarse:hidden">Pick which sections show on your Home.</span>
      </p>
    </div>
  );

  if (hasTabs && requested === 'approvals') return <Navigate to={queueHref} replace />;

  return (
    <div className="flex w-full flex-col gap-6 pt-2.5">
      <HomeHeading />

      <OverdueTicketsPopup tickets={myLateTickets} total={myLateTotal} userId={userId} />
      <CoverBanner />
      <OvertimeNotice today={orgToday} />
      <EnableAlertsBanner />

      {hasTabs ? (
        <>
          {section('stats', statSection())}
          {dashboardView.isHod && <Suspense fallback={null}><CriticalRunsPanel /></Suspense>}
          {section('streak', <StreakGoalCard />)}
          <Suspense fallback={PANEL_FALLBACK}>
            {dashboardView.isHod && section('myTeam', <MyTeamCard />)}
            {section('teamWeek', <TeamWeekHeat />)}
          </Suspense>
          {customizeFooter}
        </>
      ) : (
        <>
          {section('stats', statSection())}
          {section('streak', <StreakGoalCard />)}
          {customizeFooter}
        </>
      )}

      {customizing && (
        <CustomizeHomeSheet
          sections={sectionIds}
          focusId={customizing === 'menu' ? null : customizing}
          isHidden={layout.isHidden}
          onChange={layout.setVisible}
          onShowAll={layout.showAll}
          onClose={() => setCustomizing(null)}
        />
      )}
    </div>
  );
};

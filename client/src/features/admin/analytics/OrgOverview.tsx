import { memo, useCallback, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { AlertTriangle, ArrowLeft, ArrowRight, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, NoticeBanner, SlidingTabs, type SlidingTabOption, TabSlide } from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { MoveCards } from '../../../components/moveCards';
import { useSavedOrder } from '../../../lib/savedOrder';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { AnalyticsControlBar, GroupBySelect, type GroupBy } from './GroupByControl';
import { useAnalyticsWindow, useSearchPatch, useStepOut } from './useAnalyticsWindow';
import { TaskChecklistKpiSection } from './TaskChecklistKpiSection';
import { TicketKpiSection } from './TicketKpiSection';
import { ChecklistInstanceKpiSection } from './ChecklistInstanceKpiSection';
import { AnalyticsSummaryStrip } from './AnalyticsSummaryStrip';
import { BiOverview } from './bi/BiOverview';
import { OverviewRanking } from './OverviewRanking';
import { LiveFigures } from './LiveFigures';
import { OrgCountsStrip } from './OrgCountsStrip';
import { ExportRegistryProvider, OverviewExportMenu } from './ExportRegistry';
import { TopPeopleCard } from './TopPeopleCard';
import { useAnalyticsRefresh } from './useAnalyticsQueries';
import { useOverviewScoreWindow } from './useOverviewScores';
import type { Department } from '../../../api/departments';
import type { Store } from '../../../api/stores';

type SectionValue = 'delegations' | 'store-checklists' | 'tickets';

const SECTION_TABS: readonly SlidingTabOption<SectionValue>[] = [
  { value: 'delegations', label: 'Delegations' },
  { value: 'store-checklists', label: 'Store checklists', shortLabel: 'Checklists' },
  { value: 'tickets', label: 'Tickets' },
];

const DEFAULT_SECTION: SectionValue = 'delegations';
const SECTIONS_ANCHOR_ID = 'overview-sections';

const isOrgWide = (role?: string) => role === 'ADMIN' || role === 'PC' || role === 'OWNER';

interface ScopeNoticeProps {
  role?: string;
  departmentId?: string | null;
  storeId?: string | null;
  departments?: Department[];
  stores?: Store[];
  isUnavailable: boolean;
}

const ScopeNotice = memo(({ role, departmentId, storeId, departments, stores, isUnavailable }: ScopeNoticeProps) => {
  if (role !== 'MANAGER' && role !== 'SENIOR') return null;
  if (isUnavailable) return null;

  const department = departments?.find((d) => d.id === departmentId);
  const store = stores?.find((s) => s.id === storeId);

  if (role === 'MANAGER' ? !department : !departmentId && !storeId) {
    return (
      <NoticeBanner tone="warning" icon={AlertTriangle}>
        No {role === 'MANAGER' ? 'department' : 'store or department'} is assigned to your account, so there are no numbers to show yet. Ask an admin to set one.
      </NoticeBanner>
    );
  }
  if (!departmentId) {
    return (
      <NoticeBanner tone="warning" icon={AlertTriangle}>
        No department is assigned to your account, so scores and checklists are empty. Ticket and delegation charts show {store?.name ?? 'your store'}. Ask an admin to set a department.
      </NoticeBanner>
    );
  }

  return (
    <NoticeBanner tone="info" icon={Info}>
      You are seeing numbers for {department?.name ?? 'your department'} only.
    </NoticeBanner>
  );
});
ScopeNotice.displayName = 'ScopeNotice';

const SECTION_VIEW = { delegations: TaskChecklistKpiSection, 'store-checklists': ChecklistInstanceKpiSection, tickets: TicketKpiSection } as const;

interface OverviewTabsProps {
  groupBy: GroupBy;
  from?: string;
  to?: string;
  windowFrom?: string;
  windowTo?: string;
  isOrgWideRole: boolean;
}

const OverviewTabs = memo(({ groupBy, from, to, windowFrom, windowTo, isOrgWideRole }: OverviewTabsProps) => {
  const [params] = useSearchParams();
  const patch = useSearchPatch();

  const requested = params.get('tab');
  const section: SectionValue = SECTION_TABS.find((t) => t.value === requested)?.value ?? DEFAULT_SECTION;
  const Section = SECTION_VIEW[section];

  return (
    <section id={SECTIONS_ANCHOR_ID} tabIndex={-1} aria-label="Performance by area" className="flex flex-col gap-3 scroll-mt-4 focus:outline-none">
      <SlidingTabs label="Performance area" options={SECTION_TABS} value={section} onChange={(v) => patch({ tab: v === DEFAULT_SECTION ? null : v }, { step: true })} size="sm" fill="phone" className="w-full sm:w-fit max-sm:[&_button]:px-1" />
      <TabSlide at={SECTION_TABS.findIndex((t) => t.value === section)}>
        <Section groupBy={groupBy} from={from} to={to} windowFrom={windowFrom} windowTo={windowTo} isOrgWideRole={isOrgWideRole} />
      </TabSlide>
    </section>
  );
});
OverviewTabs.displayName = 'OverviewTabs';

type OverviewCard = 'live' | 'scores' | 'ranking' | 'counts';

export const OrgOverview = () => {
  const { user } = useAuth();
  const orgWide = isOrgWide(user?.role);
  const { params, patch, groupBy, range, from, to, windowFrom, windowTo, handleGroupBy, handleRange } = useAnalyticsWindow();
  const stepOut = useStepOut();
  const detailed = params.get('classic') === '1';
  const isPhone = useMediaQuery('(max-width: 639px)');

  const jumpToSection = useCallback(
    (target: SectionValue) => {
      patch({ tab: target === DEFAULT_SECTION ? null : target }, { step: true });
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      requestAnimationFrame(() => {
        const section = document.getElementById(SECTIONS_ANCHOR_ID);
        section?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
        section?.focus({ preventScroll: true });
      });
    },
    [patch],
  );
  // Year by year only says something over several years, so it opens on all of them.
  const changeGroupBy = (next: GroupBy) => (next === 'year' ? patch({ by: 'year', from: null, to: null, range: 'all' }) : handleGroupBy(next));
  const scoreWindow = useOverviewScoreWindow(windowFrom, windowTo);
  const { updatedAt, isRefreshing, refresh } = useAnalyticsRefresh();

  const departmentsQuery = useDepartmentsQuery(!orgWide);
  const storesQuery = useStoresQuery(!orgWide);

  const cards: Record<OverviewCard, () => ReactNode> = {
    live: () => <LiveFigures from={windowFrom} to={windowTo} />,
    scores: () => <div className="flex flex-col gap-3"><BiOverview windowFrom={windowFrom} windowTo={windowTo} orgWide={orgWide} simple={isPhone && orgWide} /></div>,
    ranking: () => scoreWindow && (
      <div className={cn('grid grid-cols-1 gap-3', !isPhone && user?.role !== 'PC' && 'xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]')}>
        <OverviewRanking scoreWindow={scoreWindow} />
        {!isPhone && user?.role !== 'PC' && <TopPeopleCard scoreWindow={scoreWindow} />}
      </div>
    ),
    counts: () => <OrgCountsStrip />,
  };
  const cardIds: readonly OverviewCard[] = orgWide ? ['live', 'scores', ...(scoreWindow ? (['ranking'] as const) : []), 'counts'] : ['scores'];
  const [order, moveCard] = useSavedOrder(`tm-overview-order:${user?.id ?? 'anon'}`, cardIds);

  return (
    <ExportRegistryProvider>
      <div className="flex w-full flex-col gap-3 pt-2.5">
        <h1 className="sr-only">Overview and analytics</h1>
        <ScopeNotice
          role={user?.role}
          departmentId={user?.departmentId}
          storeId={user?.storeId}
          departments={departmentsQuery.data}
          stores={storesQuery.data}
          isUnavailable={departmentsQuery.isPending || storesQuery.isPending || departmentsQuery.isError || storesQuery.isError}
        />

        <AnalyticsControlBar
          groupBy={groupBy}
          range={range}
          onRangeChange={handleRange}
          updatedAt={updatedAt}
          isRefreshing={isRefreshing}
          onRefresh={() => void refresh()}
          actions={orgWide || detailed ? <OverviewExportMenu /> : undefined}
        />

        {detailed ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="ghost" size="sm" onClick={() => stepOut({ classic: null, tab: null, by: null, ...(params.get('range') === 'all' ? { range: null } : {}) })} className="min-h-11">
                <ArrowLeft className="size-4" aria-hidden="true" />
                Overview
              </Button>
              <GroupBySelect groupBy={groupBy} onChange={changeGroupBy} />
            </div>
            <AnalyticsSummaryStrip groupBy={groupBy} from={from} to={to} windowFrom={windowFrom} windowTo={windowTo} onViewSection={jumpToSection} isOrgWideRole={orgWide} />
            <OverviewTabs groupBy={groupBy} from={from} to={to} windowFrom={windowFrom} windowTo={windowTo} isOrgWideRole={orgWide} />
          </>
        ) : (
          <>
            <MoveCards cards={order.map((id) => ({ id, node: cards[id]() }))} onMove={moveCard} className="gap-3" />
            <Button variant="ghost" size="sm" onClick={() => patch({ classic: '1' }, { step: true })} className="min-h-11 self-center">
              Detailed numbers
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </>
        )}
      </div>
    </ExportRegistryProvider>
  );
};

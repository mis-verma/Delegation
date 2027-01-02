import { lazy, Suspense, useEffect } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { CircleDashed, ClipboardCheck, ListChecks, Users } from 'lucide-react';
import { Skeleton, TabSlide } from '../../components';
import { SlidingTabs, type SlidingTabOption } from '../../components/slidingTabs';
import { ADMIN_AREA_ROLES } from '../../api/auth';
import { useAuth } from '../../context/AuthContext';
import { useOrgToday } from '../checklist/useOrgToday';
import { carryFilters, fillTabOf, type FillTab } from './carryFilters';
import { FillHeatmapPage } from './FillHeatmapPage';
import { TeamPerformancePanel } from './teams/TeamPerformancePanel';
import { FillRingsPage } from './rings/FillRingsPage';

// Import the modules directly, not the checklist barrel: the barrel drags in the builder and the run detail (~400 KB) that this page never shows.
const loadWeeklyReport = () => import('../checklist/instance/ChecklistWeeklyReport');
const loadComplianceBoard = () => import('../checklist/instance/ChecklistComplianceBoard');
const ChecklistWeeklyReport = lazy(() => loadWeeklyReport().then((m) => ({ default: m.ChecklistWeeklyReport })));
const ChecklistComplianceBoard = lazy(() => loadComplianceBoard().then((m) => ({ default: m.ChecklistComplianceBoard })));

const TABS: readonly SlidingTabOption<FillTab>[] = [
  { value: 'rings', label: 'Full view', icon: CircleDashed },
  { value: 'person', label: 'By person', shortLabel: 'People', icon: Users },
  { value: 'checklist', label: 'By checklist', shortLabel: 'Checklists', icon: ListChecks },
  { value: 'compliance', label: 'Compliance', icon: ClipboardCheck },
];

/** Full view, By person and By checklist share one page through `?by=`, Compliance keeps its own route. */
const TAB_PATH: Record<FillTab, string> = { rings: '/team/fill', person: '/team/fill', checklist: '/team/fill', compliance: '/team/fill/compliance' };

export const FillHub = ({ tab }: { tab?: 'compliance' }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const today = useOrgToday();
  const { user } = useAuth();
  // Load the other view's code now, so switching never waits on it.
  useEffect(() => { void loadWeeklyReport(); void loadComplianceBoard(); }, []);
  const canSeeCompliance = !!user && ADMIN_AREA_ROLES.includes(user.role);
  if (tab === 'compliance' && user && !canSeeCompliance) return <Navigate to="/team/fill" replace />;

  const current: FillTab = tab === 'compliance' ? 'compliance' : fillTabOf(params);
  const tabs = canSeeCompliance ? TABS : TABS.filter((t) => t.value !== 'compliance');

  const choose = (next: FillTab) => {
    const search = carryFilters(current, next, params, today).toString();
    void navigate({ pathname: TAB_PATH[next], search: search && `?${search}` });
  };

  return (
    <div className="flex flex-col gap-3 pt-2.5 sm:gap-4">
      <SlidingTabs label="View" value={current} options={tabs} onChange={choose} size="sm" fill="phone" className="sm:w-fit max-sm:[&_button]:px-1.5 max-sm:[&_button>span]:gap-1.5 max-sm:[&_svg]:hidden" />
      {current !== 'compliance' && <TeamPerformancePanel />}
      <TabSlide at={tabs.findIndex((t) => t.value === current)} className="flex flex-col gap-4">
        {current === 'rings' && <FillRingsPage />}
        {current === 'person' && <FillHeatmapPage />}
        {current === 'checklist' && (
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <ChecklistWeeklyReport />
          </Suspense>
        )}
        {current === 'compliance' && (
          <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
            <ChecklistComplianceBoard />
          </Suspense>
        )}
      </TabSlide>
    </div>
  );
};

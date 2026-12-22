import { lazy, Suspense, useEffect } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { ClipboardCheck, ListChecks, Users } from 'lucide-react';
import { Skeleton } from '../../components';
import { SlidingTabs, type SlidingTabOption } from '../../components/slidingTabs';
import { ADMIN_AREA_ROLES } from '../../api/auth';
import { useAuth } from '../../context/AuthContext';
import { FillHeatmapPage } from './FillHeatmapPage';

// Import the modules directly, not the checklist barrel: the barrel drags in the builder and the run detail (~400 KB) that this page never shows.
const loadWeeklyReport = () => import('../checklist/instance/ChecklistWeeklyReport');
const loadComplianceBoard = () => import('../checklist/instance/ChecklistComplianceBoard');
const ChecklistWeeklyReport = lazy(() => loadWeeklyReport().then((m) => ({ default: m.ChecklistWeeklyReport })));
const ChecklistComplianceBoard = lazy(() => loadComplianceBoard().then((m) => ({ default: m.ChecklistComplianceBoard })));

type FillTab = 'person' | 'checklist' | 'compliance';

const TABS: readonly SlidingTabOption<FillTab>[] = [
  { value: 'person', label: 'By person', shortLabel: 'People', icon: Users },
  { value: 'checklist', label: 'By checklist', shortLabel: 'Checklists', icon: ListChecks },
  { value: 'compliance', label: 'Compliance', icon: ClipboardCheck },
];

/** Where each tab lives: By person and By checklist share one page through `?by=`, Compliance keeps its own route. */
const TAB_LINK: Record<FillTab, { pathname: string; search: string }> = {
  person: { pathname: '/team/fill', search: '' },
  checklist: { pathname: '/team/fill', search: '?by=checklist' },
  compliance: { pathname: '/team/fill/compliance', search: '' },
};

export const FillHub = ({ tab }: { tab?: 'compliance' }) => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  // Load the other view's code now, so switching never waits on it.
  useEffect(() => { void loadWeeklyReport(); void loadComplianceBoard(); }, []);
  const canSeeCompliance = !!user && ADMIN_AREA_ROLES.includes(user.role);
  if (tab === 'compliance' && user && !canSeeCompliance) return <Navigate to="/team/fill" replace />;

  const current: FillTab = tab === 'compliance' ? 'compliance' : params.get('by') === 'checklist' ? 'checklist' : 'person';
  const tabs = canSeeCompliance ? TABS : TABS.filter((t) => t.value !== 'compliance');

  const choose = (next: FillTab) => {
    if (tab !== 'compliance' && next !== 'compliance') {
      setParams((prev) => {
        const solo = new URLSearchParams(prev);
        if (next === 'checklist') solo.set('by', 'checklist');
        else solo.delete('by');
        return solo;
      }, { replace: true });
      return;
    }
    void navigate(TAB_LINK[next]);
  };

  return (
    <div className="flex flex-col gap-3 pt-2.5 sm:gap-4">
      <SlidingTabs label="View" value={current} options={tabs} onChange={choose} size="sm" fill="phone" className="sm:w-fit max-sm:[&_button]:px-1.5 max-sm:[&_button>span]:gap-1.5 max-[360px]:[&_svg]:hidden" />
      <div key={current} className="flex flex-col gap-4 animate-in fade-in duration-150 motion-reduce:animate-none">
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
      </div>
    </div>
  );
};

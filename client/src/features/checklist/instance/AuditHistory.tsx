import { useNavigate } from 'react-router';
import { CalendarDays, ClipboardCheck, Trash2, UserCheck } from 'lucide-react';
import { Button, SlidingTabs, TabSlide, type SlidingTabOption } from '../../../components';
import { AuditPeopleChecked } from './AuditPeopleChecked';
import { AuditRuns } from './AuditRuns';
import { TAB_CHOICES, useAuditHistoryFilters, type AuditHistoryFilters } from './useAuditHistoryFilters';
import { useAuditLookups } from './useAuditLookups';

const ICONS = { audits: ClipboardCheck, dates: CalendarDays, people: UserCheck };
const TABS: readonly SlidingTabOption<AuditHistoryFilters['tab']>[] = TAB_CHOICES.map((tab) => ({ ...tab, icon: ICONS[tab.value] }));

export const AuditHistory = () => {
  const navigate = useNavigate();
  const filters = useAuditHistoryFilters();
  const lookups = useAuditLookups();
  const { tab } = filters;
  return (
    <div className="mx-auto flex w-full max-w-(--container-width) flex-col gap-4 pt-2.5">
      <h1 className="sr-only">Audit history</h1>
      <div className="flex items-center justify-between gap-2">
        <SlidingTabs label="What to show" value={tab} options={TABS} onChange={(next) => filters.patch({ tab: next === 'audits' ? '' : next })} size="sm" fill="phone" className="max-sm:flex-1" />
        <Button variant="outline" size="sm" className="shrink-0 pointer-coarse:h-11 max-sm:size-11 max-sm:p-0" aria-label="Remove old audits" onClick={() => void navigate('/admin/checklist-test-data?kind=audits', { viewTransition: true })}>
          <Trash2 size={16} aria-hidden />
          <span className="max-sm:hidden">Remove old audits</span>
        </Button>
      </div>
      <TabSlide at={TABS.findIndex((t) => t.value === tab)} className="flex flex-col gap-4">
        {tab === 'people'
          ? <AuditPeopleChecked filters={filters} lookups={lookups} />
          : <AuditRuns filters={filters} lookups={lookups} grouped={tab === 'audits'} />}
      </TabSlide>
    </div>
  );
};

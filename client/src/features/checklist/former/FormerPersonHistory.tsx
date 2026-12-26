import { useState } from 'react';
import { ArrowLeft, Building2, ClipboardList, ScanSearch, Store } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Avatar, Button, ChecklistProgressBar, COMPACT_GRID, CompactCardSkeleton, EmptyState, InlineError, LoadIn, PageNav, PANEL_CLASS, SlidingTabs,
  type SlidingTabOption,
} from '../../../components';
import type { Role } from '../../../api/admin';
import { ROLE_META } from '../../admin/roleBadge';
import { RoleChip } from '../../../components/roleChip';
import { formatDate } from '../checklistDisplay';
import { useAuditHistoryQuery, usePersonRunsQuery } from '../hook';
import { AuditRowCard } from '../instance/ChecklistHistory';
import { RunSummaryCard } from '../instance/RunSummaryCard';
import { filledText, leftAgo, type FormerPersonRow } from './formerPeople';

type HistoryTab = 'runs' | 'audits';

const Loading = () => (
  <div className={COMPACT_GRID}>
    {Array.from({ length: 6 }, (_, i) => <CompactCardSkeleton key={i} facts={2} score={false} />)}
  </div>
);

const Runs = ({ personId }: { personId: string }) => {
  const [page, setPage] = useState(1);
  const { data, isPending, isError, refetch } = usePersonRunsQuery(personId, page);
  if (isPending) return <Loading />;
  if (isError) return <InlineError message="We couldn't load their checklists. Check your connection and try again." onRetry={() => refetch()} />;
  if (!data.data.length) return <EmptyState icon={ClipboardList} title="No checklists" description="This person was never part of a checklist run." />;
  return (
    <>
      <LoadIn className={COMPACT_GRID}>
        {data.data.map((run) => {
          const progress = `${run.done}/${run.total} done, ${run.theirs} by them`;
          return (
            <RunSummaryCard key={run.id} run={run} to={`/checklists/${run.id}`} phoneNote={progress}>
              <div className="mt-auto flex flex-col gap-1.5">
                <ChecklistProgressBar done={run.done} total={run.total} bare thin />
                <span className="t-meta font-display tabular-nums text-text-muted">{progress}</span>
              </div>
            </RunSummaryCard>
          );
        })}
      </LoadIn>
      {data.meta.totalPages > 1 && <PageNav page={page} totalPages={data.meta.totalPages} onPageChange={setPage} className="pt-1" />}
    </>
  );
};

const Audits = ({ personId }: { personId: string }) => {
  const [page, setPage] = useState(1);
  const { data, isPending, isError, refetch } = useAuditHistoryQuery({ personId }, { page, limit: 12 });
  if (isPending) return <Loading />;
  if (isError) return <InlineError message="We couldn't load their team checks. Check your connection and try again." onRetry={() => refetch()} />;
  if (!data.data.length) return <EmptyState icon={ScanSearch} title="No team checks" description="Nobody has checked this person." />;
  return (
    <>
      <LoadIn className={cn(COMPACT_GRID, 'items-start')}>
        {data.data.map((row) => <AuditRowCard key={row.id} row={row} />)}
      </LoadIn>
      {data.meta.totalPages > 1 && <PageNav page={page} totalPages={data.meta.totalPages} onPageChange={setPage} className="pt-1" />}
    </>
  );
};

/** Everything one former person did and was audited on. */
export const FormerPersonHistory = ({ person, onBack }: { person: FormerPersonRow; onBack: () => void }) => {
  const [tab, setTab] = useState<HistoryTab>('runs');
  const role = person.role as Role;
  const tabs: SlidingTabOption<HistoryTab>[] = [
    { value: 'runs', label: 'Checklists', icon: ClipboardList, badge: person.runsAssigned },
    { value: 'audits', label: 'Team checks on them', shortLabel: 'Team checks', icon: ScanSearch, badge: person.auditsOnThem },
  ];
  return (
    <div className="view-enter flex min-w-0 flex-col gap-3">
      <Button type="button" variant="ghost" size="sm" onClick={onBack} className="self-start pointer-coarse:h-11">
        <ArrowLeft aria-hidden />
        All former people
      </Button>

      <section className={cn(PANEL_CLASS, 'flex items-center gap-3 p-3 sm:gap-4 sm:p-4')}>
        <Avatar name={person.name} size="xl" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="t-section font-display font-bold leading-snug text-text">{person.name}</h2>
            <RoleChip role={role} label={ROLE_META[role].label} />
          </div>
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 t-meta font-display text-text-secondary [&>li]:flex [&>li]:items-center [&>li]:gap-1.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-text-muted">
            {person.departmentName && <li><Building2 aria-hidden />{person.departmentName}</li>}
            {person.storeName && <li><Store aria-hidden />{person.storeName}</li>}
            <li className="tabular-nums"><ClipboardList aria-hidden />{filledText(person)}</li>
            <li className="text-text-muted" title={formatDate(person.leftAt)}>{leftAgo(person.leftAt)}</li>
          </ul>
        </div>
      </section>

      <SlidingTabs label="History" value={tab} onChange={setTab} options={tabs} fill="phone" className="sm:self-start" />
      {tab === 'runs' ? <Runs personId={person.id} /> : <Audits personId={person.id} />}
    </div>
  );
};

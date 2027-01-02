import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { SearchX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { parseDateParam, toDateParam } from '../../admin/analytics/analyticsDisplay';
import {
  DateRangePicker, EmptyState, InlineError, PageNav, SelectDropdown, type DateRangeValue,
} from '../../../components';
import { personOptions } from '../../../components/userMultiSelect/people';
import { useChecklistInstancesBoardQuery, useStoresQuery } from '../hook';
import { useAssignableUsersQuery } from '../../tickets/hook';
import { ChecklistInstanceCard } from './ChecklistInstanceCard';
import { assigneeNames } from './assigneeNames';
import { HistorySkeleton } from './HistorySkeleton';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

const PAGE_SIZE = 20;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const lastDays = (n: number): DateRangeValue => {
  const to = new Date();
  const from = startOfDay(new Date(to.getFullYear(), to.getMonth(), to.getDate() - (n - 1)));
  return { from, to };
};
type HistoryStatus = '' | 'COMPLETED' | 'OPEN' | 'OVERDUE';
const STATUS_OPTIONS: { value: HistoryStatus; label: string }[] = [
  { value: '', label: 'Any status' },
  { value: 'COMPLETED', label: 'Finished' },
  { value: 'OPEN', label: 'Not finished' },
  { value: 'OVERDUE', label: 'Overdue' },
];

const ALL_TIME: DateRangeValue = { from: null, to: null };

export const ChecklistHistory = () => {
  const [urlParams] = useSearchParams();
  const [range, setRangeState] = useKeptOnBack<DateRangeValue>('range', () => {
    const linkedFrom = parseDateParam(urlParams.get('from'));
    const linkedTo = parseDateParam(urlParams.get('to'));
    return linkedFrom && linkedTo && linkedFrom.getTime() <= linkedTo.getTime() ? { from: linkedFrom, to: linkedTo } : lastDays(7);
  });
  const [storeId, setStoreIdState] = useKeptOnBack('store', () => urlParams.get('store') ?? '');
  const [personId, setPersonIdState] = useKeptOnBack('person', () => urlParams.get('person') ?? '');
  const [status, setStatusState] = useKeptOnBack<HistoryStatus>('status', () => {
    const s = urlParams.get('status');
    return STATUS_OPTIONS.some((o) => o.value === s) ? (s as HistoryStatus) : '';
  });
  const [page, setPage] = useKeptOnBack('page', 1);

  const setRange = (value: DateRangeValue) => { setRangeState(value); setPage(1); };
  const setStoreId = (value: string) => { setStoreIdState(value); setPage(1); };
  const setPersonId = (value: string) => { setPersonIdState(value); setPage(1); };
  const setStatus = (value: string) => { setStatusState(value as HistoryStatus); setPage(1); };
  const clearFilters = () => { setRangeState(ALL_TIME); setStoreIdState(''); setPersonIdState(''); setStatusState(''); setPage(1); };

  const from = range.from ? toDateParam(range.from) : undefined;
  const to = range.to ? toDateParam(range.to) : undefined;

  const { data: stores = [], isLoading: storesLoading } = useStoresQuery();
  const storeNameById = useMemo(() => new Map(stores.map(s => [s.id, s.name])), [stores]);
  const { data: assignable } = useAssignableUsersQuery();
  const peopleNames = useMemo(() => new Map((assignable ?? []).map(u => [u.id, `${u.firstName} ${u.lastName ?? ''}`.trim()])), [assignable]);
  const peopleOptions = useMemo(
    () => [{ value: '', label: 'Everyone' }, ...personOptions(assignable ?? [])],
    [assignable],
  );
  const storeOptions = useMemo(
    () => [{ value: '', label: 'All stores' }, ...stores.map(s => ({ value: s.id, label: s.name }))],
    [stores],
  );

  const checklists = useChecklistInstancesBoardQuery(
    { storeId: storeId || undefined, assigneeId: personId || undefined, status: status || undefined, withoutAudits: true, from, to, page, limit: PAGE_SIZE },
  );

  const rows = checklists.data?.data;
  const rowCount = rows?.length ?? 0;
  const totalPages = checklists.data?.meta.totalPages ?? 1;
  if (checklists.data && !checklists.isPlaceholderData && page > totalPages) setPage(Math.max(1, totalPages));
  const hasFilters = !!range.from || !!range.to || !!storeId || !!personId || !!status;
  const refreshing = checklists.isPlaceholderData;

  const panel = (
    <>
      {checklists.isPending && !checklists.isError && <HistorySkeleton />}

      {checklists.isError && (
        <InlineError message="We couldn't load the history. Check your connection and try again." onRetry={() => checklists.refetch()} />
      )}

      {!checklists.isPending && !checklists.isError && rowCount === 0 && (
        <EmptyState
          icon={SearchX}
          title="No checklists in this range"
          description={hasFilters ? 'Try a wider date range or another store.' : 'Nothing has been recorded yet.'}
          action={hasFilters ? { label: 'Clear filters', onClick: clearFilters } : undefined}
        />
      )}

      {rowCount > 0 && (
        <div
          className={cn(
            'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 transition-opacity duration-200 ease-out',
            refreshing && 'opacity-60',
          )}
          aria-busy={refreshing}
        >
          {rows?.map(instance => (
            <ChecklistInstanceCard
              key={instance.id}
              instance={instance}
              assignees={assigneeNames(instance.assigneeIds, peopleNames)}
              storeName={storeNameById.get(instance.storeId) ?? (storesLoading ? undefined : 'Unknown store')}
            />
          ))}
        </div>
      )}

      {!checklists.isPending && !checklists.isError && totalPages > 1 && (
        <PageNav page={page} totalPages={totalPages} onPageChange={setPage} />
      )}
    </>
  );

  return (
    <div className="mx-auto flex w-full max-w-(--container-width) flex-col gap-4 pt-2.5">
      <h1 className="sr-only">Checklist history</h1>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <DateRangePicker value={range} onChange={setRange} placeholder="All time" placeholderIsValue />
        <SelectDropdown value={storeId} onChange={setStoreId} options={storeOptions} aria-label="Filter by store" />
        <SelectDropdown value={personId} onChange={setPersonId} options={peopleOptions} aria-label="Filter by person" />
        <SelectDropdown value={status} onChange={setStatus} options={STATUS_OPTIONS} aria-label="Filter by status" />
      </div>

      {panel}
    </div>
  );
};

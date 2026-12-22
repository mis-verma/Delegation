import { memo, useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router';
import { Ban, Check, ClipboardCheck, ListChecks, SearchX, Store, TriangleAlert, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { parseDateParam, toDateParam } from '../../admin/analytics/analyticsDisplay';
import {
  DateRangePicker, EmptyState, IconChip, ImageLightbox, InlineError, PageNav, PANEL_CLASS, SelectDropdown, Skeleton, SlidingTabs,
  type DateRangeValue, type SlidingTabOption,
} from '../../../components';
import { UPLOADS_BASE } from '../../../lib/uploadsBase';
import { PhotoTile } from '../../../components/thumbImage';
import { useAuditHistoryQuery, useChecklistInstancesBoardQuery, useStoresQuery } from '../hook';
import { useAssignableUsersQuery } from '../../tickets/hook';
import { AccessoryTile } from './ChecklistInstanceItemAuditCard';
import { ChecklistInstanceCard } from './ChecklistInstanceCard';
import { assigneeNames } from './assigneeNames';
import { formatDate, formatTimeOnly } from '../checklistDisplay';
import type { AuditHistoryRow } from '../../../api/checklistInstances';

const PAGE_SIZE = 20;
const noop = () => {};

type Tab = 'audits' | 'checklists';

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

const personName = (row: AuditHistoryRow) => {
  const name = `${row.personFirstName} ${row.personLastName ?? ''}`.trim();
  return row.personIsActive === false ? `${name} (left)` : name;
};

export const AuditRowCard = memo(({ row }: { row: AuditHistoryRow }) => {
  const missing = row.accessories.filter(a => !a.checked).length;
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const closePreview = useCallback(() => setPreviewSrc(null), []);
  const rowGallery = useMemo(() => row.images.map((img) => `${UPLOADS_BASE}${img.url}`), [row.images]);
  return (
    <article className={cn(PANEL_CLASS, 'flex flex-col gap-3 p-3.5 sm:p-4')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex flex-col gap-0.5">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-text">
            <User size={14} className="text-text-muted shrink-0" aria-hidden />
            <span className="truncate">{personName(row) || 'Unknown person'}</span>
          </h3>
          <p className="t-meta text-text-muted">
            {row.itemLabel} · {row.checklistTitle}
          </p>
          <p className="flex items-center gap-1.5 t-meta text-text-muted flex-wrap">
            {row.storeName && <span className="inline-flex items-center gap-1"><Store size={12} aria-hidden />{row.storeName}</span>}
            <span>{formatDate(row.periodStart)}{row.completedAt ? ` · checked ${formatTimeOnly(row.completedAt)}` : ''}</span>
          </p>
        </div>
        {row.isNotApplicable ? (
          <IconChip disc icon={Ban} tone="bg-text-muted" label="Not applicable" className="shrink-0" />
        ) : row.accessories.length > 0 && (
          <IconChip
            disc
            icon={missing === 0 ? Check : TriangleAlert}
            tone={missing === 0 ? 'bg-success-strong' : 'bg-alert'}
            label={missing === 0 ? 'All in order' : `${missing} missing`}
            labelClassName="tabular-nums"
            className="shrink-0"
          />
        )}
      </div>

      {row.accessories.length > 0 && !row.isNotApplicable && (
        <ul className="flex flex-wrap gap-2">
          {row.accessories.map(a => (
            <li key={a.name}>
              <AccessoryTile name={a.name} checked={a.checked} missing={!a.checked} interactive={false} onToggle={noop} critical={!!a.isCritical} />
            </li>
          ))}
        </ul>
      )}

      {row.images.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {row.images.map((img, i) => (
            <li key={img.id} className="size-16">
              <PhotoTile
                src={`${UPLOADS_BASE}${img.url}`}
                alt={img.originalFilename ?? `photo ${i + 1} from the audit of ${personName(row)}`}
                live={img.captureMethod === 'LIVE'}
                onOpen={() => setPreviewSrc(`${UPLOADS_BASE}${img.url}`)}
                className="rounded-lg"
              />
            </li>
          ))}
        </ul>
      )}

      {row.remarks && (
        <div className="flex flex-col gap-1">
          <p className="t-meta font-semibold text-text-secondary">{row.isNotApplicable ? 'Reason' : 'Remarks'}</p>
          <p className="text-sm text-text-secondary whitespace-pre-wrap break-words">{row.remarks}</p>
        </div>
      )}
      {previewSrc && createPortal(<ImageLightbox src={previewSrc} onClose={closePreview} images={rowGallery} onChange={setPreviewSrc} />, document.body)}
    </article>
  );
});
AuditRowCard.displayName = 'AuditRowCard';

const ListSkeleton = () => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" role="status" aria-label="Loading history">
    <span className="sr-only">Loading history</span>
    {[0, 1, 2, 3, 4, 5].map(i => (
      <div key={i} className={cn(PANEL_CLASS, 'flex flex-col gap-3 p-3.5 sm:p-4')}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-2 flex-1 min-w-0">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <Skeleton className="h-7 w-24 rounded-full shrink-0" />
        </div>
        <Skeleton className="h-1.5 w-full rounded-full" />
      </div>
    ))}
  </div>
);

const TAB_OPTIONS: readonly SlidingTabOption<Tab>[] = [
  { value: 'checklists', label: 'Checklists', icon: ListChecks },
  { value: 'audits', label: 'Audits', icon: ClipboardCheck },
];

export const ChecklistHistory = () => {
  const [urlParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => (urlParams.get('tab') === 'audits' ? 'audits' : 'checklists'));
  const [range, setRangeState] = useState<DateRangeValue>(() => {
    const linkedFrom = parseDateParam(urlParams.get('from'));
    const linkedTo = parseDateParam(urlParams.get('to'));
    return linkedFrom && linkedTo && linkedFrom.getTime() <= linkedTo.getTime() ? { from: linkedFrom, to: linkedTo } : lastDays(7);
  });
  const [storeId, setStoreIdState] = useState(() => urlParams.get('store') ?? '');
  const [personId, setPersonIdState] = useState(() => urlParams.get('person') ?? '');
  const [status, setStatusState] = useState<HistoryStatus>(() => {
    const s = urlParams.get('status');
    return STATUS_OPTIONS.some((o) => o.value === s) ? (s as HistoryStatus) : '';
  });
  const [page, setPage] = useState(1);

  const setRange = (value: DateRangeValue) => { setRangeState(value); setPage(1); };
  const setStoreId = (value: string) => { setStoreIdState(value); setPage(1); };
  const setPersonId = (value: string) => { setPersonIdState(value); setPage(1); };
  const setStatus = (value: string) => { setStatusState(value as HistoryStatus); setPage(1); };
  const changeTab = (next: Tab) => { setTab(next); setPage(1); };
  const clearFilters = () => { setRangeState(ALL_TIME); setStoreIdState(''); setPersonIdState(''); setStatusState(''); setPage(1); };

  const from = range.from ? toDateParam(range.from) : undefined;
  const to = range.to ? toDateParam(range.to) : undefined;

  const { data: stores = [], isLoading: storesLoading } = useStoresQuery();
  const storeNameById = useMemo(() => new Map(stores.map(s => [s.id, s.name])), [stores]);
  const { data: assignable } = useAssignableUsersQuery();
  const peopleNames = useMemo(() => new Map((assignable ?? []).map(u => [u.id, `${u.firstName} ${u.lastName ?? ''}`.trim()])), [assignable]);
  const personOptions = useMemo(
    () => [{ value: '', label: 'Everyone' }, ...(assignable ?? []).map(u => ({ value: u.id, label: `${u.firstName} ${u.lastName ?? ''}`.trim() }))],
    [assignable],
  );
  const storeOptions = useMemo(
    () => [{ value: '', label: 'All stores' }, ...stores.map(s => ({ value: s.id, label: s.name }))],
    [stores],
  );

  const audits = useAuditHistoryQuery(
    { storeId: storeId || undefined, personId: personId || undefined, from, to },
    { page, limit: PAGE_SIZE },
    { enabled: tab === 'audits' },
  );
  const checklists = useChecklistInstancesBoardQuery(
    { storeId: storeId || undefined, assigneeId: personId || undefined, status: status || undefined, from, to, page, limit: PAGE_SIZE },
    { enabled: tab === 'checklists' },
  );

  const active = tab === 'audits' ? audits : checklists;
  const auditRows = audits.data?.data;
  const checklistRows = checklists.data?.data;
  const rowCount = (tab === 'audits' ? auditRows : checklistRows)?.length ?? 0;
  const totalPages = active.data?.meta.totalPages ?? 1;
  if (active.data && !active.isPlaceholderData && page > totalPages) setPage(Math.max(1, totalPages));
  const hasFilters = !!range.from || !!range.to || !!storeId || !!personId || (tab === 'checklists' && !!status);
  const refreshing = active.isPlaceholderData;

  const panel = (
    <>
      {active.isPending && !active.isError && <ListSkeleton />}

      {active.isError && (
        <InlineError message="We couldn't load the history. Check your connection and try again." onRetry={() => active.refetch()} />
      )}

      {!active.isPending && !active.isError && rowCount === 0 && (
        <EmptyState
          icon={SearchX}
          title={tab === 'audits' ? 'No audits in this range' : 'No checklists in this range'}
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
          {tab === 'audits'
            ? auditRows?.map(row => <AuditRowCard key={row.id} row={row} />)
            : checklistRows?.map(instance => (
              <ChecklistInstanceCard
                key={instance.id}
                instance={instance}
                assignees={assigneeNames(instance.assigneeIds, peopleNames)}
                storeName={storeNameById.get(instance.storeId) ?? (storesLoading ? undefined : 'Unknown store')}
              />
            ))}
        </div>
      )}

      {!active.isPending && !active.isError && totalPages > 1 && (
        <PageNav page={page} totalPages={totalPages} onPageChange={setPage} />
      )}
    </>
  );

  return (
    <div className="mx-auto flex w-full max-w-(--container-width) flex-col gap-4 pt-2.5">
      <h1 className="sr-only">Checklist history</h1>

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <SlidingTabs label="History type" value={tab} options={TAB_OPTIONS} onChange={changeTab} size="sm" fill="phone" className="self-start max-sm:self-stretch" />
        <div className={cn('grid grid-cols-2 gap-2', tab === 'checklists' ? 'sm:grid-cols-4' : 'sm:grid-cols-3', 'xl:w-[52rem]')}>
          <div className={cn('min-w-0', tab === 'audits' && 'max-sm:col-span-2')}>
            <DateRangePicker value={range} onChange={setRange} placeholder="All time" placeholderIsValue />
          </div>
          <SelectDropdown value={storeId} onChange={setStoreId} options={storeOptions} aria-label="Filter by store" />
          <SelectDropdown value={personId} onChange={setPersonId} options={personOptions} aria-label="Filter by person" />
          {tab === 'checklists' && <SelectDropdown value={status} onChange={setStatus} options={STATUS_OPTIONS} aria-label="Filter by status" />}
        </div>
      </div>

      {panel}
    </div>
  );
};

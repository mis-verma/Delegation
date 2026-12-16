import { memo, useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router';
import { Ban, Check, ClipboardCheck, History, ListChecks, SearchX, Store, TriangleAlert, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { parseDateParam, toDateParam } from '../../admin/analytics/analyticsDisplay';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  DateRangePicker, EmptyState, IconChip, ImageLightbox, InlineError, PageHeader, PageNav, PANEL_CLASS, SelectDropdown, Skeleton,
  type DateRangeValue,
} from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { ADMIN_AREA_ROLES } from '../../../api/auth';
import { UPLOADS_BASE } from '../../../lib/uploadsBase';
import { PhotoTile } from '../../../components/thumbImage';
import { useAuditHistoryQuery, useChecklistInstancesBoardQuery, useStoresQuery } from '../hook';
import { useAssignableUsersQuery } from '../../tickets/hook';
import { AccessoryTile } from './ChecklistInstanceItemAuditCard';
import { ChecklistInstanceRow } from './ChecklistInstanceRow';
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
            <User size={13} className="text-text-muted shrink-0" aria-hidden />
            <span className="truncate">{personName(row) || 'Unknown person'}</span>
          </h3>
          <p className="t-meta text-text-muted">
            {row.itemLabel} · {row.checklistTitle}
          </p>
          <p className="flex items-center gap-1.5 t-meta text-text-muted flex-wrap">
            {row.storeName && <span className="inline-flex items-center gap-1"><Store size={11} aria-hidden />{row.storeName}</span>}
            <span>{formatDate(row.periodStart)}{row.completedAt ? ` · checked ${formatTimeOnly(row.completedAt)}` : ''}</span>
          </p>
        </div>
        {row.isNotApplicable ? (
          <IconChip icon={Ban} tone="bg-text-muted" label="Not applicable" className="shrink-0" />
        ) : row.accessories.length > 0 && (
          <IconChip
            icon={missing === 0 ? Check : TriangleAlert}
            tone={missing === 0 ? 'bg-success' : 'bg-danger'}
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

const TAB_TRIGGER_CLASS =
  'min-h-11 sm:min-h-8 px-3.5 t-meta border border-transparent data-[state=active]:border-border data-[state=active]:shadow-none';

export const ChecklistHistory = () => {
  const { user } = useAuth();
  const orgWide = !!user && ADMIN_AREA_ROLES.includes(user.role);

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
  const changeTab = (next: string) => { setTab(next as Tab); setPage(1); };
  const clearFilters = () => { setRangeState(ALL_TIME); setStoreIdState(''); setPersonIdState(''); setStatusState(''); setPage(1); };

  const from = range.from ? toDateParam(range.from) : undefined;
  const to = range.to ? toDateParam(range.to) : undefined;

  const { data: stores = [], isLoading: storesLoading } = useStoresQuery();
  const storeNameById = useMemo(() => new Map(stores.map(s => [s.id, s.name])), [stores]);
  const { data: assignable } = useAssignableUsersQuery();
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
              <ChecklistInstanceRow
                key={instance.id}
                instance={instance}
                storeName={storeNameById.get(instance.storeId) ?? (storesLoading ? '' : 'Unknown store')}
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
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        icon={History}
        title="History"
        subtitle={orgWide
          ? 'Past audits and checklists across every store.'
          : 'Past audits and checklists you are picked to review.'}
      />

      <Tabs value={tab} onValueChange={changeTab} className="gap-6">
        <div className={cn(PANEL_CLASS, 'flex flex-col gap-4 p-4 sm:p-5')}>
          <TabsList aria-label="History type" className="self-start">
            <TabsTrigger value="checklists" className={TAB_TRIGGER_CLASS}>
              <ListChecks size={14} aria-hidden />
              Checklists
            </TabsTrigger>
            <TabsTrigger value="audits" className={TAB_TRIGGER_CLASS}>
              <ClipboardCheck size={14} aria-hidden />
              Audits
            </TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5 w-full sm:w-64">
              <span className="t-meta font-display font-medium text-text-secondary">Dates</span>
              <DateRangePicker value={range} onChange={setRange} placeholder="All time" placeholderIsValue />
            </div>
            <div className="flex flex-col gap-1.5 w-full sm:w-48">
              <span className="t-meta font-display font-medium text-text-secondary">Store</span>
              <SelectDropdown
                value={storeId}
                onChange={setStoreId}
                options={storeOptions}
                aria-label="Filter by store"
              />
            </div>
            <div className="flex flex-col gap-1.5 w-full sm:w-56">
              <span className="t-meta font-display font-medium text-text-secondary">Person</span>
              <SelectDropdown
                value={personId}
                onChange={setPersonId}
                options={personOptions}
                aria-label="Filter by person"
              />
            </div>
            {tab === 'checklists' && (
              <div className="flex flex-col gap-1.5 w-full sm:w-44">
                <span className="t-meta font-display font-medium text-text-secondary">Status</span>
                <SelectDropdown
                  value={status}
                  onChange={setStatus}
                  options={STATUS_OPTIONS}
                  aria-label="Filter by status"
                />
              </div>
            )}
          </div>
        </div>

        <TabsContent value="checklists" className="flex flex-col gap-4">{panel}</TabsContent>
        <TabsContent value="audits" className="flex flex-col gap-4">{panel}</TabsContent>
      </Tabs>
    </div>
  );
};

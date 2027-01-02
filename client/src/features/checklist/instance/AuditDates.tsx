import { useNavigate, useParams } from 'react-router';
import { AlarmClockOff, ArrowLeft, Check, ClipboardCheck, Clock, Layers } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DateRangePicker, EmptyState, InlineError, LoadIn, PageNav, Skeleton, ViewToggle } from '../../../components';
import { TableSkeleton } from '../../../components/dataTable';
import { ExportMenu } from '../../../components/exportMenu';
import { FilterPills } from '../../../components/filterPills';
import { exportTitle } from '../../../lib/exportTable';
import { useGoBack } from '../../../lib/historyBack';
import { useViewSwap } from '../../../lib/useViewSwap';
import type { AuditBoardEntry, AuditRunsFilter, ChecklistInstanceStatus } from '../../../api/checklistInstances';
import { dayReportPath } from '../../reports/submissions/dayReport';
import { BACK_BUTTON } from '../../verification/rowParts';
import { useAuditBoardQuery, useAuditRunsQuery } from '../hook';
import { entryKey } from '../storeBoard/groupStores';
import { StoreSwitch } from '../storeBoard/StoreSwitch';
import { auditExportRows } from './auditExport';
import { auditGroups, auditLine } from './auditGroups';
import { AuditRunsTable } from './AuditRunsTable';
import { assigneeNames } from './assigneeNames';
import { ChecklistInstanceCard } from './ChecklistInstanceCard';
import { HistorySkeleton } from './HistorySkeleton';
import { STATUS_CHOICES, useAuditHistoryFilters } from './useAuditHistoryFilters';
import { AUDIT_VIEWS, AUDIT_VIEW_KEY, type AuditView } from './auditViews';
import { useAuditLookups } from './useAuditLookups';

const PAGE_SIZE = 30;

type Pill = 'ALL' | Extract<ChecklistInstanceStatus, 'COMPLETED' | 'DUE' | 'OVERDUE'>;

/** One audit at one store, date by date: who filled it, when, the marks it got, and the days it was missed. */
export const AuditDates = () => {
  const { definitionId = '' } = useParams();
  const navigate = useNavigate();
  const goBack = useGoBack('/checklists/audit-history');
  const { range, runs: { from, to, storeId = '', status }, page, view, patch, setPage, setRange, pathOf } = useAuditHistoryFilters();
  const { stageRef, swapView } = useViewSwap(view, (next: AuditView) => patch({ view: next }));
  const { storeNames, peopleNames, pending } = useAuditLookups();

  const key = entryKey({ definitionId, storeId });
  const { data: board } = useAuditBoardQuery({ from, to });
  const stores = auditGroups(board ?? []).find((group) => group.stores.some((entry) => entryKey(entry) === key))?.stores;
  const entry = stores?.find((store) => entryKey(store) === key);

  const filter: AuditRunsFilter = { from, to, storeId, definitionId, status };
  const { data, isPending, isError, isPlaceholderData, refetch } = useAuditRunsQuery({ ...filter, page, limit: PAGE_SIZE });
  const rows = data?.data ?? [];
  const figures = data?.figures;
  const name = entry?.name ?? data?.audits.find((audit) => audit.id === definitionId)?.name;
  const storeName = entry?.storeName ?? storeNames.get(storeId);
  const severalStores = !!stores && stores.length > 1;

  const openStore = (store: AuditBoardEntry) => void navigate(pathOf(store), { replace: true });

  return (
    <div className="mx-auto flex w-full max-w-(--container-width) flex-col gap-3 pt-2.5">
      <button type="button" onClick={goBack} className={cn(BACK_BUTTON, 'w-fit max-md:hidden')}>
        <ArrowLeft size={16} aria-hidden />
        Back
      </button>
      <header className="flex items-start justify-between gap-3">
        {name || !isPending ? (
          <div className="flex min-w-0 flex-col">
            <h1 className="t-title font-display font-bold tracking-tight text-text">{name ?? 'Audit'}</h1>
            <p className="t-meta font-display text-text-muted">{[!severalStores && storeName, entry && auditLine(entry)].filter(Boolean).join(' · ')}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2" aria-hidden><Skeleton className="h-7 w-56" /><Skeleton className="h-4 w-24" /></div>
        )}
        <div className="shrink-0"><ViewToggle iconOnly tabs={AUDIT_VIEWS} value={view} onChange={swapView} storageKey={AUDIT_VIEW_KEY} /></div>
      </header>

      {severalStores && <StoreSwitch stores={stores} value={key} onPick={openStore} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <FilterPills<Pill>
          label="Show dates"
          active={(status as Pill | undefined) ?? 'ALL'}
          onPick={(pill) => patch({ status: pill === 'ALL' ? '' : pill })}
          pills={[
            { key: 'ALL', label: 'All', icon: Layers, tone: 'bg-primary-700 dark:bg-primary-600', count: figures?.total ?? null },
            { key: 'COMPLETED', label: 'Filled', icon: Check, tone: 'bg-success-strong', count: figures?.finished ?? null },
            { key: 'OVERDUE', label: 'Not filled', icon: AlarmClockOff, tone: 'bg-alert', count: figures?.overdue ?? null },
            { key: 'DUE', label: 'Still open', short: 'Open', icon: Clock, tone: 'bg-solid-muted', count: figures?.due ?? null },
          ]}
        />
        <div className="flex min-w-0 items-center gap-2 max-sm:w-full">
          <div className="min-w-0 flex-1 sm:w-52 sm:flex-none"><DateRangePicker value={range} onChange={setRange} placeholder="All time" placeholderIsValue /></div>
          <ExportMenu
            aria-label="Download this audit"
            filename="audit-dates"
            sheetName="Audit"
            title={exportTitle({ what: name ?? 'Audit', from, to, period: from ? undefined : 'All time', filters: { Store: storeName, Status: STATUS_CHOICES.find((c) => c.value === status)?.label } })}
            getRows={() => auditExportRows(filter, storeNames, peopleNames)}
            disabled={!data?.meta.total || pending}
            iconOnly
            pdf={figures?.finished ? { hint: 'Answers and photos, day by day', onSelect: () => void navigate(dayReportPath({ definitionId, storeId })) } : undefined}
          />
        </div>
      </div>

      <div ref={stageRef} className="relative" aria-busy={isPlaceholderData}>
        {isError && !data ? <InlineError message="Couldn't load this audit." onRetry={() => void refetch()} />
          : isPending ? (view === 'table' ? <TableSkeleton label="Loading dates" /> : <HistorySkeleton />)
          : rows.length === 0 ? <EmptyState icon={ClipboardCheck} title="Nothing here" description={status ? 'Pick another status or more days.' : 'Pick more days to see earlier dates.'} />
          : view === 'table' ? <AuditRunsTable runs={rows} storeNames={storeNames} peopleNames={peopleNames} />
          : (
            <LoadIn className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((run) => <ChecklistInstanceCard key={run.id} instance={run} assignees={assigneeNames(run.assigneeIds, peopleNames)} />)}
            </LoadIn>
          )}
      </div>
      <PageNav page={page} totalPages={data?.meta.totalPages ?? 1} onPageChange={setPage} />
    </div>
  );
};

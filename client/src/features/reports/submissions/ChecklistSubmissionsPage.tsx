import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { CalendarRange, ClipboardList, FileSpreadsheet, ListChecks, Store as StoreIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button, DateRangePicker, EmptyState, InlineError, PageHeader, PageNav, SelectDropdown, Skeleton, ToggleChip, type DateRangeValue } from '../../../components';
import { TableSkeleton } from '../../../components/dataTable';
import { useAuth } from '../../../context/AuthContext';
import { handleQueryRetry, notifyError } from '../../../lib/queryHelpers';
import { downloadBlob, exportTitle, stampedFilename, xlsxBlob, type CellValue } from '../../../lib/exportTable';
import { useStoresQuery } from '../../tickets/hook';
import { checklistReportApi, type ChecklistSubmissionRow, type ChecklistSubmissionsParams, type SubmissionStatusFilter } from '../../../api/checklistReports';
import { FilterPicker } from './FilterPicker';
import { ReportBadge } from './ReportBadge';
import { SubmissionsTable } from './SubmissionsTable';
import { STATUS_FILTER_OPTIONS, dayKey, formatDateTime, formatPeriod, isStatusFilter, keyToDate, shortSubmissionId, submissionStatusOf } from './submissionFormat';

const PAGE_SIZE = 50;
const EXPORT_PAGE_SIZE = 500;

const EXPORT_HEADER = [
  'Submission ID', 'Checklist', 'Submitted for', 'Store', 'Submitted by', 'Started', 'Completed', 'Status',
  'Compliance %', 'Compliant', 'Scored', 'Not compliant', 'N/A', 'Questions', 'Answered', 'Reviewer', 'Reviewed at',
];

const exportRow = (r: ChecklistSubmissionRow): CellValue[] => [
  shortSubmissionId(r.id), r.title, formatPeriod(r.periodStart, r.periodEnd), r.storeName, r.submittedByName ?? '',
  formatDateTime(r.startedAt), formatDateTime(r.completedAt), submissionStatusOf(r).label,
  r.compliancePct, r.compliant, r.scored, r.nonCompliant, r.notApplicable, r.totalQuestions, r.answered,
  r.verifiedByName ?? '', formatDateTime(r.verifiedAt),
];

export const ChecklistSubmissionsPage = () => {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [exporting, setExporting] = useState(false);

  const definitionId = params.get('checklist') ?? undefined;
  const storeIds = useMemo(() => params.get('stores')?.split(',').filter(Boolean) ?? [], [params]);
  const statusParam = params.get('status');
  const status: SubmissionStatusFilter = isStatusFilter(statusParam) ? statusParam : 'submitted';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const from = params.get('from') ?? undefined;
  const to = params.get('to') ?? undefined;

  const update = (patch: Record<string, string | undefined>, keepPage = false) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      if (!keepPage) next.delete('page');
      return next;
    }, { replace: true });
  };

  const filters: Omit<ChecklistSubmissionsParams, 'page' | 'limit'> = { definitionId, storeIds, from, to, status };
  const query = useQuery({
    queryKey: ['checklist-reports', 'submissions', definitionId ?? '', storeIds.join(','), from ?? '', to ?? '', status, page],
    queryFn: () => checklistReportApi.submissions({ ...filters, page, limit: PAGE_SIZE }),
    enabled: !!token,
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
  });
  const checklists = useQuery({
    queryKey: ['checklist-reports', 'submission-checklists'],
    queryFn: checklistReportApi.submissionChecklists,
    enabled: !!token,
    retry: handleQueryRetry,
    staleTime: 5 * 60_000,
  });
  const stores = useStoresQuery();

  const data = query.data;
  const shownRange = useMemo<DateRangeValue>(
    () => (data ? { from: keyToDate(data.from), to: keyToDate(data.to) } : { from: null, to: null }),
    [data],
  );
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const checklistOptions = useMemo(
    () => (checklists.data ?? []).map((c) => ({ value: c.id, label: c.title, hint: `${c.runs} ${c.runs === 1 ? 'run' : 'runs'}${c.isActive ? '' : ', paused'}` })),
    [checklists.data],
  );
  const storeOptions = useMemo(
    () => (stores.data ?? []).map((s) => ({ value: s.id, label: s.name, hint: s.code ?? undefined })),
    [stores.data],
  );

  const setStatus = (value: SubmissionStatusFilter) => update({ status: value === 'submitted' ? undefined : value });

  const onRange = (range: DateRangeValue) => {
    if (!range.from || !range.to) return;
    update({ from: dayKey(range.from), to: dayKey(range.to) });
  };

  const exportExcel = async () => {
    if (!data) return;
    setExporting(true);
    try {
      const rows: ChecklistSubmissionRow[] = [];
      for (let p = 1; ; p += 1) {
        const chunk = await checklistReportApi.submissions({ ...filters, from: data.from, to: data.to, page: p, limit: EXPORT_PAGE_SIZE });
        rows.push(...chunk.rows);
        if (rows.length >= chunk.total || chunk.rows.length === 0) break;
      }
      const checklistName = checklists.data?.find((c) => c.id === definitionId)?.title;
      const storeNames = storeOptions.filter((s) => storeIds.includes(s.value)).map((s) => s.label).join(', ');
      const title = exportTitle({
        what: 'Checklist submissions',
        from: data.from,
        to: data.to,
        filters: { Checklist: checklistName, Stores: storeNames, Status: STATUS_FILTER_OPTIONS.find((o) => o.value === status)?.label },
      });
      const sheet = [...title.map((line) => [line]), [], EXPORT_HEADER, ...rows.map(exportRow)];
      downloadBlob(xlsxBlob(sheet, 'Submissions', { titleRows: title.length }), stampedFilename('checklist-submissions', 'xlsx'));
      toast.success(`Downloaded ${rows.length} ${rows.length === 1 ? 'submission' : 'submissions'}`);
    } catch (err) {
      notifyError(err, "Couldn't download the file. Try again.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex w-full flex-col gap-4 pt-2.5">
      <PageHeader
        icon={ClipboardList}
        title="Checklist submissions"
        subtitle="Every run with its score and review. Open one for a report you can print or save as PDF."
      />

      <section aria-label="Filters" className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-surface p-3 sm:p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FilterPicker
            icon={ListChecks}
            title="Checklist"
            allLabel="All checklists"
            noun={{ one: 'checklist', many: 'checklists' }}
            options={checklistOptions}
            selected={definitionId ? [definitionId] : []}
            onChange={(ids) => update({ checklist: ids[0] })}
            isLoading={checklists.isPending}
            emptyText="No checklist yet."
          />
          <DateRangePicker value={shownRange} onChange={onRange} placeholder="Last 30 days" />
          <FilterPicker
            icon={StoreIcon}
            title="Stores"
            allLabel="All stores"
            noun={{ one: 'store', many: 'stores' }}
            options={storeOptions}
            selected={storeIds}
            onChange={(ids) => update({ stores: ids.join(',') || undefined })}
            multiple
            isLoading={stores.isPending}
            emptyText="No store yet."
          />
        </div>
        <div className="sm:hidden">
          <SelectDropdown aria-label="Status" value={status} onChange={setStatus} options={STATUS_FILTER_OPTIONS} />
        </div>
        <div role="group" aria-label="Status" className="hidden flex-wrap gap-1.5 sm:flex">
          {STATUS_FILTER_OPTIONS.map((o) => (
            <ToggleChip key={o.value} on={status === o.value} onClick={() => setStatus(o.value)}>{o.label}</ToggleChip>
          ))}
        </div>
      </section>

      <section aria-label="Submissions" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5" aria-live="polite">
            {data ? (
              <>
                <span className="t-card font-display font-bold text-text">
                  {data.total.toLocaleString('en-IN')} {data.total === 1 ? 'submission' : 'submissions'}
                </span>
                <ReportBadge tone="plain" icon={CalendarRange} label={formatPeriod(`${data.from}T00:00:00`, `${data.to}T00:00:00`)} />
              </>
            ) : (
              <Skeleton className="h-6 w-56 rounded-full" />
            )}
          </div>
          <Button variant="outline" onClick={exportExcel} disabled={!data || data.total === 0 || exporting} className="h-10 gap-1.5 font-display pointer-coarse:h-11">
            <FileSpreadsheet className="size-4" aria-hidden="true" />
            {exporting ? 'Preparing…' : 'Download Excel'}
          </Button>
        </div>
        {query.isPending ? (
          <TableSkeleton rows={10} label="Loading submissions" />
        ) : query.isError && !data ? (
          <InlineError message="Couldn't load the submissions." onRetry={() => query.refetch()} />
        ) : !data || data.rows.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No submissions here"
            description="Try a longer period, another status or All stores."
          />
        ) : (
          <>
            <SubmissionsTable rows={data.rows} onOpen={(row) => navigate(`/admin/reports/checklists/${row.id}`)} />
            <PageNav page={page} totalPages={totalPages} onPageChange={(p) => update({ page: p > 1 ? String(p) : undefined }, true)} />
          </>
        )}
      </section>
    </div>
  );
};

import { useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, FileDown, Filter, Hash, Store as StoreIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BrandLogo, Button, EmptyState, InlineError, Skeleton } from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { useGoBack } from '../../../lib/historyBack';
import { handleQueryRetry } from '../../../lib/queryHelpers';
import { useStoresQuery } from '../../tickets/hook';
import { checklistReportApi, type ChecklistSubmissionRow } from '../../../api/checklistReports';
import { complianceToneClass } from '../../checklist/checklistDisplay';
import { FrequencyBadge, PersonRoleBadge, ReportBadge } from './ReportBadge';
import { SubmissionStatusTag } from './SubmissionsTable';
import { fetchAllSubmissions, personSearch, readSubmissionFilters } from './submissionFilters';
import { STATUS_FILTER_OPTIONS, formatDateTime, formatPeriod, formatRunPeriod, shortSubmissionId } from './submissionFormat';
import { usePrintInLightTheme } from './usePrintInLightTheme';

/** A wide table reads better across the page; this only applies while this page is mounted. */
const LANDSCAPE = '@media print { @page { size: A4 landscape; margin: 10mm; } }';

const TH = 'border-b border-border px-2 py-1.5 text-left t-meta font-semibold text-text-secondary whitespace-nowrap';
const TD = 'border-b border-border/50 px-2 py-1.5 t-meta text-text-secondary align-top';

const Figure = ({ label, value, dot }: { label: string; value: string; dot: string }) => (
  <div className="flex flex-col gap-1 rounded-xl border border-border/60 bg-surface px-3 py-2">
    <span className="flex items-center gap-1.5 t-meta font-semibold text-text-muted">
      <span className={cn('size-2 shrink-0 rounded-full', dot)} aria-hidden="true" />
      {label}
    </span>
    <span className="t-stat font-figure font-extrabold tabular-nums leading-none text-text">{value}</span>
  </div>
);

const summarize = (rows: ChecklistSubmissionRow[]) => {
  const scored = rows.filter((r) => r.compliancePct !== null);
  const avg = scored.length ? Math.round((scored.reduce((sum, r) => sum + (r.compliancePct ?? 0), 0) / scored.length) * 10) / 10 : null;
  return {
    total: rows.length,
    approved: rows.filter((r) => r.verificationStatus === 'APPROVED').length,
    waiting: rows.filter((r) => r.verificationStatus === 'PENDING_APPROVAL').length,
    notCompliant: rows.reduce((sum, r) => sum + r.nonCompliant, 0),
    avg,
  };
};

export const SubmissionsPrintPage = () => {
  const { token } = useAuth();
  const [params] = useSearchParams();
  const { checklist, personName, ...filters } = readSubmissionFilters(params);
  const backSearch = filters.personId && personName
    ? personSearch({ id: filters.personId, name: personName }, filters.personRole, filters.recurrence).toString()
    : checklist ? `checklist=${checklist}` : '';
  const goBack = useGoBack(`/admin/reports/checklists${backSearch ? `?${backSearch}` : ''}`);
  usePrintInLightTheme();

  const query = useQuery({
    queryKey: ['checklist-reports', 'submissions-print', params.toString()],
    queryFn: () => fetchAllSubmissions(filters),
    enabled: !!token,
    retry: handleQueryRetry,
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
  const picked = filters.definitionId ? checklists.data?.find((c) => c.id === filters.definitionId) : undefined;
  const title = personName ?? picked?.title ?? (filters.definitionId ? 'Checklist' : 'All checklists');
  const storeNames = (stores.data ?? []).filter((s) => filters.storeIds?.includes(s.id)).map((s) => s.name);
  const statusLabel = STATUS_FILTER_OPTIONS.find((o) => o.value === filters.status)?.label ?? 'Submitted';
  const summary = useMemo(() => (data ? summarize(data.rows) : null), [data]);
  const manyChecklists = !filters.definitionId;
  const ready = !!data && (!filters.definitionId || !checklists.isPending);

  useEffect(() => {
    const previous = document.title;
    document.title = `${title} submissions`;
    return () => { document.title = previous; };
  }, [title]);

  // Opens the print dialog once, as soon as the rows are in, so "Download PDF" is one tap.
  const printed = useRef(false);
  useEffect(() => {
    if (!ready || printed.current || !data?.rows.length) return;
    printed.current = true;
    const id = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(id);
  }, [ready, data]);

  return (
    <div className="flex min-h-svh w-full flex-col items-center gap-4 bg-background px-4 py-4 text-text sm:py-6 print:min-h-0 print:bg-white print:p-0">
      <style>{LANDSCAPE}</style>
      <nav aria-label="Report actions" className="flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 print:hidden">
        <Button variant="outline" onClick={goBack} className="h-10 gap-1.5 font-display pointer-coarse:h-11">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Submissions
        </Button>
        <Button variant="primary" onClick={() => window.print()} disabled={!ready || !data?.rows.length} className="h-10 gap-1.5 font-display pointer-coarse:h-11">
          <FileDown className="size-4" aria-hidden="true" />
          Download PDF
        </Button>
      </nav>

      {query.isPending ? (
        <div role="status" aria-label="Loading the report" className="flex w-full max-w-7xl flex-col gap-3 rounded-2xl border border-border/60 bg-surface p-4 sm:p-6">
          <Skeleton className="h-7 w-2/3 rounded-md" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
          </div>
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-8 rounded-lg" />)}
        </div>
      ) : query.isError || !data ? (
        <div className="w-full max-w-7xl"><InlineError message="Couldn't load the submissions." onRetry={() => query.refetch()} /></div>
      ) : data.rows.length === 0 ? (
        <EmptyState icon={FileDown} title="Nothing to print" description="No submissions match these filters. Go back and widen the period." />
      ) : (
        <article className="flex w-full max-w-7xl flex-col gap-4 overflow-hidden rounded-2xl border border-border/60 bg-surface print:max-w-none print:overflow-visible print:rounded-none print:border-0">
          <header className="flex flex-col gap-3 border-b border-border/60 bg-primary-500/5 px-4 py-4 sm:px-6 dark:bg-primary-500/10 print:bg-transparent print:px-0 print:pt-0">
            <div className="flex items-center justify-between gap-3">
              <BrandLogo className="size-5" textClassName="t-meta" />
              <span className="t-meta font-semibold uppercase tracking-wide text-text-muted">Checklist submissions report</span>
            </div>
            <h1 className="t-title font-display font-bold tracking-tight text-text">{title}</h1>
            <div className="flex flex-wrap items-center gap-1.5">
              {picked && <ReportBadge tone="plain" icon={Hash} label={shortSubmissionId(picked.id)} className="font-mono" />}
              {picked && <FrequencyBadge recurrence={picked.recurrence} />}
              {personName && <PersonRoleBadge role={filters.personRole} />}
              {personName && filters.recurrence && <FrequencyBadge recurrence={filters.recurrence} />}
              <ReportBadge tone="plain" icon={CalendarDays} label={formatPeriod(`${data.from}T00:00:00`, `${data.to}T00:00:00`)} />
              <ReportBadge tone="plain" icon={StoreIcon} label={storeNames.length ? storeNames.join(', ') : 'All stores'} />
              <ReportBadge tone="plain" icon={Filter} label={statusLabel} />
            </div>
          </header>

          <div className="flex flex-col gap-4 px-4 pb-5 sm:px-6 sm:pb-6 print:px-0">
            {summary && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 print:grid-cols-5 max-sm:[&>*:last-child]:col-span-2">
                <Figure dot="bg-primary-500" label="Submissions" value={summary.total.toLocaleString('en-IN')} />
                <Figure dot="bg-success" label="Approved" value={summary.approved.toLocaleString('en-IN')} />
                <Figure dot="bg-vivid-blue" label="Waiting approval" value={summary.waiting.toLocaleString('en-IN')} />
                <Figure dot="bg-danger" label="Not compliant answers" value={summary.notCompliant.toLocaleString('en-IN')} />
                <Figure dot="bg-warning" label="Average compliance" value={summary.avg === null ? '-' : `${summary.avg}%`} />
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-border/60 print:overflow-visible">
              <table className="w-full min-w-[60rem] border-collapse print:min-w-0">
                <thead className="bg-surface-hover/60 print:table-header-group">
                  <tr>
                    <th scope="col" className={cn(TH, 'text-right')}>#</th>
                    <th scope="col" className={TH}>ID</th>
                    {manyChecklists && <th scope="col" className={TH}>Checklist</th>}
                    <th scope="col" className={TH}>Store</th>
                    <th scope="col" className={TH}>Submitted for</th>
                    <th scope="col" className={TH}>Submitted by</th>
                    <th scope="col" className={TH}>Completed</th>
                    <th scope="col" className={TH}>Status</th>
                    <th scope="col" className={cn(TH, 'text-right')}>Compliance</th>
                    <th scope="col" className={cn(TH, 'text-right')}>Score</th>
                    <th scope="col" className={cn(TH, 'text-right')}>Not compliant</th>
                    <th scope="col" className={cn(TH, 'text-right')}>N/A</th>
                    <th scope="col" className={TH}>Reviewed by</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r, i) => (
                    <tr key={r.id} className="break-inside-avoid last:[&>*]:border-b-0">
                      <td className={cn(TD, 'text-right tabular-nums text-text-muted')}>{i + 1}</td>
                      <td className={cn(TD, 'whitespace-nowrap font-mono font-semibold text-text')}>{shortSubmissionId(r.id)}</td>
                      {manyChecklists && <td className={cn(TD, 'min-w-40 text-text')}>{r.title}</td>}
                      <td className={cn(TD, 'whitespace-nowrap text-text')}>{r.storeName}</td>
                      <td className={cn(TD, 'whitespace-nowrap')}>{formatRunPeriod(r.periodStart, r.periodEnd)}</td>
                      <td className={cn(TD, 'whitespace-nowrap')}>{r.submittedByName ?? '-'}</td>
                      <td className={cn(TD, 'whitespace-nowrap')}>{formatDateTime(r.completedAt)}</td>
                      <td className={TD}><SubmissionStatusTag row={r} /></td>
                      <td className={cn(TD, 'text-right font-display font-bold tabular-nums', r.compliancePct === null ? 'text-text-muted' : complianceToneClass(r.compliancePct))}>
                        {r.compliancePct === null ? '-' : `${r.compliancePct}%`}
                      </td>
                      <td className={cn(TD, 'whitespace-nowrap text-right tabular-nums text-text')}>{r.scored ? `${r.compliant} / ${r.scored}` : '-'}</td>
                      <td className={cn(TD, 'text-right tabular-nums', r.nonCompliant > 0 ? 'font-bold text-danger' : 'text-text-muted')}>{r.nonCompliant}</td>
                      <td className={cn(TD, 'text-right tabular-nums text-text-muted')}>{r.notApplicable}</td>
                      <td className={TD}>{r.verifiedByName ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <footer className="flex flex-wrap justify-between gap-2 border-t border-border/60 pt-3 t-meta text-text-muted">
              <span>Printed {formatDateTime(new Date().toISOString())}</span>
              <span>{data.rows.length.toLocaleString('en-IN')} {data.rows.length === 1 ? 'submission' : 'submissions'}</span>
            </footer>
          </div>
        </article>
      )}
    </div>
  );
};

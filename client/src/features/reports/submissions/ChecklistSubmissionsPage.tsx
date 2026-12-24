import { useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ArrowLeft, CalendarRange, ClipboardList, Hash, Store as StoreIcon, UsersRound } from 'lucide-react';
import { Button, DateRangePicker, EmptyState, ExportMenu, InlineError, PageHeader, PageNav, SelectDropdown, Skeleton, StatePill, ToggleChip, type DateRangeValue } from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { handleQueryRetry } from '../../../lib/queryHelpers';
import { exportTitle, type CellValue } from '../../../lib/exportTable';
import { useStoresQuery } from '../../tickets/hook';
import { checklistReportApi, type ChecklistSubmissionRow, type SubmissionStatusFilter } from '../../../api/checklistReports';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { RECURRENCE_LABEL, RECURRENCE_ORDER } from '../../checklist/recurrenceRegistry';
import { ChecklistFinder, type FinderRole, type FinderState } from './ChecklistFinder';
import { FilterPicker } from './FilterPicker';
import { FrequencyBadge, PersonRoleBadge, ReportBadge } from './ReportBadge';
import { SubmissionsSkeleton, SubmissionsTable } from './SubmissionsTable';
import { ALL_CHECKLISTS, PERSON_PARAMS, fetchAllSubmissions, personSearch, readSubmissionFilters } from './submissionFilters';
import type { PersonSummary } from './checklistSearch';
import { STATUS_FILTER_OPTIONS, dayKey, formatDateTime, formatPeriod, formatRunPeriod, keyToDate, shortSubmissionId, submissionStatusOf } from './submissionFormat';

const PAGE_SIZE = 50;

const EXPORT_HEADER = [
  'Submission ID', 'Checklist', 'Frequency', 'Submitted for', 'Store', 'Submitted by', 'Started', 'Completed', 'Status',
  'Compliance %', 'Compliant', 'Scored', 'Not compliant', 'N/A', 'Questions', 'Answered',
  'Audit score %', 'Audit points', 'Audit points possible', 'Reviewer', 'Reviewed at',
];

const exportRow = (r: ChecklistSubmissionRow): CellValue[] => [
  shortSubmissionId(r.id), r.title, RECURRENCE_LABEL[r.recurrence as ChecklistRecurrence] ?? r.recurrence,
  formatRunPeriod(r.periodStart, r.periodEnd), r.storeName, r.submittedByName ?? '',
  formatDateTime(r.startedAt), formatDateTime(r.completedAt), submissionStatusOf(r).label,
  r.compliancePct, r.compliant, r.scored, r.nonCompliant, r.notApplicable, r.totalQuestions, r.answered,
  ...(r.scoringMode === 'POINTS' ? [r.pointsPct ?? null, r.pointsEarned ?? 0, r.pointsMax ?? 0] : ['', '', '']),
  r.verifiedByName ?? '', formatDateTime(r.verifiedAt),
];

const peopleLabel = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

const isRecurrence = (value: string | null): value is ChecklistRecurrence => RECURRENCE_ORDER.includes(value as ChecklistRecurrence);

export const ChecklistSubmissionsPage = () => {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const { checklist, personName, ...filters } = readSubmissionFilters(params);
  const { definitionId, storeIds, status, personRole, recurrence } = filters;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const search = params.get('q') ?? '';
  const freqParam = params.get('freq');
  const frequency = isRecurrence(freqParam) ? freqParam : null;
  const stateParam = params.get('state');
  const finderState: FinderState = stateParam === 'paused' || stateParam === 'live' ? stateParam : 'all';
  const roleParam = params.get('role');
  const finderRole: FinderRole = roleParam === 'fills' || roleParam === 'reviews' ? roleParam : 'any';
  const showFinder = !checklist;

  const update = (patch: Record<string, string | undefined>, keepPage = false, push = false) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      if (!keepPage) next.delete('page');
      return next;
    }, { replace: !push });
  };

  const query = useQuery({
    queryKey: ['checklist-reports', 'submissions', JSON.stringify(filters), page],
    queryFn: () => checklistReportApi.submissions({ ...filters, page, limit: PAGE_SIZE }),
    enabled: !!token && !showFinder,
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
  const picked = definitionId ? checklists.data?.find((c) => c.id === definitionId) : undefined;
  const shownRange = useMemo<DateRangeValue>(
    () => (data ? { from: keyToDate(data.from), to: keyToDate(data.to) } : { from: null, to: null }),
    [data],
  );
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  // A page past the end (runs approved or deleted since) has no rows: go back to the first page.
  const pastEnd = !!data && data.rows.length === 0 && data.total > 0 && page > 1;
  useEffect(() => {
    if (pastEnd) update({});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- update only rewrites the URL
  }, [pastEnd]);
  const storeOptions = useMemo(
    () => (stores.data ?? []).map((s) => ({ value: s.id, label: s.name, hint: s.code ?? undefined })),
    [stores.data],
  );

  const setStatus = (value: SubmissionStatusFilter) => update({ status: value === 'submitted' ? undefined : value });

  const onRange = (range: DateRangeValue) => {
    if (!range.from || !range.to) return;
    update({ from: dayKey(range.from), to: dayKey(range.to) });
  };

  const checklistName = personName ?? picked?.title ?? (definitionId ? 'Checklist' : 'All checklists');

  const storeNames = storeOptions.filter((s) => storeIds?.includes(s.value)).map((s) => s.label).join(', ');
  const statusLabel = STATUS_FILTER_OPTIONS.find((o) => o.value === status)?.label;

  const getExportRows = async () => {
    const all = await fetchAllSubmissions({ ...filters, from: data?.from, to: data?.to });
    return { rows: [EXPORT_HEADER, ...all.rows.map(exportRow)], count: all.rows.length };
  };

  /** The person card's buttons: their runs here (search kept for the way back), or straight to the PDF. */
  const openPerson = (person: PersonSummary, target: 'runs' | 'pdf') => {
    const own = personSearch(person, finderRole === 'any' ? undefined : finderRole, frequency);
    if (target === 'pdf') {
      navigate(`/admin/reports/checklists/print?${own.toString()}`);
      return;
    }
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const key of [...PERSON_PARAMS, 'page']) next.delete(key);
      own.forEach((value, key) => next.set(key, value));
      return next;
    });
  };

  const openPdf = () => {
    const next = new URLSearchParams(params);
    for (const key of ['q', 'freq', 'state', 'role', 'page']) next.delete(key);
    if (data) {
      next.set('from', data.from);
      next.set('to', data.to);
    }
    navigate(`/admin/reports/checklists/print?${next.toString()}`);
  };

  if (showFinder) {
    return (
      <div className="flex w-full flex-col gap-4 pt-2.5">
        <PageHeader
          icon={ClipboardList}
          title="Checklist submissions"
          subtitle="Search a person or a checklist to see everything they fill or review, then open one to download its submissions."
        />
        <ChecklistFinder
          checklists={checklists.data}
          isPending={checklists.isPending}
          isError={checklists.isError}
          onRetry={() => checklists.refetch()}
          search={search}
          onSearch={(value) => update({ q: value || undefined, freq: undefined })}
          frequency={frequency}
          onFrequency={(value) => update({ freq: value ?? undefined })}
          state={finderState}
          onState={(value) => update({ state: value === 'all' ? undefined : value })}
          role={finderRole}
          onRole={(value) => update({ role: value === 'any' ? undefined : value, freq: undefined })}
          onOpen={(id) => update({ checklist: id ?? ALL_CHECKLISTS }, false, true)}
          onPerson={openPerson}
        />
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-4 pt-2.5">
      <PageHeader icon={ClipboardList} title="Checklist submissions" />

      <section aria-label="Checklist" className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-surface p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h2 className="t-section font-display font-bold leading-snug text-text">{checklistName}</h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {personName ? (
                <>
                  <PersonRoleBadge role={personRole} />
                  {recurrence ? <FrequencyBadge recurrence={recurrence} /> : <ReportBadge tone="plain" label="Every frequency" />}
                  <ReportBadge tone="plain" label="Every checklist" />
                </>
              ) : picked ? (
                <>
                  <ReportBadge tone="plain" icon={Hash} label={shortSubmissionId(picked.id)} className="font-mono" />
                  <FrequencyBadge recurrence={picked.recurrence} />
                  <ReportBadge tone="plain" icon={StoreIcon} label={`${picked.storeCount} ${picked.storeCount === 1 ? 'store' : 'stores'}`} />
                  <ReportBadge tone="plain" icon={UsersRound} label={peopleLabel(picked.people.filter((p) => p.role === 'assignee').length)} />
                  <StatePill tone={picked.isActive ? 'live' : 'paused'} label={picked.isActive ? 'Active' : 'Paused'} />
                </>
              ) : definitionId && checklists.isPending ? (
                <Skeleton className="h-6 w-48 rounded-full" />
              ) : definitionId ? (
                <ReportBadge tone="muted" label="Checklist not found" />
              ) : (
                <ReportBadge tone="plain" label="Every checklist" />
              )}
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => update({ checklist: undefined, stores: undefined, status: undefined, from: undefined, to: undefined, ...Object.fromEntries(PERSON_PARAMS.map((k) => [k, undefined])) }, false, true)}
            className="h-10 gap-1.5 font-display pointer-coarse:h-11"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {personName ? 'Back to search' : 'Change checklist'}
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-border/50 pt-3 sm:grid-cols-2">
          <DateRangePicker value={shownRange} onChange={onRange} placeholder="Last 30 days" />
          <FilterPicker
            icon={StoreIcon}
            title="Stores"
            allLabel="All stores"
            noun={{ one: 'store', many: 'stores' }}
            options={storeOptions}
            selected={storeIds ?? []}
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
          <ExportMenu
            aria-label="Download submissions"
            filename="checklist-submissions"
            sheetName="Submissions"
            title={data ? exportTitle({ what: 'Checklist submissions', from: data.from, to: data.to, filters: { Checklist: checklistName, Stores: storeNames, Status: statusLabel } }) : undefined}
            getRows={getExportRows}
            disabled={!data || data.total === 0}
            pdf={{ onSelect: openPdf, hint: 'A4 report to print or save' }}
            className="h-10 px-3 font-display pointer-coarse:h-11"
          />
        </div>
        {query.isPending ? (
          <SubmissionsSkeleton />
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

import { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, BarChart3, Building2, CalendarRange, Grid3x3, ListChecks, Maximize2, MoreHorizontal, Search, SearchX, Store, X, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppliedFilters, Button, Combobox, Dropdown, EmptyState, ExportMenu, InlineError, Input, PANEL_CLASS, PeriodStepper, SelectDropdown, Skeleton, SlidingTabs, type AppliedFilter, type SelectDropdownOption, type SlidingTabOption } from '../../../components';
import { exportWholePct, exportTitle, type TableRows } from '../../../lib/exportTable';
import { useStoresQuery, usePeriodReportQuery, useDepartmentScoresQuery } from '../hook';
import { useDepartmentsQuery } from '../../tickets/hook';
import { useAuth } from '../../../context/AuthContext';
import { WeeklyExportMenu } from './WeeklyExportMenu';
import { FillMatrix } from './FillMatrix';
import { groupByDepartment } from './fillMatrixState';
import { PeriodTabControl } from '../../dashboard/PeriodTabControl';
import { FilterPanel, FilterSection } from '../../attention/FilterPanel';
import { FILL_SORTS, FILL_SORT_OPTIONS, sortByScore } from './fillView';
import { FILL_SHOWS, matchesShow, summarizeRows, type FillShow, type FillSummary } from './fillSummary';
import { useUrlFilters } from '../../../lib/useUrlFilters';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';
import { ChecklistPeriodReport } from './ChecklistPeriodReport';
import { ReportScoreboard, type ScoreboardItem } from './ReportScoreboard';
import { rankScoreboard } from './reportScoreboardRank';
import { useOrgToday } from '../useOrgToday';
import { ReportSummary } from './ReportSummary';
import { PERIOD_LABEL, PERIODS, windowFor, type ScorePeriod } from '../../dashboard/scorePeriods';
import { RECURRENCE_LABEL, RECURRENCE_ORDER } from '../recurrenceRegistry';
import { useCloseOnBack } from '../../../lib/useCloseOnBack';

type ReportView = 'checklists' | 'departments' | 'stores' | 'periods';
const VIEW_OPTIONS: SelectDropdownOption<ReportView>[] = [
  { value: 'checklists', label: 'Checklists', lead: <ListChecks className="size-4 shrink-0 text-text-muted" aria-hidden="true" /> },
  { value: 'departments', label: 'Departments', lead: <Building2 className="size-4 shrink-0 text-text-muted" aria-hidden="true" /> },
  { value: 'stores', label: 'Stores', lead: <Store className="size-4 shrink-0 text-text-muted" aria-hidden="true" /> },
  { value: 'periods', label: 'Week to year', lead: <CalendarRange className="size-4 shrink-0 text-text-muted" aria-hidden="true" /> },
];

const PERIOD_OPTIONS = PERIODS.map((value) => ({ value, label: PERIOD_LABEL[value] }));


const URL_DEFAULTS = { period: 'week', offset: '0', storeId: '', departmentId: '', report: 'checklists', rshow: 'all', rsort: 'name', repeat: 'all', q: '' };

const parseOffset = (v: string): number => {
  const n = Number(v);
  return Number.isInteger(n) && n <= 0 && n > -1000 ? n : 0;
};

const ListSkeleton = () => (
  <>
    <div className={cn(PANEL_CLASS, 'flex flex-col min-h-64 overflow-hidden')}>
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
        <Skeleton className="h-3 w-24 flex-1 max-w-48" />
        <Skeleton className="h-8 w-52 hidden sm:block" />
      </div>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-2 min-h-14 border-b border-border/60 last:border-0">
          <div className="flex flex-col gap-1.5 flex-1 max-w-48">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <div className="hidden sm:flex items-center gap-1.5">
            {Array.from({ length: 7 }).map((_, d) => <Skeleton key={d} className="size-7 rounded-full" />)}
          </div>
        </div>
      ))}
    </div>
  </>
);

export const ChecklistWeeklyReport = () => {
  const today = useOrgToday();
  const [f, patch] = useUrlFilters(URL_DEFAULTS);
  const period = PERIODS.find((x) => x === f.period) ?? 'week';
  const offset = parseOffset(f.offset);
  const storeId = f.storeId;
  const departmentId = f.departmentId;
  const view = VIEW_OPTIONS.find((o) => o.value === f.report)?.value ?? 'checklists';
  const show = FILL_SHOWS.find((x) => x === f.rshow) ?? 'all';
  const sort = FILL_SORTS.find((x) => x === f.rsort) ?? 'name';
  const repeat = RECURRENCE_ORDER.find((x) => x === f.repeat);
  const setPeriod = (next: ScorePeriod) => patch({ period: next, offset: '0' });
  const setOffset = (next: number | ((o: number) => number)) => patch({ offset: String(typeof next === 'function' ? next(offset) : next) });
  const setStoreId = (id: string) => patch({ storeId: id });
  const setDepartmentId = (id: string) => patch({ departmentId: id });
  const setView = (next: ReportView) => patch({ report: next });
  const [query, setQuery] = useState(f.q);
  useEffect(() => {
    const next = query.trim();
    if (next === f.q) return;
    const timer = setTimeout(() => patch({ q: next }), 250);
    return () => clearTimeout(timer);
  }, [query, f.q, patch]);
  const { user } = useAuth();
  const canPickDepartment = user?.role === 'ADMIN' || user?.role === 'PC';
  const { data: stores = [], isPending: storesPending } = useStoresQuery();
  const { data: departments = [], isPending: departmentsPending } = useDepartmentsQuery(canPickDepartment);
  const range = windowFor(period, offset, today);
  const appliedStoreId = view === 'stores' ? undefined : storeId || undefined;
  const appliedDepartmentId = canPickDepartment ? departmentId || undefined : undefined;
  const { data, isPending, isError, isPlaceholderData, refetch } = usePeriodReportQuery(range.from, range.to, appliedStoreId, appliedDepartmentId, view !== 'periods', 'department');
  const peopleReport = usePeriodReportQuery(range.from, range.to, appliedStoreId, appliedDepartmentId, view === 'checklists', 'departmentPeople');
  const people = peopleReport.isPlaceholderData ? undefined : peopleReport.data?.rows;

  const departmentScores = useDepartmentScoresQuery(range.from, range.to, storeId || undefined, view === 'departments');
  const departmentItems = useMemo<ScoreboardItem[] | undefined>(
    () => departmentScores.data?.map(d => ({ id: d.departmentId, name: d.departmentName, due: d.due, completed: d.completed, missed: d.missed, open: d.open ?? 0, completion: d.completion, compliance: d.compliance, rankable: d.rankable })),
    [departmentScores.data],
  );
  const storeItems = useMemo<ScoreboardItem[] | undefined>(
    () => data?.byStore.map(s => ({ id: s.storeId, name: s.storeName, due: s.due, completed: s.completed, missed: s.missed, open: s.open ?? 0, completion: s.completion, compliance: s.compliance, rankable: s.rankable })),
    [data],
  );
  const openStore = (id: string) => patch({ storeId: id, report: 'checklists' });
  const openDepartment = (id: string) => patch({ ...(canPickDepartment ? { departmentId: id } : {}), report: 'checklists' });

  const storeOptions = useMemo(() => stores.map(s => ({ value: s.id, label: s.name })), [stores]);
  const departmentOptions = useMemo(() => departments.map(d => ({ value: d.id, label: d.name })), [departments]);

  const rows = data?.rows;
  const needle = query.trim().toLowerCase();
  const matchedRows = useMemo(
    () => (rows ?? []).filter((r) => !repeat || r.recurrence === repeat).filter((r) => !needle || r.name.toLowerCase().includes(needle) || r.storeName.toLowerCase().includes(needle)),
    [rows, needle, repeat],
  );
  const repeatOptions = useMemo(() => {
    const present = new Set((rows ?? []).map((r) => r.recurrence));
    return [{ value: 'all', label: 'Any' }, ...RECURRENCE_ORDER.filter((x) => present.has(x) || x === repeat).map((value) => ({ value: value as string, label: RECURRENCE_LABEL[value] }))];
  }, [rows, repeat]);
  // A checklist that several departments fill has a row in each, and counts once here.
  const showCounts = useMemo(() => {
    const count = (which: FillShow) => new Set(matchedRows.filter((r) => matchesShow(r, which)).map((r) => r.definitionId)).size;
    return { all: count('all'), behind: count('behind'), missed: count('missed') };
  }, [matchedRows]);
  const visibleRows = useMemo(() => matchedRows.filter((r) => matchesShow(r, show)), [matchedRows, show]);
  const shownData = useMemo(
    () => (data ? { ...data, rows: sortByScore(visibleRows, (r) => r.completion, (r) => `${r.name} ${r.storeName}`, sort) } : undefined),
    [data, visibleRows, sort],
  );
  const departmentGroups = useMemo(() => groupByDepartment(shownData?.rows ?? [], sort), [shownData, sort]);
  const summary = useMemo<FillSummary | undefined>(
    () => (!data ? undefined : visibleRows.length === data.rows.length ? data.summary : summarizeRows(visibleRows)),
    [data, visibleRows],
  );
  const showOptions: SlidingTabOption<FillShow>[] = [
    { value: 'all', label: 'All checklists', shortLabel: 'All', badge: showCounts.all },
    { value: 'behind', label: 'Behind', icon: AlertTriangle, badge: showCounts.behind, badgeTone: 'danger' },
    { value: 'missed', label: 'Has misses', shortLabel: 'Misses', icon: XCircle, badge: showCounts.missed },
  ];

  const periodWord = PERIOD_LABEL[period].toLowerCase();
  const emptyAction = storeId || departmentId
    ? { label: 'Clear filters', onClick: () => patch({ storeId: '', departmentId: '' }) }
    : offset !== 0
      ? { label: `Go to this ${periodWord}`, onClick: () => setOffset(0) }
      : undefined;

  const boardItems = view === 'departments' ? departmentItems : storeItems;
  const exportBoard = (): TableRows => {
    const { ranked, winner, rankOf } = rankScoreboard(boardItems);
    const winners = new Set(winner.map((w) => w.id));
    return [
      ['Rank', view === 'departments' ? 'Department' : 'Store', 'Checklist score %', 'Completion %', 'Compliance %', 'Due', 'Filled', 'Not filled', 'Still open', 'Too few runs to rank', 'Winner'],
      ...ranked.map((i, idx) => [rankOf(i, idx), i.name, exportWholePct(i.score), exportWholePct(i.completion), exportWholePct(i.compliance), i.due, i.completed, i.missed, i.open, i.rankable ? '' : 'Yes', winners.has(i.id) ? 'Yes' : '']),
    ];
  };
  const scoresMatrixHref = `/admin/scores?${new URLSearchParams({ view: 'checklist', matrix: '1', from: range.from, to: range.to, ...(appliedStoreId ? { store: appliedStoreId } : {}), ...(appliedDepartmentId ? { dept: appliedDepartmentId } : {}) }).toString()}`;
  const storeName = stores.find((s) => s.id === storeId)?.name;
  const showStoreFilter = view !== 'stores';
  const showDepartmentFilter = canPickDepartment && view !== 'departments';
  const departmentName = canPickDepartment ? departments.find((d) => d.id === departmentId)?.name : undefined;
  const clearWhere = () => patch({ storeId: '', departmentId: '', repeat: 'all' });
  const applied: AppliedFilter[] = [];
  if (storeId && showStoreFilter) applied.push({ key: 'store', label: storeName ?? 'One store', onRemove: () => setStoreId('') });
  if (departmentId && showDepartmentFilter) applied.push({ key: 'dept', label: departmentName ?? 'One department', onRemove: () => setDepartmentId('') });

  if (repeat && view === 'checklists') applied.push({ key: 'repeat', label: `${RECURRENCE_LABEL[repeat]} only`, onRemove: () => patch({ repeat: 'all' }) });

  const clearNarrowing = () => { setQuery(''); patch({ rshow: 'all', repeat: 'all', q: '' }); };
  const [full, setFull] = useKeptOnBack('report-full', false);
  useCloseOnBack(full, () => setFull(false), { enabled: true, staysOpen: true });
  const fullButtonId = useId();

  useEffect(() => {
    if (!full) return undefined;
    const onKey = (e: KeyboardEvent) => {
      // An open popup takes Escape first and marks it handled.
      if (e.key === 'Escape' && !e.defaultPrevented) setFull(false);
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.getElementById(fullButtonId)?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [full, setFull, fullButtonId]);

  const node = (
    <div
      role={full ? 'dialog' : undefined}
      aria-modal={full ? true : undefined}
      aria-label={full ? 'Checklist report, full view' : undefined}
      className={cn(
        'flex w-full flex-col gap-4',
        full && 'fixed inset-0 z-50 overflow-y-auto bg-background p-4 sm:p-5',
      )}
    >
      <section aria-label="Report controls" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 max-sm:order-2 sm:w-44 sm:flex-none">
            <SelectDropdown aria-label="Show results by" value={view} options={VIEW_OPTIONS} onChange={setView} triggerClassName="h-11 max-[360px]:[&>span>svg]:hidden" />
          </div>
          {view !== 'periods' && (
            <div className="order-1 flex w-full items-center gap-2 sm:order-none sm:contents">
              <PeriodTabControl value={period} options={PERIODS} labels={PERIOD_LABEL} onChange={setPeriod} className="hidden sm:flex" />
              <div className="w-28 shrink-0 sm:hidden">
                <SelectDropdown aria-label="Period" value={period} options={PERIOD_OPTIONS} onChange={setPeriod} triggerClassName="h-11" />
              </div>
              <PeriodStepper
                compact
                className="min-w-0 max-sm:flex-1"
                label={range.label}
                onPrev={() => setOffset((o) => o - 1)}
                onNext={() => setOffset((o) => Math.min(0, o + 1))}
                nextDisabled={offset >= 0}
                prevLabel={`Previous ${periodWord}`}
                nextLabel={`Next ${periodWord}`}
                todayLabel={offset !== 0 ? `This ${periodWord}` : undefined}
                onToday={offset !== 0 ? () => setOffset(0) : undefined}
              />
            </div>
          )}
          <div className="flex items-center gap-2 max-sm:contents sm:min-w-fit sm:flex-1 sm:justify-end">
            {view === 'checklists' && (
              <div className="w-full max-sm:order-3 sm:min-w-44 sm:flex-1 2xl:w-52 2xl:flex-none">
                <Input id="report-search" icon={Search} placeholder="Search a checklist" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" aria-label="Search checklists" className="h-11" />
              </div>
            )}
            <div className="flex shrink-0 items-center gap-2 max-sm:order-2">
              {(showStoreFilter || showDepartmentFilter) && (
                <FilterPanel label="Filters" count={applied.length} onReset={clearWhere}>
                  {showStoreFilter && (
                    <FilterSection title="Store">
                      <Combobox id="weekly-store" label="Store" value={storeId} onChange={setStoreId} options={storeOptions} emptyOptionLabel="All stores" placeholder="All stores" isLoading={storesPending} />
                    </FilterSection>
                  )}
                  {showDepartmentFilter && (
                    <FilterSection title="Department">
                      <Combobox id="weekly-department" label="Department" value={departmentId} onChange={setDepartmentId} options={departmentOptions} emptyOptionLabel="All departments" placeholder="All departments" isLoading={departmentsPending} />
                    </FilterSection>
                  )}
                  {view === 'checklists' && (
                    <FilterSection title="How often">
                      <SelectDropdown aria-label="How often" value={repeat ?? 'all'} options={repeatOptions} onChange={(next) => patch({ repeat: next })} />
                    </FilterSection>
                  )}
                  {view === 'checklists' && (
                    <FilterSection title="Sort by completion">
                      <SelectDropdown aria-label="Sort" value={sort} options={FILL_SORT_OPTIONS} onChange={(next) => patch({ rsort: next })} />
                    </FilterSection>
                  )}
                </FilterPanel>
              )}
              {view === 'checklists' && (
                <WeeklyExportMenu
                  period={period}
                  offset={offset}
                  storeId={storeId || undefined}
                  departmentId={appliedDepartmentId}
                  storeName={storeName}
                  departmentName={canPickDepartment ? departmentName : user?.role ? 'your department' : undefined}
                />
              )}
              {(view === 'departments' || view === 'stores') && (
                <ExportMenu
                  disabled={!boardItems?.length}
                  aria-label={`Export the ${view} scoreboard`}
                  filename={`report-${view}`}
                  sheetName="Report"
                  title={exportTitle({
                    what: `Report, ${view === 'departments' ? 'Departments' : 'Stores'}`,
                    from: range.from,
                    to: range.to,
                    period: range.label,
                    filters: view === 'departments' ? { Store: storeName } : { Department: departmentName },
                  })}
                  getRows={exportBoard}
                  className="h-11 rounded-xl"
                />
              )}
              {!full && (
                <Dropdown
                  title="More"
                  items={[
                    { label: 'Full view', icon: Maximize2, onClick: () => setFull(true) },
                    { label: 'Compare in Scores', icon: BarChart3, to: '/admin/scores?view=checklist' },
                    { label: 'Fill matrix in Scores', icon: Grid3x3, to: scoresMatrixHref },
                  ]}
                  trigger={
                    <button type="button" aria-label="More options" className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border/60 bg-surface text-text-secondary outline-none transition-colors duration-150 hover:border-border-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40">
                      <MoreHorizontal className="size-5" aria-hidden="true" />
                    </button>
                  }
                />
              )}
              {full && (
                <Button id={fullButtonId} type="button" variant="outline" onClick={() => setFull(false)} aria-label="Close full view" className="h-11 rounded-xl">
                  <X size={16} aria-hidden="true" />
                  <span className="max-sm:sr-only">Close</span>
                </Button>
              )}
            </div>
          </div>
        </div>
        <AppliedFilters items={applied} onClearAll={clearWhere} />
      </section>

      {view === 'checklists' && isPending && <ReportSummary isLoading />}
      {view === 'checklists' && data && !!rows?.length && summary && (
        <div aria-busy={isPlaceholderData}>
          {summary.due + summary.open > 0 ? <ReportSummary summary={summary} /> : <p className="t-meta text-text-muted">Nothing was due in this {periodWord} yet.</p>}
        </div>
      )}
      {view === 'checklists' && (
        <SlidingTabs label="Show" value={show} options={showOptions} onChange={(next) => patch({ rshow: next })} size="sm" fill="phone" className="shrink-0 sm:w-fit max-sm:[&_button]:px-1.5 max-sm:[&_button>span]:gap-1 max-sm:[&_svg]:hidden" />
      )}

      {view === 'periods' && (
        <ChecklistPeriodReport
          storeId={storeId || undefined}
          departmentId={appliedDepartmentId}
          storeName={storeName}
          departmentName={departmentName}
        />
      )}

      {(view === 'departments' || view === 'stores') && (
        <p className="hidden t-meta font-display text-text-muted sm:block">
          {range.label}: {view === 'stores' ? 'every store' : storeName ?? 'all stores'}, {view === 'departments' ? (canPickDepartment ? 'every department' : 'your department') : canPickDepartment ? departmentName ?? 'all departments' : 'your department'}.
        </p>
      )}

      {view === 'departments' && (
        <ReportScoreboard noun="department" items={departmentItems} loading={departmentScores.isPending} error={departmentScores.isError} onRetry={() => void departmentScores.refetch()} updating={departmentScores.isPlaceholderData} windowLabel={range.label} onOpen={openDepartment} />
      )}

      {view === 'stores' && (
        <ReportScoreboard noun="store" items={storeItems} loading={isPending} error={isError} onRetry={() => void refetch()} updating={isPlaceholderData} windowLabel={range.label} onOpen={openStore} />
      )}

      {view === 'checklists' && isPending && <ListSkeleton />}

      {view === 'checklists' && isError && <InlineError message="We couldn't load the report. Check your connection and try again." onRetry={() => refetch()} />}

      {view === 'checklists' && !isPending && !isError && rows?.length === 0 && (
        <EmptyState icon={SearchX} title={`No checklists were due in this ${periodWord}`} description="Try another period, store or department." action={emptyAction} />
      )}

      {view === 'checklists' && shownData && !!rows?.length && (
        <div className="flex flex-col gap-3" aria-busy={isPlaceholderData}>
          {visibleRows.length === 0 ? (
            <EmptyState icon={SearchX} title="No checklists match" description="Try another search or filter." action={{ label: 'Clear search and filters', onClick: clearNarrowing }} />
          ) : (
            <FillMatrix data={shownData} today={today} label={range.label} people={people} groups={departmentGroups} unfold={!!needle || show !== 'all'} />
          )}

          {isPlaceholderData && (
            <p role="status" className="t-meta font-display font-semibold text-text-secondary">Updating. These figures are for the previous period until {range.label} loads.</p>
          )}
        </div>
      )}
    </div>
  );

  return full ? createPortal(node, document.body) : node;
};

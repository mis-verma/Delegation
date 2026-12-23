import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Grid3x3, Search, Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppliedFilters, Combobox, EmptyState, ExportMenu, InlineError, Input, NoticeBanner, PeriodStepper, SelectDropdown, Skeleton, SlidingTabs, type AppliedFilter } from '../../components';
import { FILL_SORTS, FILL_SORT_OPTIONS, sortByScore, type FillSort } from '../checklist/instance/fillView';
import { fillFilterCounts, fillFilterOptions, matchesFillFilter, type FillFilter } from './fillFilter';
import { exportPct, exportTitle, type TableRows } from '../../lib/exportTable';
import { FillFigures, type FillFigure } from '../checklist/instance/FillFigures';
import { COMPLETION_TONE, ON_TIME_TONE } from '../checklist/instance/fillFigureTones';
import { countText } from '../checklist/instance/fillCount';
import { ApiError } from '../../api/http';
import { useAuth } from '../../context/AuthContext';
import { useDepartmentsQuery, useStoresQuery } from '../tickets/hook';
import { useOrgToday } from '../checklist/useOrgToday';
import { windowFor } from '../dashboard/scorePeriods';
import { PeriodTabControl } from '../dashboard/PeriodTabControl';
import { useUrlFilters } from '../../lib/useUrlFilters';
import { useScoreExplorer } from '../scores/useScoreExplorer';
import { sortRows } from '../scores/scoresDisplay';
import { dayLookOf } from './attentionDisplay';
import { carryFilters } from './carryFilters';
import { FillDayGrid } from './FillDayGrid';
import { FillInsights } from './FillInsights';
import { FillPeriodTable } from './FillPeriodTable';
import { summarizeToday } from './fillToday';
import { FillTodayCard } from './FillTodayCard';
import { FilterPanel, FilterSection } from './FilterPanel';
import { PersonAttentionSheet } from './PersonAttentionSheet';
import { changeText, previousWindow } from './previousWindow';
import { useCanOversee, useFillHeatmap, useFillTotals } from './useAttention';

type FillScope = 'week' | 'month' | 'year' | 'all';
const FILL_SCOPES: readonly FillScope[] = ['week', 'month', 'year', 'all'];
const FILL_SCOPE_LABEL: Record<FillScope, string> = { week: 'Week', month: 'Month', year: 'Year', all: 'All' };
// Week and Month show the day grid. Year and All show one total per person, so they start from the first day on record.
const ALL_DATA_FROM = '2000-01-01';
type PeriodKey = 'completion' | 'onTime' | 'people' | 'perfect' | 'notFilled';
const SCOPE_OPTIONS = FILL_SCOPES.map((value) => ({ value, label: FILL_SCOPE_LABEL[value] }));

// Every filter lives in the URL, so Back from a person or a checklist lands on the same view.
const URL_DEFAULTS = { scope: 'month', back: '0', dept: '', store: '', show: 'all', sort: 'low', q: '' };
const FILL_FILTERS: readonly FillFilter[] = ['all', 'behind', 'streak', 'perfect', 'waiting'];
const parseBack = (v: string): number => {
  const n = Number(v);
  return Number.isInteger(n) && n <= 0 && n > -1000 ? n : 0;
};
export const FillHeatmapPage = () => {
  const { user } = useAuth();
  const orgWide = user?.role === 'ADMIN' || user?.role === 'PC' || user?.role === 'OWNER';
  const today = useOrgToday();
  const [f, patch] = useUrlFilters(URL_DEFAULTS);
  const scope = FILL_SCOPES.find((x) => x === f.scope) ?? 'month';
  const offset = scope === 'all' ? 0 : parseBack(f.back);
  const departmentId = f.dept;
  const storeId = f.store;
  const filter = FILL_FILTERS.find((x) => x === f.show) ?? 'all';
  const sort = FILL_SORTS.find((x) => x === f.sort) ?? 'low';
  const setScope = (next: FillScope) => patch({ scope: next, back: '0' });
  const setOffset = (next: number | ((o: number) => number)) => patch({ back: String(typeof next === 'function' ? next(offset) : next) });
  const setDepartmentId = (id: string) => patch({ dept: id });
  const setStoreId = (id: string) => patch({ store: id });
  const setFilter = (next: FillFilter) => patch({ show: next });
  const setSort = (next: FillSort) => patch({ sort: next });
  // Typing stays local and reaches the URL after a short pause, so the list reacts at once and Back still remembers the search.
  const [query, setQuery] = useState(f.q);
  useEffect(() => {
    const next = query.trim();
    if (next === f.q) return;
    const timer = setTimeout(() => patch({ q: next }), 250);
    return () => clearTimeout(timer);
  }, [query, f.q, patch]);
  const [openPerson, setOpenPerson] = useState<string | null>(null);
  const isDayScope = scope === 'week' || scope === 'month';
  const win = scope === 'all' ? { from: ALL_DATA_FROM, to: today, label: 'All data' } : windowFor(scope, offset, today);
  const heatmap = useFillHeatmap(win.from, win.to, departmentId, storeId, isDayScope);
  const departments = useDepartmentsQuery(orgWide);
  const stores = useStoresQuery(orgWide);

  const data = heatmap.data;
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = data?.people ?? [];
    return q ? all.filter((p) => p.name.toLowerCase().includes(q) || p.departmentName?.toLowerCase().includes(q)) : all;
  }, [data, query]);

  const filterCounts = useMemo(() => fillFilterCounts(rows, today), [rows, today]);
  const shown = useMemo(
    () => sortByScore(rows.filter((p) => matchesFillFilter(p, filter, today)), (p) => p.fillRate, (p) => p.name, sort),
    [rows, filter, sort, today],
  );

  const canOversee = useCanOversee();
  const periodParams = canOversee
    ? { from: win.from, to: win.to, view: 'person' as const, departmentId: departmentId || undefined, storeId: storeId || undefined }
    : null;
  const periodExplorer = useScoreExplorer(periodParams, !!periodParams && !isDayScope);
  const periodRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = (periodExplorer.data?.rows ?? []).filter((r) => r.kind === 'person');
    const matched = q ? all.filter((r) => r.name.toLowerCase().includes(q) || r.departmentName?.toLowerCase().includes(q)) : all;
    return sortRows(matched, 'checklist.completion', true);
  }, [periodExplorer.data, query]);

  const scopeWord = FILL_SCOPE_LABEL[scope].toLowerCase();
  const narrowed = query.trim() !== '' || (isDayScope && filter !== 'all');
  // Week and Month add up the day grid itself, so the figures and the rows under them always agree.
  const daySummary = useMemo(() => {
    const withDue = shown.filter((p) => p.due > 0);
    const totals = narrowed ? undefined : data?.totals;
    if (totals) return { completion: totals.completionPct, onTime: totals.onTimePct, missed: totals.missed, people: withDue.length };
    const due = withDue.reduce((n, p) => n + p.due, 0);
    const missed = withDue.reduce((n, p) => n + p.missed, 0);
    const late = withDue.reduce((n, p) => n + p.cells.reduce((m, c) => m + (c.late ?? 0), 0), 0);
    const done = due - missed;
    return { completion: due > 0 ? (done / due) * 100 : null, onTime: done > 0 ? ((done - late) / done) * 100 : null, missed, people: withDue.length };
  }, [shown, narrowed, data]);
  const periodSummary = useMemo(() => {
    const withDue = periodRows.filter((r) => r.checklist.due > 0);
    const due = withDue.reduce((n, r) => n + r.checklist.due, 0);
    const done = withDue.reduce((n, r) => n + r.checklist.done, 0);
    const whole = narrowed ? undefined : periodExplorer.data?.total.checklist;
    return {
      completion: whole ? whole.completion : due > 0 ? (done / due) * 100 : null,
      people: withDue.length,
      perfect: withDue.filter((r) => r.checklist.notDone === 0).length,
      notFilled: whole ? whole.notDone : withDue.reduce((n, r) => n + r.checklist.notDone, 0),
    };
  }, [periodRows, periodExplorer.data, narrowed]);

  const before = previousWindow(scope === 'week' ? 'week' : 'month', offset, today);
  const previous = useFillTotals(before.from, before.to, departmentId, storeId, isDayScope && !narrowed);
  const changeOf = (now: number | null, then: number | null | undefined) => (narrowed ? null : changeText(now, then, scopeWord));
  const completionChange = changeOf(daySummary.completion, previous.data?.completionPct);

  const completionFigure = (pct: number | null, note?: string | null): FillFigure<PeriodKey> => (
    { key: 'completion', kind: 'total', tone: COMPLETION_TONE, label: 'Completion', help: 'Checklists filled, on time or late, out of checklists due', count: 0, pct, note: note ?? undefined }
  );
  const figures: FillFigure<PeriodKey>[] = isDayScope
    ? [
      completionFigure(daySummary.completion, completionChange),
      { key: 'onTime', kind: 'total', tone: ON_TIME_TONE, label: 'On time', help: 'Out of the filled ones, how many were filled before the deadline', count: 0, pct: daySummary.onTime, note: changeOf(daySummary.onTime, previous.data?.onTimePct) ?? undefined },
      { key: 'notFilled', kind: 'late', label: 'Missed', help: 'Checklists due in this period that were not filled', count: daySummary.missed },
      { key: 'people', kind: 'total', label: 'People', help: 'People with a checklist due in this period', count: daySummary.people },
    ]
    : [
      completionFigure(periodSummary.completion),
      { key: 'people', kind: 'total', label: 'People', help: 'People with a checklist due in this period', count: periodSummary.people },
      { key: 'perfect', kind: 'completed', label: 'Never missed', short: 'Perfect', help: 'People who filled every checklist due in this period', count: periodSummary.perfect },
      { key: 'notFilled', kind: 'late', label: 'Missed', help: 'Checklists due in this period that were not filled', count: periodSummary.notFilled },
    ];

  const exportPeriodRows = (): TableRows => [
    ['Person', 'Department', 'Checklists due', 'Checklists filled', 'Completion %', 'Not filled', 'Answers right %'],
    ...periodRows.map((r) => [
      r.name,
      r.departmentName ?? '',
      r.checklist.due,
      r.checklist.done,
      exportPct(r.checklist.completion),
      r.checklist.notDone,
      exportPct(r.checklist.compliance),
    ]),
  ];

  const forbidden = heatmap.error instanceof ApiError && heatmap.error.status === 403;

  const exportRows = (): TableRows => [
    [
      'Person', 'Department', 'Store', ...(data?.days ?? []),
      'Checklists filled', 'Filled %', 'Questions done', 'Questions due', 'Questions done %',
      'Met deadline (days)', 'Met deadline %', 'Answers right (good/checked)', 'Compliance %',
    ],
    ...rows.map((p) => [
      p.name,
      p.departmentName ?? '',
      p.storeName ?? '',
      ...p.cells.map((c) => (c.total ? `${dayLookOf(c).label} (${c.done}/${c.total})` : dayLookOf(c).label)),
      countText(p.due - p.missed, p.due),
      exportPct(p.fillRate),
      p.questionsDone ?? null,
      p.questionsDue ?? null,
      exportPct(p.questionsPct),
      countText(p.runsOnTime, p.runsDue),
      exportPct(p.metDeadlinePct),
      countText(p.answersGood, p.answersChecked),
      exportPct(p.compliancePct),
    ]),
  ];

  const exportTitleLines = exportTitle({
    what: 'Checklist fill by person',
    from: win.from,
    to: win.to,
    period: win.label,
    filters: {
      Department: departments.data?.find((d) => d.id === departmentId)?.name,
      Store: stores.data?.find((st) => st.id === storeId)?.name,
      Search: query.trim() || null,
    },
  });
  const applied: AppliedFilter[] = [];
  if (departmentId) applied.push({ key: 'dept', label: departments.data?.find((d) => d.id === departmentId)?.name ?? 'One department', onRemove: () => setDepartmentId('') });
  if (storeId) applied.push({ key: 'store', label: stores.data?.find((st) => st.id === storeId)?.name ?? 'One store', onRemove: () => setStoreId('') });
  const clearWhere = () => patch({ dept: '', store: '' });
  const figuresNode = isDayScope && (forbidden || (heatmap.isError && !data)) ? null : (
    <FillFigures label="Fill summary" figures={figures} isLoading={isDayScope ? heatmap.isPending : periodExplorer.isPending} />
  );
  // Days still to come hold nothing to read, so a month stops at today. A week keeps its seven columns.
  const days = useMemo(() => (data?.days ?? []).filter((d) => scope !== 'month' || !data || d <= data.today), [data, scope]);
  const todaySummary = useMemo(() => summarizeToday(rows, today), [rows, today]);
  const showToday = isDayScope && !!data && days.includes(today) && todaySummary.people > 0;
  const checklistHref = (name: string) => {
    const next = carryFilters('person', 'checklist', new URLSearchParams({ scope, back: String(offset), dept: departmentId, store: storeId }), today);
    next.set('q', name);
    return `/team/fill?${next.toString()}`;
  };

  const periodBody = (
    <>
      <section aria-label="People" className="flex flex-col gap-3">
        {periodExplorer.isError && !periodExplorer.data ? (
          <InlineError message="Couldn't load this period." onRetry={() => void periodExplorer.refetch()} />
        ) : !periodExplorer.isPending && periodRows.length === 0 ? (
          <EmptyState size="compact" icon={Grid3x3} title={query ? 'Nobody matches' : 'Nobody has a checklist due here'} description={query ? 'Try another name.' : 'Pick another period, department or store.'} />
        ) : (
          <FillPeriodTable rows={periodRows} loading={periodExplorer.isPending} onOpen={setOpenPerson} />
        )}
      </section>
    </>
  );

  const exportMenu = (className?: string) => (
    <ExportMenu
      disabled={isDayScope ? !rows.length : !periodRows.length}
      aria-label="Export the fill chart"
      filename="fill-by-person"
      sheetName="Fill"
      title={exportTitleLines}
      getRows={isDayScope ? exportRows : exportPeriodRows}
      className={cn('h-11 shrink-0 rounded-xl', className)}
    />
  );

  return (
    <div className="flex w-full flex-col gap-4">
      <section aria-label="Filters" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <PeriodTabControl value={scope} options={FILL_SCOPES} labels={FILL_SCOPE_LABEL} onChange={setScope} className="hidden sm:flex" />
          <div className="w-28 shrink-0 sm:hidden">
            <SelectDropdown aria-label="Period" value={scope} options={SCOPE_OPTIONS} onChange={setScope} triggerClassName="h-11" />
          </div>
          {scope !== 'all' && (
            <PeriodStepper
              compact
              className="min-w-0 flex-1 sm:flex-none"
              label={win.label}
              onPrev={() => setOffset((o) => o - 1)}
              onNext={() => setOffset((o) => Math.min(0, o + 1))}
              nextDisabled={offset >= 0}
              prevLabel={`Previous ${scopeWord}`}
              nextLabel={`Next ${scopeWord}`}
              todayLabel={offset !== 0 ? `This ${scopeWord}` : undefined}
              onToday={offset !== 0 ? () => setOffset(0) : undefined}
            />
          )}
          <div className="flex w-full items-center gap-2 sm:w-auto sm:min-w-fit sm:flex-1 sm:justify-end">
            <div className="min-w-0 flex-1 sm:min-w-44 2xl:w-52 2xl:flex-none">
              <Input id="fill-search" icon={Search} placeholder="Search a name" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" aria-label="Search people" className="h-11" />
            </div>
            {(orgWide || isDayScope) && (
              <FilterPanel label="Filters" count={applied.length} onReset={clearWhere}>
                {orgWide && (
                  <>
                    <FilterSection title="Department">
                      <Combobox
                        id="fill-department"
                        label="Department"
                        value={departmentId}
                        onChange={setDepartmentId}
                        isLoading={departments.isPending}
                        placeholder="All departments"
                        emptyOptionLabel="All departments"
                        options={(departments.data ?? []).map((d) => ({ value: d.id, label: d.name }))}
                      />
                    </FilterSection>
                    <FilterSection title="Store">
                      <Combobox
                        id="fill-store"
                        label="Store"
                        value={storeId}
                        onChange={setStoreId}
                        isLoading={stores.isPending}
                        placeholder="All stores"
                        emptyOptionLabel="All stores"
                        options={(stores.data ?? []).map((st) => ({ value: st.id, label: st.name }))}
                      />
                    </FilterSection>
                  </>
                )}
                {isDayScope && (
                  <FilterSection title="Sort by completion">
                    <SelectDropdown aria-label="Sort" value={sort} options={FILL_SORT_OPTIONS} onChange={setSort} />
                  </FilterSection>
                )}
              </FilterPanel>
            )}
            {exportMenu()}
          </div>
        </div>
        <AppliedFilters items={applied} onClearAll={clearWhere} />
      </section>

      {figuresNode}

      {!isDayScope ? periodBody : forbidden ? (
        <NoticeBanner tone="neutral" icon={AlertTriangle}>The fill chart is for department heads, PC and Admin.</NoticeBanner>
      ) : heatmap.isError && !data ? (
        <InlineError message="Couldn't load the fill chart." onRetry={() => void heatmap.refetch()} />
      ) : (
        <>
          <div className="contents sm:grid sm:gap-3 xl:auto-cols-fr xl:grid-flow-col">
            {showToday && <FillTodayCard summary={todaySummary} showingWaiting={filter === 'waiting'} onToggleWaiting={() => setFilter(filter === 'waiting' ? 'all' : 'waiting')} />}
            {data && !narrowed && (
              <FillInsights className="max-sm:order-last" mostMissed={data.mostMissed ?? []} worstWeekday={data.worstWeekday} change={completionChange} hrefFor={checklistHref} />
            )}
          </div>
          <section aria-label="People" className="flex flex-col gap-3">
            <SlidingTabs label="Show" value={filter === 'waiting' ? 'all' : filter} options={fillFilterOptions(filterCounts)} onChange={setFilter} size="sm" fill="phone" className="sm:w-fit max-sm:[&_button]:px-1 max-sm:[&_button>span]:gap-1 max-sm:[&_svg]:hidden max-[360px]:[&_button]:flex-auto max-[360px]:[&_button]:px-0" />

            {heatmap.isPending ? (
              <div className="flex flex-col gap-2" role="status" aria-label="Loading">
                {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}
              </div>
            ) : rows.length === 0 ? (
              <EmptyState size="compact" icon={Grid3x3} title={query ? 'Nobody matches' : `No checklists due this ${scopeWord}`} description={query ? 'Try another name.' : `Pick another ${scopeWord} or check who the checklists are assigned to.`} />
            ) : shown.length === 0 ? (
              <EmptyState size="compact" icon={Trophy} title="Nobody here" description="Try another filter." action={{ label: 'Show everyone', onClick: () => setFilter('all') }} />
            ) : (
              <FillDayGrid data={data!} people={shown} days={days} label={win.label} updating={heatmap.isFetching} onOpenPerson={setOpenPerson} />
            )}
          </section>
        </>
      )}

      <PersonAttentionSheet userId={openPerson} onClose={() => setOpenPerson(null)} />
    </div>
  );
};

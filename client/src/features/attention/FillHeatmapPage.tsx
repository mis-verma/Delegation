import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Grid3x3, Minus, Search, Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppliedFilters, Combobox, EmptyState, ExportMenu, InlineError, Input, NoticeBanner, PeriodStepper, SelectDropdown, Skeleton, SlidingTabs, type AppliedFilter } from '../../components';
import { FILL_SORTS, FILL_SORT_OPTIONS, sortByScore, type FillSort } from '../checklist/instance/fillView';
import { fillFilterCounts, fillFilterOptions, matchesFillFilter, type FillFilter } from './fillFilter';
import { exportPct, exportTitle, type TableRows } from '../../lib/exportTable';
import { FillFigures, type FillFigure } from '../checklist/instance/FillFigures';
import { COMPLETION_TONE } from '../checklist/instance/fillFigureTones';
import { FillCountCell } from '../checklist/instance/FillCountCell';
import { COMPLIANCE_HELP, COUNT_CELL_CLASS, COUNT_HEAD_CLASS, countText } from '../checklist/instance/fillCount';
import { ApiError } from '../../api/http';
import { useAuth } from '../../context/AuthContext';
import { useDepartmentsQuery, useStoresQuery } from '../tickets/hook';
import { useOrgToday } from '../checklist/useOrgToday';
import { windowFor } from '../dashboard/scorePeriods';
import { PeriodTabControl } from '../dashboard/PeriodTabControl';
import { useUrlFilters } from '../../lib/useUrlFilters';

type FillScope = 'week' | 'month' | 'year' | 'all';
const FILL_SCOPES: readonly FillScope[] = ['week', 'month', 'year', 'all'];
const FILL_SCOPE_LABEL: Record<FillScope, string> = { week: 'Week', month: 'Month', year: 'Year', all: 'All' };
// Week and Month show the day grid. Year and All show one total per person, so they start from the first day on record.
const ALL_DATA_FROM = '2000-01-01';
type PeriodKey = 'completion' | 'people' | 'perfect' | 'notFilled';

// Every filter lives in the URL, so Back from a person or a checklist lands on the same view.
const URL_DEFAULTS = { scope: 'month', back: '0', dept: '', store: '', show: 'all', sort: 'low', q: '' };
const FILL_FILTERS: readonly FillFilter[] = ['all', 'behind', 'streak', 'perfect'];
const parseBack = (v: string): number => {
  const n = Number(v);
  return Number.isInteger(n) && n <= 0 && n > -1000 ? n : 0;
};
import { useCanOversee, useFillHeatmap } from './useAttention';
import { FillPeriodTable } from './FillPeriodTable';
import { FillDayCell } from './FillDayCell';
import { FilterPanel, FilterSection } from './FilterPanel';
import { useScoreExplorer } from '../scores/useScoreExplorer';
import { sortRows } from '../scores/scoresDisplay';
import { PersonAttentionSheet } from './PersonAttentionSheet';
import { LevelAvatar } from './AttentionParts';
import { DAY_DISC, DAY_LOOK, weekdayOf } from './attentionDisplay';
import type { DayState } from '../../api/exceptions';

const LEGEND: DayState[] = ['done', 'partial', 'missed', 'open', 'none'];

// From 640px up the two totals stay pinned at the right while the days scroll under them; a phone has no room to pin them.
// An inset line, not a border: collapsed table borders don't travel with a sticky cell.
const PIN_EDGE = 'shadow-[inset_1px_0_0_var(--color-border)]';
const PIN_FILLED = cn('bg-surface sm:sticky sm:right-28 sm:z-10', PIN_EDGE);
const PIN_COMPLIANCE = cn('bg-surface sm:sticky sm:right-0 sm:z-10', PIN_EDGE);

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
  const hasNoExhibition = useMemo(() => !!data?.people.some((p) => p.cells.some((c) => c.state === 'noExhibition')), [data]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = data?.people ?? [];
    return q ? all.filter((p) => p.name.toLowerCase().includes(q) || p.departmentName?.toLowerCase().includes(q)) : all;
  }, [data, query]);

  const filterCounts = useMemo(() => fillFilterCounts(rows), [rows]);
  const shown = useMemo(
    () => sortByScore(rows.filter((p) => matchesFillFilter(p, filter)), (p) => p.fillRate, (p) => p.name, sort),
    [rows, filter, sort],
  );

  const canOversee = useCanOversee();
  const periodParams = canOversee
    ? { from: win.from, to: win.to, view: 'person' as const, departmentId: departmentId || undefined, storeId: storeId || undefined }
    : null;
  const periodExplorer = useScoreExplorer(periodParams, !!periodParams);
  const periodRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = (periodExplorer.data?.rows ?? []).filter((r) => r.kind === 'person');
    const matched = q ? all.filter((r) => r.name.toLowerCase().includes(q) || r.departmentName?.toLowerCase().includes(q)) : all;
    return sortRows(matched, 'checklist.completion', true);
  }, [periodExplorer.data, query]);

  const narrowed = query.trim() !== '' || (isDayScope && filter !== 'all');
  const periodSummary = useMemo(() => {
    const shownIds = isDayScope && filter !== 'all' ? new Set(shown.map((p) => p.userId)) : null;
    const withDue = periodRows.filter((r) => r.checklist.due > 0 && (!shownIds || shownIds.has(r.id)));
    const due = withDue.reduce((n, r) => n + r.checklist.due, 0);
    const done = withDue.reduce((n, r) => n + r.checklist.done, 0);
    const total = periodExplorer.data?.total.checklist;
    const whole = !narrowed && total;
    return {
      completion: whole ? total.completion : due > 0 ? (done / due) * 100 : null,
      people: withDue.length,
      perfect: withDue.filter((r) => r.checklist.notDone === 0).length,
      notFilled: whole ? total.notDone : withDue.reduce((n, r) => n + r.checklist.notDone, 0),
    };
  }, [periodRows, periodExplorer.data, narrowed, isDayScope, filter, shown]);

  const figures: FillFigure<PeriodKey>[] = [
    { key: 'completion', kind: 'total', tone: COMPLETION_TONE, label: 'Completion', help: 'Checklists filled, on time or late, out of checklists due, for everyone shown. Counted the same way as Scores', count: 0, pct: periodSummary.completion },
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

  const scrollerRef = useRef<HTMLDivElement>(null);
  const hasRows = rows.length > 0;
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const th = el.querySelector<HTMLElement>('[data-today="true"]');
    // Today sits at the right edge with a small peek of tomorrow, so the past days that matter fill the view.
    el.scrollLeft = th ? Math.max(0, th.offsetLeft + th.offsetWidth + 24 - el.clientWidth) : 0;
  }, [data?.today, data?.from, hasRows]);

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
      ...p.cells.map((c) => (c.total ? `${DAY_LOOK[c.state].label} (${c.done}/${c.total})` : DAY_LOOK[c.state].label)),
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
  const scopeWord = FILL_SCOPE_LABEL[scope].toLowerCase();
  const applied: AppliedFilter[] = [];
  if (departmentId) applied.push({ key: 'dept', label: departments.data?.find((d) => d.id === departmentId)?.name ?? 'One department', onRemove: () => setDepartmentId('') });
  if (storeId) applied.push({ key: 'store', label: stores.data?.find((st) => st.id === storeId)?.name ?? 'One store', onRemove: () => setStoreId('') });
  const clearWhere = () => patch({ dept: '', store: '' });
  const figuresNode = isDayScope && (forbidden || (heatmap.isError && !data)) ? null : (
    <FillFigures label="Fill summary" figures={figures} isLoading={periodExplorer.isPending} />
  );
  // Days still to come hold nothing to read, so a month stops at today. A week keeps its seven columns.
  const isShownDay = (day: string) => scope !== 'month' || !data || day <= data.today;
  const days = (data?.days ?? []).filter(isShownDay);
  const hasFutureDays = !!data && days.some((d) => d > data.today);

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
          <PeriodTabControl value={scope} options={FILL_SCOPES} labels={FILL_SCOPE_LABEL} onChange={setScope} className="w-full sm:w-auto" fill="phone" />
          {scope !== 'all' && (
            <PeriodStepper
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
          <div className="flex items-center gap-2 max-sm:contents sm:min-w-fit sm:flex-1 sm:justify-end">
            <div className="w-full max-sm:order-last sm:min-w-44 sm:flex-1 2xl:w-52 2xl:flex-none">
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
          <section aria-label="People" className="flex flex-col gap-3">
            <SlidingTabs label="Show" value={filter} options={fillFilterOptions(filterCounts)} onChange={setFilter} size="sm" fill="phone" className="sm:w-fit max-sm:[&_button]:px-1 max-sm:[&_button>span]:gap-1 max-sm:[&_svg]:hidden max-[360px]:[&_button]:flex-auto max-[360px]:[&_button]:px-0" />

            {heatmap.isPending ? (
              <div className="flex flex-col gap-2" role="status" aria-label="Loading">
                {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}
              </div>
            ) : rows.length === 0 ? (
              <EmptyState size="compact" icon={Grid3x3} title={query ? 'Nobody matches' : `No checklists due this ${scopeWord}`} description={query ? 'Try another name.' : `Pick another ${scopeWord} or check who the checklists are assigned to.`} />
            ) : shown.length === 0 ? (
              <EmptyState size="compact" icon={Trophy} title="Nobody here" description="Try another filter." action={{ label: 'Show everyone', onClick: () => setFilter('all') }} />
            ) : (
              <div ref={scrollerRef} className={cn('relative sm:max-h-[min(72svh,56rem)] overflow-auto overscroll-x-contain rounded-2xl border border-border/60 bg-surface custom-scrollbar transition-opacity duration-200', heatmap.isFetching && 'opacity-80')}>
                <table className="w-max min-w-full border-collapse">
                  <caption className="sr-only">Checklist fill by person, {win.label}</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="sticky left-0 top-0 z-30 border-b border-border/60 bg-surface px-3 py-2 text-left t-meta font-display font-semibold text-text-secondary">Person</th>
                      {days.map((d) => {
                        const future = d > data!.today;
                        return (
                          <th key={d} scope="col" data-today={d === data!.today} className={cn('sticky top-0 z-20 w-6 min-w-6 border-b border-border/60 bg-surface px-0 py-2 text-center', d === data!.today && 'bg-[color-mix(in_oklab,var(--color-primary-500)_10%,var(--color-surface))]')}>
                            <span className={cn('flex flex-col items-center leading-tight', future && 'opacity-50')}>
                              <span className={cn('t-meta font-semibold tabular-nums', d === data!.today ? 'text-primary-700 dark:text-primary-300' : 'text-text-secondary')}>{Number(d.slice(8))}</span>
                              <span className="t-meta text-text-muted">{weekdayOf(d).slice(0, 1)}</span>
                            </span>
                          </th>
                        );
                      })}
                      <th scope="col" className={cn(COUNT_HEAD_CLASS, 'w-28 min-w-28 sticky top-0 z-20 border-b border-border/60 bg-surface sm:right-28 sm:z-30', PIN_EDGE)} title="Checklists filled, on time or late, out of checklists due">Completion</th>
                      <th scope="col" className={cn(COUNT_HEAD_CLASS, 'w-28 min-w-28 sticky top-0 z-20 border-b border-border/60 bg-surface sm:right-0 sm:z-30', PIN_EDGE)} title={COMPLIANCE_HELP}>Compliance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {shown.map((p) => (
                      <tr key={p.userId} className="group transition-colors duration-150 hover:bg-surface-hover/40">
                        <th scope="row" className="sticky left-0 z-10 bg-surface px-2 py-1.5 text-left font-normal transition-colors duration-150 group-hover:bg-surface-hover">
                          <button
                            type="button"
                            onClick={() => setOpenPerson(p.userId)}
                            className="flex min-h-11 w-32 sm:w-56 items-center gap-2 rounded-lg px-1 text-left outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 cursor-pointer"
                          >
                            <span className="hidden sm:contents">
                              <LevelAvatar name={p.name} src={p.avatarUrl} level={p.missedStreak >= 2 ? 'red' : null} size="sm" />
                            </span>
                            <span className="flex min-w-0 flex-col">
                              <span className="line-clamp-2 leading-snug break-words t-card font-display font-semibold text-text">{p.name}</span>
                              {p.missedStreak >= 2 ? (
                                <span className="t-meta font-medium leading-tight text-danger">Missed {p.missedStreak} days<span className="max-sm:hidden"> running</span></span>
                              ) : (p.departmentName || p.storeName) ? (
                                <span className="line-clamp-2 t-meta leading-tight text-text-muted sm:line-clamp-1">{[p.departmentName, p.storeName].filter(Boolean).join(', ')}</span>
                              ) : null}
                            </span>
                          </button>
                        </th>
                        {p.cells.filter((c) => isShownDay(c.date)).map((c) => (
                          <td key={c.date} className={cn('px-0 py-1.5 text-center', c.date === data!.today && 'bg-primary-500/10')}>
                            <FillDayCell userId={p.userId} personName={p.name} cell={c} future={c.date > data!.today} />
                          </td>
                        ))}
                        <td className={cn(COUNT_CELL_CLASS, PIN_FILLED, 'w-28 min-w-28 transition-colors duration-150 group-hover:bg-surface-hover')}>
                            <FillCountCell done={p.due - p.missed} due={p.due} pct={p.fillRate} />
                        </td>
                        <td className={cn(COUNT_CELL_CLASS, PIN_COMPLIANCE, 'w-28 min-w-28 transition-colors duration-150 group-hover:bg-surface-hover')}>
                          <FillCountCell done={p.answersGood} due={p.answersChecked} pct={p.compliancePct} emptyTitle={`No answers of theirs were checked in this ${scopeWord}`} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {shown.length > 0 && (
            <ul className="grid w-full grid-cols-2 gap-x-3 gap-y-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-y-1" aria-label="Legend">
              {LEGEND.map((s) => {
                const Glyph = DAY_LOOK[s].glyph;
                return (
                  <li key={s} className="flex items-center gap-1.5 whitespace-nowrap t-meta font-medium text-text-muted">
                    <span className={cn('flex size-4 shrink-0 items-center justify-center', DAY_DISC[s])} aria-hidden>
                      {Glyph && <Glyph size={10} strokeWidth={3.25} />}
                    </span>
                    {DAY_LOOK[s].label}
                  </li>
                );
              })}
              {hasFutureDays && (
                <li className="flex items-center gap-1.5 whitespace-nowrap t-meta font-medium text-text-muted">
                  <span className="flex size-4 shrink-0 items-center justify-center" aria-hidden><span className="size-1.5 rounded-full bg-border" /></span>
                  Not yet
                </li>
              )}
              {hasNoExhibition && (
                <li className="flex items-center gap-1.5 whitespace-nowrap t-meta font-medium text-text-muted">
                  <Minus className="size-4 shrink-0 text-text-light" strokeWidth={3} aria-hidden />
                  {DAY_LOOK.noExhibition.label}
                </li>
              )}
            </ul>
            )}
          </section>
        </>
      )}

      <PersonAttentionSheet userId={openPerson} onClose={() => setOpenPerson(null)} />
    </div>
  );
};

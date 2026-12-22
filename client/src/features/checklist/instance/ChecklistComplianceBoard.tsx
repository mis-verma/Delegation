import { useMemo } from 'react';
import { SearchX } from 'lucide-react';
import {
  AppliedFilters, Combobox, DateRangePicker, EmptyState, InlineError, PageNav, Skeleton, Switch, type AppliedFilter, type DateRangeValue,
} from '../../../components';
import {
  useStoresQuery, useAssignableUsersQuery, useChecklistInstancesBoardQuery, useChecklistInstanceSummaryQuery,
} from '../hook';
import { useFormerPeopleNamesQuery } from '../former/useFormerPeopleNames';
import type { GroupBy } from '../../admin/analytics/GroupByControl';
import { useChecklistInstanceComplianceReportQuery } from '../../admin/analytics/useAnalyticsQueries';
import { useCompleteRangeOnly } from '../../admin/analytics/useCompleteRangeOnly';
import { FilterPanel, FilterSection } from '../../attention/FilterPanel';
import { endOfDay } from '../../../lib/dateRange';
import { useUrlFilters } from '../../../lib/useUrlFilters';
import { parseDateParam, toDateParam } from '../../admin/analytics/analyticsDisplay';
import { useOrgToday } from '../useOrgToday';
import { windowLabel } from '../../scores/useScoreWindow';
import { HintPopover } from '../../scores/HowCalculated';
import { formatWholePct } from '../../../lib/percent';
import { ChecklistReportButton } from '../report/ChecklistReportButton';
import { ChecklistInstanceCard } from './ChecklistInstanceCard';
import { ChecklistScoringGaps } from './ChecklistScoringGaps';
import { ComplianceTrend } from './ComplianceTrend';
import { FillFigures, type FillFigure } from './FillFigures';
import { COMPLIANCE_TONE } from './fillFigureTones';
import { COMPLIANCE_HELP, formatCount } from './fillCount';
import { assigneeProgress } from './assigneeNames';
import type { ChecklistInstanceStatus } from '../../../api/checklistInstances';

const GRID = 'grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3';

const personName = (p: { firstName: string; lastName: string | null; email?: string }) =>
  `${p.firstName} ${p.lastName ?? ''}`.trim() || p.email || 'Unknown';

const PAGE_SIZE = 50;

const GROUPS: readonly GroupBy[] = ['day', 'week', 'month', 'year'];

type Quick = 'completed' | 'due' | 'overdue';
const QUICK_STATUS: Record<Quick, ChecklistInstanceStatus> = { completed: 'COMPLETED', due: 'DUE', overdue: 'OVERDUE' };
const QUICKS = Object.keys(QUICK_STATUS) as Quick[];
type FigureKey = 'compliance' | Quick;

const URL_DEFAULTS = { store: '', person: '', deleted: '', from: '', to: '', group: 'month', quick: 'all', page: '1' };

export const ChecklistComplianceBoard = () => {
  const [f, patch] = useUrlFilters(URL_DEFAULTS);
  const groupBy = GROUPS.find((g) => g === f.group) ?? 'month';
  const range = useMemo<DateRangeValue>(() => ({ from: parseDateParam(f.from), to: parseDateParam(f.to) }), [f.from, f.to]);
  const reportFrom = range.from ? range.from.toISOString() : undefined;
  const reportTo = range.to ? endOfDay(range.to).toISOString() : undefined;

  const storeId = f.store;
  const assigneeId = f.person;
  const includeDeleted = f.deleted === '1';
  const quickFilter = QUICKS.find((q) => q === f.quick) ?? null;
  const page = Math.max(1, Number(f.page) || 1);

  const setPage = (value: number) => patch({ page: String(value) });
  const setGroupBy = (value: GroupBy) => patch({ group: value });
  const setStoreId = (value: string) => patch({ store: value, page: '1' });
  const setAssigneeId = (value: string) => patch({ person: value, page: '1' });
  const setIncludeDeleted = (value: boolean) => patch({ deleted: value ? '1' : '', page: '1' });
  const setRange = (value: DateRangeValue) => patch({ from: value.from ? toDateParam(value.from) : '', to: value.to ? toDateParam(value.to) : '', page: '1' });
  // Pressing the picked figure again shows every checklist.
  const toggleQuickFilter = (key: FigureKey) => patch({ quick: key === quickFilter ? 'all' : key, page: '1' });
  const hasFilters = !!(storeId || assigneeId || includeDeleted || range.from || range.to || quickFilter);
  const clearFilters = () => patch({ store: '', person: '', deleted: '', from: '', to: '', quick: 'all', page: '1' });
  const clearPanel = () => patch({ store: '', person: '', deleted: '', page: '1' });
  const { shown: shownRange, handleChange: changeRange } = useCompleteRangeOnly(range, setRange);

  const orgToday = useOrgToday();
  const listFrom = reportFrom ?? `${orgToday.slice(0, 8)}01`;
  const listTo = reportTo ?? orgToday;
  // The compliance figure covers the same days as the counts beside it.
  const monthStart = parseDateParam(listFrom.slice(0, 10));
  const lastDay = parseDateParam(orgToday);
  const complianceQuery = useChecklistInstanceComplianceReportQuery(
    'none',
    reportFrom ?? monthStart?.toISOString(),
    reportTo ?? (lastDay ? endOfDay(lastDay).toISOString() : undefined),
    { includeDeleted, storeId: storeId || undefined, assigneeId: assigneeId || undefined },
  );

  const { data: stores = [], isPending: storesPending } = useStoresQuery();
  const { data: people = [], isSuccess: peopleLoaded } = useAssignableUsersQuery(undefined, storeId || undefined);
  const { data: allPeople = [] } = useAssignableUsersQuery();
  const { data: formerPeople = [] } = useFormerPeopleNamesQuery();

  const nameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of allPeople) map.set(p.id, personName(p));
    for (const p of formerPeople) map.set(p.id, `${personName(p)} (left)`);
    return map;
  }, [allPeople, formerPeople]);
  const storeNameById = useMemo(() => new Map(stores.map(s => [s.id, s.name])), [stores]);
  const scopeLabel = [assigneeId ? nameById.get(assigneeId) : undefined, storeId ? storeNameById.get(storeId) : undefined]
    .filter(Boolean)
    .join(', ');

  const storeOptions = useMemo(() => stores.map(s => ({ value: s.id, label: s.name })), [stores]);
  const personOptions = useMemo(
    () => [
      ...people.map(p => ({ value: p.id, label: personName(p) })),
      ...formerPeople.map(p => ({ value: p.id, label: `${personName(p)} (left)` })),
    ],
    [people, formerPeople],
  );

  if (assigneeId && storeId && peopleLoaded && !people.some(p => p.id === assigneeId) && !formerPeople.some(p => p.id === assigneeId)) {
    setAssigneeId('');
  }

  const { data: instancePage, isPending, isError, isFetching, refetch } = useChecklistInstancesBoardQuery({
    storeId: storeId || undefined,
    assigneeId: assigneeId || undefined,
    status: quickFilter ? QUICK_STATUS[quickFilter] : undefined,
    from: listFrom,
    to: listTo,
    includeDeleted,
    page,
    limit: PAGE_SIZE,
  });
  const visibleInstances = instancePage?.data;
  const totalPages = instancePage?.meta.totalPages ?? 1;
  if (instancePage && page > totalPages) setPage(Math.max(1, totalPages));

  const { data: counts, isPending: summaryPending, isError: summaryError, refetch: refetchSummary } = useChecklistInstanceSummaryQuery({
    storeId: storeId || undefined,
    assigneeId: assigneeId || undefined,
    from: listFrom,
    to: listTo,
    includeDeleted,
  });
  const figures: FillFigure<FigureKey>[] = [
    { key: 'compliance', kind: 'total', tone: COMPLIANCE_TONE, label: 'Compliance', help: COMPLIANCE_HELP, count: 0, pct: complianceQuery.data?.[0]?.complianceRate ?? null, fixed: true },
    { key: 'completed', kind: 'completed', label: 'Filled', help: 'Checklists filled, on time or late', count: counts?.completed ?? 0 },
    { key: 'due', kind: 'due', label: 'Still open', help: 'Checklists that can still be filled', count: counts?.due ?? 0 },
    { key: 'overdue', kind: 'late', label: 'Missed', help: 'Checklists that came due and were not filled', count: counts?.missed ?? 0 },
  ];

  const applied: AppliedFilter[] = [];
  if (storeId) applied.push({ key: 'store', label: storeNameById.get(storeId) ?? 'One store', onRemove: () => setStoreId('') });
  if (assigneeId) applied.push({ key: 'person', label: nameById.get(assigneeId) ?? 'One person', onRemove: () => setAssigneeId('') });
  if (includeDeleted) applied.push({ key: 'deleted', label: 'With deleted checklists', onRemove: () => setIncludeDeleted(false) });

  return (
    <div className="flex w-full flex-col gap-4">
      <section aria-label="Filters" className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <DateRangePicker value={shownRange} onChange={changeRange} placeholder="This month" placeholderIsValue pastPresets className="min-w-0 flex-1 sm:w-64 sm:flex-none" triggerClassName="min-h-11 w-full" />
          <span className="hidden sm:block sm:flex-1" aria-hidden />
          <FilterPanel label="Filters" count={applied.length} onReset={clearPanel}>
            <FilterSection title="Store">
              <Combobox id="compliance-store" label="Store" value={storeId} onChange={setStoreId} options={storeOptions} emptyOptionLabel="All stores" placeholder="All stores" isLoading={storesPending} />
            </FilterSection>
            <FilterSection title="Person">
              <Combobox id="compliance-person" label="Person" value={assigneeId} onChange={setAssigneeId} options={personOptions} emptyOptionLabel="All people" placeholder="All people" />
            </FilterSection>
            <label htmlFor="compliance-include-deleted" className="flex min-h-11 cursor-pointer items-center justify-between gap-3 t-label">
              Show deleted checklists
              <Switch id="compliance-include-deleted" checked={includeDeleted} onChange={setIncludeDeleted} />
            </label>
          </FilterPanel>
          <ChecklistReportButton />
        </div>
        <AppliedFilters items={applied} onClearAll={clearPanel} />
      </section>

      <section aria-label="Figures" className="flex flex-col gap-2">
        {summaryError && !counts ? (
          <InlineError message="We couldn't load the checklist counts." onRetry={() => void refetchSummary()} />
        ) : (
          <FillFigures label="Tap a count to show only those checklists" figures={figures} active={quickFilter} onToggle={toggleQuickFilter} isLoading={summaryPending} />
        )}
        {counts && (
          <p className="flex flex-wrap items-center gap-x-1 t-meta text-text-muted">
            {windowLabel(counts.window.from, counts.window.to)}:{' '}
            {counts.dueRuns > 0 && counts.completionPct !== null
              ? <span><span className="font-semibold tabular-nums text-text">{formatWholePct(counts.completionPct)}</span> of the {formatCount(counts.dueRuns)} that came due were filled</span>
              : 'nothing has come due yet'}
            <HintPopover label="What the counts leave out">
              <p>Checklists still open are not in the percentage.</p>
              {counts.notCounted > 0 && <p>{formatCount(counts.notCounted)} {counts.notCounted === 1 ? 'is' : 'are'} in none of the counts: no questions, not opened yet, or left on a holiday. They still show in the list.</p>}
            </HintPopover>
          </p>
        )}
      </section>

      <ChecklistScoringGaps />

      <ComplianceTrend
        groupBy={groupBy}
        onGroupByChange={setGroupBy}
        from={reportFrom}
        to={reportTo}
        storeId={storeId || undefined}
        assigneeId={assigneeId || undefined}
        includeDeleted={includeDeleted}
        scopeLabel={scopeLabel || undefined}
      />

      <h2 className="t-section font-display font-bold text-text">{quickFilter ? figures.find((x) => x.key === quickFilter)?.label : 'All checklists'}</h2>

      {isPending && (
        <div className={GRID} role="status" aria-label="Loading the checklists">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-xl" />)}
        </div>
      )}

      {isError && <InlineError message="We couldn't load the checklists. Check your connection and try again." onRetry={() => refetch()} />}

      {!isPending && !isError && visibleInstances?.length === 0 && (
        <EmptyState
          icon={SearchX}
          title="Nothing matches these filters"
          description={hasFilters ? 'Try a wider date range, another store or another person.' : 'No checklists have been generated yet.'}
          action={hasFilters ? { label: 'Clear filters', onClick: clearFilters } : undefined}
        />
      )}

      {!!visibleInstances?.length && (
        <div className={GRID} aria-busy={isFetching}>
          {visibleInstances.map((instance) => (
            <ChecklistInstanceCard key={instance.id} instance={instance} assignees={assigneeProgress(instance, nameById)} storeName={storeNameById.get(instance.storeId)} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <PageNav page={page} totalPages={totalPages} onPageChange={setPage} />
      )}
    </div>
  );
};

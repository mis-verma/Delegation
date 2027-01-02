import { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ChevronRight, ClipboardList, Clock3, Kanban, LayoutGrid, LayoutList, Table2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppliedFilters, Combobox, EmptyState, IconChip, InlineError, SearchField, Skeleton, SlidingTabs, ViewToggle, type AppliedFilter, type SlidingTabOption, type ViewTab, PageBackButton, BarFill } from '../../../components';
import { ChoiceChip, ChoiceWrap, OptionSection, OptionsSheet } from '../../../components/optionsSheet';
import { ChecklistInstanceTable } from './ChecklistInstanceTable';
import { ChecklistInstanceCard } from './ChecklistInstanceCard';
import { ChecklistCadenceTabs, ChecklistScopeTabs } from './ChecklistListTabs';
import { CADENCE_TABS, cadenceNoun, countRuns, useCadenceTab } from './useCadenceTab';
import { cadenceRange, isDatedCadence, TEAM_WINDOWS, WINDOW_LABEL } from './cadenceWindow';
import { UpcomingChecklists } from './UpcomingChecklists';
import { ChecklistInstanceBoard } from './ChecklistInstanceBoard';
import { StatusFigureStats, type StatusFigureItem } from '../../dashboard/StatusFigureStats';
import { VeryCriticalPanel } from './VeryCriticalPanel';
import { CriticalRunsPanel } from './CriticalRunsPanel';
import { standInOf } from '../standIn';
import { PhoneRunLine } from './PhoneRunLine';
import { RunName } from './RunName';
import { RunStatusChips } from './RunStatusChips';
import { assigneeNames } from './assigneeNames';
import { PANEL_CLASS } from '../../../components/entityCard';
import { personOptions } from '../../../components/userMultiSelect/people';
import { useAuth } from '../../../context/AuthContext';
import { useNow } from '../../../lib/useNow';
import { handleQueryRetry } from '../../../lib/queryHelpers';
import { useDebouncedValue } from '../../../lib/useDebouncedValue';
import { checklistInstanceApi, type ChecklistInstance, type ChecklistInstanceStatus, type ChecklistRunSort, type UpcomingChecklist } from '../../../api/checklistInstances';
import { useStoresQuery, useAssignableUsersQuery } from '../../tickets/hook';
import { useChecklistInstanceSummaryQuery } from '../hook';
import { runCadenceLabel, formatDateTime, formatPeriodSpan, getInstanceView, isUnderReview, todayPeriodBoundIso, displayTitle } from '../checklistDisplay';
import { useViewSwap } from '@/lib/useViewSwap';
import { useTabSlide } from '@/lib/useTabSlide';
import { CARD_INSET_CLASS } from '@/components/card';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

type Tab = 'pending' | 'due' | 'overdue' | 'completed' | 'all';
type Window = 'current' | 'longer';

const TABS: readonly Tab[] = ['pending', 'due', 'overdue', 'completed', 'all'];
const PAGE_SIZE = 40;

const SERVER_STATUS: Record<Tab, ChecklistInstanceStatus | undefined> = {
  pending: 'OPEN',
  due: 'DUE',
  overdue: 'OVERDUE',
  completed: 'COMPLETED',
  all: undefined,
};

const isTab = (value: string | null): value is Tab => !!value && (TABS as readonly string[]).includes(value);

type View = 'list' | 'card' | 'board' | 'table';
const VIEW_TABS: ViewTab<View>[] = [
  { key: 'list', label: 'List', icon: LayoutList, mobileHidden: true },
  { key: 'card', label: 'Cards', icon: LayoutGrid },
  { key: 'board', label: 'Board', icon: Kanban, mobileHidden: true },
  { key: 'table', label: 'Table', icon: Table2, mobileHidden: true },
];
const VIEW_KEYS = new Set<string>(VIEW_TABS.map((t) => t.key));
const isView = (value: string | null): value is View => !!value && VIEW_KEYS.has(value);

const CARD_GRID_CLASS = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3';

const TAB_ITEMS: readonly StatusFigureItem<Tab>[] = [
  { key: 'pending', kind: 'pending', label: 'Pending', help: 'Checklists still open right now.' },
  { key: 'due', kind: 'due', label: 'Due', help: 'Checklists still inside their time.' },
  { key: 'overdue', kind: 'late', label: 'Overdue', short: 'Late', help: 'Checklists that missed their deadline.' },
  { key: 'completed', kind: 'completed', label: 'Completed', short: 'Done', help: 'Checklists that are finished.' },
  { key: 'all', kind: 'total', label: 'All', help: 'Every checklist in this period.' },
];

const SORT_OPTIONS: readonly { value: ChecklistRunSort; label: string }[] = [
  { value: 'recent', label: 'Today first' },
  { value: 'due', label: 'Due first' },
  { value: 'title', label: 'A to Z' },
];

const RowSkeleton = () => (
  <div className="flex items-center gap-3 px-4 py-3" aria-hidden="true">
    <Skeleton className="size-10 shrink-0 rounded-xl" />
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-6 w-1/2 rounded-full" />
    </div>
    <Skeleton className="h-2 w-20 shrink-0 rounded-full max-sm:hidden" />
  </div>
);

const CardSkeleton = () => (
  <div className="flex flex-col gap-3 rounded-xl border border-border p-4" aria-hidden="true">
    <div className="flex items-center gap-3">
      <Skeleton className="size-10 shrink-0 rounded-xl" />
      <Skeleton className="h-4 flex-1" />
    </div>
    <Skeleton className="h-6 w-2/3 rounded-full" />
    <Skeleton className="h-2 w-full rounded-full" />
    <Skeleton className="h-2 w-4/5 rounded-full" />
  </div>
);

const BodySkeleton = ({ view }: { view: View }) => {
  if (view === 'list') return <div className="flex flex-col divide-y divide-border/60">{Array.from({ length: 5 }, (_, i) => <RowSkeleton key={i} />)}</div>;
  if (view === 'table') return <div className="flex flex-col divide-y divide-border/60">{Array.from({ length: 5 }, (_, i) => <RowSkeleton key={i} />)}</div>;
  if (view === 'board') {
    return (
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        {[2, 1, 1].map((cards, col) => (
          <div key={col} className="flex flex-col gap-3 lg:rounded-2xl lg:border lg:border-border/60 lg:p-2.5">
            <Skeleton className="h-4 w-24" />
            {Array.from({ length: cards }, (_, i) => <CardSkeleton key={i} />)}
          </div>
        ))}
      </div>
    );
  }
  return <div className={CARD_GRID_CLASS}>{Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)}</div>;
};

export const TeamChecklists = () => {
  const { user } = useAuth();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const requested = params.get('status');
  const tab: Tab = isTab(requested) ? requested : 'pending';
  const requestedView = params.get('view');
  const layout: View = isView(requestedView) ? requestedView : 'list';
  const storeId = params.get('store') ?? '';
  const personId = params.get('person') ?? '';
  const sort = SORT_OPTIONS.find((o) => o.value === params.get('sort'))?.value ?? 'recent';
  const onlyNotStarted = params.get('started') === '0';
  const [search, setSearch] = useKeptOnBack('search', '');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [page, setPage] = useKeptOnBack('page', 1);
  const toFirstPage = useCallback(() => setPage(1), [setPage]);
  const [cadenceTab, cadence, setCadenceTab] = useCadenceTab(toFirstPage);
  const windows = TEAM_WINDOWS[cadenceTab];
  const windowKey: Window = windows.length > 1 && params.get('window') === 'longer' ? 'longer' : 'current';
  const unit = windows[windowKey === 'longer' ? 1 : 0];
  const windowOptions: readonly SlidingTabOption<Window>[] = windows.map((w, i) => ({ value: i === 0 ? 'current' : 'longer', label: WINDOW_LABEL[w] }));
  const [showFilters, setShowFilters] = useState(false);

  const changeSearch = (value: string) => { setSearch(value); setPage(1); };

  const patch = (next: Record<string, string | null>) => {
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      for (const [key, value] of Object.entries(next)) {
        if (value === null || value === '') out.delete(key);
        else out.set(key, value);
      }
      return out;
    }, { replace: true });
    setPage(1);
  };
  const { stageRef, swapView } = useViewSwap(layout, (next) => patch({ view: next === 'list' ? null : next }));
  useTabSlide(stageRef, CADENCE_TABS.findIndex((t) => t.value === cadenceTab));

  const todayBound = todayPeriodBoundIso();
  const { from, to } = cadenceRange(cadence, unit, todayBound.slice(0, 10));

  const { data: stores } = useStoresQuery();
  const { data: people } = useAssignableUsersQuery();
  const storeNames = useMemo(() => new Map((stores ?? []).map((s) => [s.id, s.name])), [stores]);
  const storeOptions = useMemo(() => (stores ?? []).filter((s) => s.isActive).map((s) => ({ value: s.id, label: s.name })), [stores]);
  const peopleNames = useMemo(() => new Map((people ?? []).map((u) => [u.id, `${u.firstName} ${u.lastName ?? ''}`.trim()])), [people]);
  const peopleOptions = useMemo(() => personOptions(people ?? []), [people]);
  const assigneesOf = useCallback((instance: ChecklistInstance) => assigneeNames(instance.assigneeIds, peopleNames), [peopleNames]);

  const storeNameOf = useCallback((instance: ChecklistInstance) => storeNames.get(instance.storeId), [storeNames]);

  const excludeOwn = user?.role === 'PC';
  const showsTimes = excludeOwn || user?.role === 'ADMIN';
  const summary = useChecklistInstanceSummaryQuery({ scope: 'visible', storeId: storeId || undefined, assigneeIds: personId ? [personId] : undefined, cadence, from, to, excludeOwn }, { keepPrevious: true });
  const s = summary.data;

  const q = debouncedSearch.trim() || undefined;
  const list = useQuery({
    queryKey: ['checklist-instances', 'team', { tab, storeId, personId, cadence, from, to, page, excludeOwn, sort, q }] as const,
    queryFn: () => checklistInstanceApi.list({ status: SERVER_STATUS[tab], storeId: storeId || undefined, assigneeId: personId || undefined, cadence, from, to, page, limit: PAGE_SIZE, excludeOwn, sort, q }),
    placeholderData: keepPreviousData,
    retry: handleQueryRetry,
    staleTime: 30_000,
  });
  const rows = list.data?.data;
  const totalPages = Math.max(1, list.data?.meta.totalPages ?? 1);

  const visible = useMemo(() => {
    if (!onlyNotStarted) return rows ?? [];
    return (rows ?? []).filter((instance) => !instance.items.some((i) => i.isDone));
  }, [rows, onlyNotStarted]);

  const filtered = !!search || onlyNotStarted || !!personId || !!storeId;
  const hiddenOnThisPage = (rows?.length ?? 0) - visible.length;

  const activeFilterCount = [storeId, personId, onlyNotStarted].filter(Boolean).length;
  const clearFilters = () => {
    setSearch('');
    patch({ store: null, person: null, started: null });
  };

  const resetOptions = () => patch({ store: null, person: null, started: null, sort: null });

  const appliedFilters: AppliedFilter[] = [];
  if (storeId) appliedFilters.push({ key: 'store', label: storeNames.get(storeId) ?? 'One store', onRemove: () => patch({ store: null }) });
  if (personId) appliedFilters.push({ key: 'person', label: peopleNames.get(personId) ?? 'One person', onRemove: () => patch({ person: null }) });
  if (onlyNotStarted) appliedFilters.push({ key: 'started', label: 'Not started', onRemove: () => patch({ started: null }) });
  if (search.trim()) appliedFilters.push({ key: 'search', label: `"${search.trim()}"`, onRemove: () => setSearch('') });

  const pickers = [
    { key: 'person', label: 'Person', all: 'Anyone', find: 'Find a person', options: peopleOptions, value: personId },
    { key: 'store', label: 'Store', all: 'All stores', find: 'Find a store', options: storeOptions, value: storeId },
  ];

  const emptyHint = windowKey === 'current' && windows.length > 1
    ? `Try ${WINDOW_LABEL[windows[1]]} to see earlier ones.`
    : `None for ${WINDOW_LABEL[unit].toLowerCase()} yet.`;

  const upcomingMatches = (row: UpcomingChecklist) =>
    (!storeId || row.storeIds.includes(storeId))
    && (!personId || row.assigneeIds.includes(personId))
    && (!q || row.name.toLowerCase().includes(q.toLowerCase()));
  const upcomingOwner = (row: UpcomingChecklist) => [
    row.storeIds.length > 2 ? `${row.storeIds.length} stores` : row.storeIds.map((id) => storeNames.get(id)).filter(Boolean).join(', '),
    assigneeNames(row.assigneeIds, peopleNames),
  ].filter(Boolean).join(' · ');

  const bodyEmpty = (list.isError && !rows) || (!list.isPending && visible.length === 0);
  const framed = layout === 'list' || layout === 'table' || bodyEmpty;

  const tabCounts: Record<Tab, number> = { pending: s?.pending ?? 0, due: s?.due ?? 0, overdue: s?.missed ?? 0, completed: s?.completed ?? 0, all: s?.total ?? 0 };
  const toggleTab = (key: Tab) => patch({ status: key === 'pending' ? null : key });

  return (
    <div className="mx-auto flex w-full max-w-(--container-width) flex-col gap-4 pt-2.5">
      <PageBackButton />
      <h1 className="sr-only">Team checklists</h1>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
        <ChecklistScopeTabs current="team" />
        <ChecklistCadenceTabs value={cadenceTab} onChange={setCadenceTab} />
      </div>

      <div className="empty:hidden [&_ul]:border [&_ul]:border-border/60"><VeryCriticalPanel /></div>

      <StatusFigureStats
        items={TAB_ITEMS}
        counts={tabCounts}
        active={tab}
        onToggle={toggleTab}
        isLoading={summary.isPending && !s}
        error={!s && summary.isError}
        onRetry={() => void summary.refetch()}
        label="Team checklist numbers"
      />

      <div className="empty:hidden [&_ul]:border [&_ul]:border-border/60"><CriticalRunsPanel /></div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          value={search}
          onChange={changeSearch}
          label="Search checklists, stores or people"
          placeholder="Search checklist, store or person"
          className="w-full flex-none sm:w-auto sm:flex-1"
        />
        {windowOptions.length > 1 ? (
          <SlidingTabs
            label="Period"
            value={windowKey}
            options={windowOptions}
            onChange={(key) => patch({ window: key === 'current' ? null : key })}
            size="sm"
            fill="phone"
            className="min-w-0 flex-1 sm:flex-none"
          />
        ) : (
          <p className="min-w-0 flex-1 px-1 t-card font-display font-semibold text-text-secondary sm:flex-none">{WINDOW_LABEL[unit]}</p>
        )}
        <div className="flex shrink-0 items-center gap-2 sm:ml-auto">
          <OptionsSheet
            isOpen={showFilters}
            setIsOpen={setShowFilters}
            activeCount={activeFilterCount}
            subtitle={`${visible.length} on this page`}
            onReset={resetOptions}
            canReset={activeFilterCount > 0 || sort !== 'recent'}
            triggerLabel="Filter and sort"
            showLabel={`Show ${countRuns(cadenceTab, visible.length)}`}
            iconOnly
          >
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
              {pickers.map((p) => (
                <div key={p.key} className="flex min-w-0 flex-col gap-1.5">
                  <span className="t-label">{p.label}</span>
                  <Combobox
                    label={p.label}
                    value={p.value}
                    onChange={(value) => patch({ [p.key]: value })}
                    options={p.options}
                    emptyOptionLabel={p.all}
                    placeholder={p.all}
                    searchPlaceholder={p.find}
                  />
                </div>
              ))}
            </div>
            <OptionSection label="Sort by">
              <ChoiceWrap>
                {SORT_OPTIONS.map((o) => (
                  <ChoiceChip key={o.value} active={sort === o.value} onClick={() => patch({ sort: o.value === 'recent' ? null : o.value })}>{o.label}</ChoiceChip>
                ))}
              </ChoiceWrap>
            </OptionSection>
            <OptionSection label="Progress">
              <ChoiceWrap>
                <ChoiceChip active={onlyNotStarted} onClick={() => patch({ started: onlyNotStarted ? null : '0' })}>Not started</ChoiceChip>
              </ChoiceWrap>
            </OptionSection>
          </OptionsSheet>
          <ViewToggle tabs={VIEW_TABS} value={layout} onChange={swapView} storageKey="view:team-checklists" />
        </div>
      </div>

      <AppliedFilters items={appliedFilters} onClearAll={clearFilters} />

      <div ref={stageRef} className="relative">
        <section aria-label="Checklists" className={cn('flex flex-col', framed ? cn(PANEL_CLASS, 'overflow-hidden') : 'gap-4')}>
          {list.isError && !rows ? (
            <div className="p-4"><InlineError message="Couldn't load the checklists." onRetry={() => void list.refetch()} /></div>
          ) : list.isPending ? (
            <BodySkeleton view={layout} />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title={hiddenOnThisPage > 0 ? `Nothing on page ${page} matches` : filtered ? 'No checklists match' : isDatedCadence(cadence) ? `No ${cadenceNoun(cadence)} here` : tab === 'pending' ? 'Nothing pending' : 'Nothing here'}
              description={hiddenOnThisPage > 0
                ? `${hiddenOnThisPage} on this page ${hiddenOnThisPage === 1 ? 'was' : 'were'} hidden by your search or the Not started filter. There ${totalPages - page === 1 ? 'is 1 more page' : `are ${totalPages - page} more pages`} to look through.`
                : filtered ? 'Try clearing a filter or the search.' : emptyHint}
              action={hiddenOnThisPage > 0 && page < totalPages
                ? { label: 'Look on the next page', onClick: () => setPage(page + 1) }
                : filtered
                  ? { label: 'Clear the search and filters', onClick: clearFilters }
                  : undefined}
            />
          ) : layout === 'table' ? (
            <ChecklistInstanceTable
              instances={visible}
              storeNameById={storeNames}
              peopleNameById={peopleNames}
              lookupsPending={!stores || !people}
            />
          ) : layout === 'card' ? (
            <div className={CARD_GRID_CLASS}>
              {visible.map((instance) => <ChecklistInstanceCard key={instance.id} instance={instance} assignees={assigneesOf(instance)} storeName={storeNames.get(instance.storeId)} />)}
            </div>
          ) : layout === 'board' ? (
            <ChecklistInstanceBoard instances={visible} assigneesOf={assigneesOf} storeNameOf={storeNameOf} />
          ) : (
            <ul className="flex flex-col divide-y divide-border/60">
              {visible.map((instance) => {
                const view = getInstanceView(instance, now);
                const reviewed = isUnderReview(instance, view);
                const store = storeNames.get(instance.storeId);
                const barTone = (standInOf(instance) && 'bg-vivid-purple') || (view.overdue && 'bg-vivid-red') || (view.chipStatus === 'completed' && 'bg-vivid-green') || 'bg-primary-600 dark:bg-primary-400';
                return (
                  <li key={instance.id} className="relative">
                    <span className={cn('absolute inset-y-2.5 left-0 w-1 rounded-r-full', barTone)} aria-hidden="true" />
                    <Link
                      to={`/checklists/${instance.id}`}
                      viewTransition
                      className="group flex min-h-16 items-center gap-3 py-3 pl-4 pr-4 outline-none transition-colors duration-150 hover:bg-surface-hover/50 focus-visible:bg-surface-hover active:bg-surface-hover sm:pl-5 sm:pr-5"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-500/10 text-primary-700 max-sm:hidden dark:text-primary-300">
                        <ClipboardList className="size-5" strokeWidth={2.25} aria-hidden="true" />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <span data-view-key={instance.id} className="line-clamp-2 leading-snug t-card font-display font-semibold text-text"><RunName name={displayTitle(instance.title)} storeName={store} /></span>
                        <span className="flex flex-wrap items-center gap-1.5">
                          {!reviewed && view.done > 0 && <IconChip icon={Clock3} tone="bg-priority-medium" label={`In progress ${view.done}/${view.total}`} />}
                          <RunStatusChips instance={instance} now={now} lateShown={false} />
                        </span>
                        <PhoneRunLine instance={instance} view={view} facts={[store, assigneeNames(instance.assigneeIds, peopleNames)]} showsSent={showsTimes && reviewed} />
                        <span className="line-clamp-2 t-meta font-medium text-text-muted max-sm:hidden">
                          {[store, assigneeNames(instance.assigneeIds, peopleNames), `${runCadenceLabel(instance)}, ${formatPeriodSpan(instance, true)}`, showsTimes && reviewed && instance.submittedAt && `Sent ${formatDateTime(instance.submittedAt)}`].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className="flex w-24 shrink-0 flex-col items-end gap-1 max-sm:hidden">
                        <span className="t-meta font-display font-bold tabular-nums text-text">{view.progress}%</span>
                        <span className="h-1.5 w-full overflow-hidden rounded-full bg-border/60" aria-hidden="true">
                          <BarFill percent={view.progress} className={barTone} />
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-text-light" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {totalPages > 1 && (
            <div className={cn('flex items-center justify-between gap-3 py-2', framed ? 'border-t border-border/60 px-4 sm:px-5' : `${CARD_INSET_CLASS} px-3`)}>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-border px-3.5 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 hover:border-border-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-default disabled:opacity-40 pointer-fine:min-h-9"
              >
                Previous
              </button>
              <span className="t-meta font-semibold tabular-nums text-text-muted">Page {page} of {totalPages}</span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-border px-3.5 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 hover:border-border-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-default disabled:opacity-40 pointer-fine:min-h-9"
              >
                Next
              </button>
            </div>
          )}
        </section>
      </div>

      {isDatedCadence(cadence) && !list.isPending && (
        <UpcomingChecklists key={cadence} scope="team" cadence={cadence} matches={upcomingMatches} describe={upcomingOwner} />
      )}
    </div>
  );
};

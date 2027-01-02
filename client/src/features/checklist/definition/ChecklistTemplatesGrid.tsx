import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { invalidateScoreCaches } from '../../../lib/queryHelpers';
import { useDebouncedValue } from '../../../lib/useDebouncedValue';
import { toast } from 'sonner';
import { useDraftsQuery } from '../../drafts/hook';
import { ClipboardList, LayoutGrid, Plus, Repeat, Table2, X } from 'lucide-react';
import { Button, SlidingTabs, Skeleton, EmptyState, InlineError, PageHeader, SearchField, AppliedFilters, type AppliedFilter, type SlidingTabOption } from '../../../components';
import { CHECKLIST_CARD_GRID } from './checklistCard';
import { UnfinishedCards, UnfinishedRows } from './UnfinishedChecklists';
import { ChecklistQuickView } from './ChecklistQuickView';
import { useConfirm } from '@/components/confirmDialog';
import { personOptions } from '../../../components/userMultiSelect/people';
import { cn } from '@/lib/utils';
import { useAuth } from '../../../context/AuthContext';
import { useChecklistDefinitionsQuery, useChecklistDefinitionsSummaryQuery, useStoresQuery, useDepartmentsQuery, useAssignableUsersQuery } from '../hook';
import { ChecklistBulkImportModal } from './bulkImport/ChecklistBulkImportModal';
import { ChecklistCreateImportModal } from './bulkImport/ChecklistCreateImportModal';
import { ExportDialog } from '../../reports';
import { plural } from '../checklistDisplay';
import { RECURRENCE_LABEL, RECURRENCE_ORDER } from '../recurrenceRegistry';
import { readOneOf, useUrlSync } from '../../../lib/useUrlSync';
import { useViewSwap } from '../../../lib/useViewSwap';
import { ChecklistFilterSheet } from './list/ChecklistFilterSheet';
import { matchingDrafts } from './list/matchingDrafts';
import { useReturnToOpened } from './listReturn';
import { normalizeTerm } from './list/searchDefinitions';
import { useInstantSearch } from './list/useInstantSearch';
import { ChecklistStatusFigures } from './list/ChecklistStatusFigures';
import { ChecklistToolsMenu } from './list/ChecklistToolsMenu';
import { NewChecklistMenu } from './list/NewChecklistMenu';
import { PERIOD_KEYS, REPEAT_KEYS, SORT_KEYS, STATUS_KEYS, STATUS_QUERY, figuresOf, isRepeatKey, periodStartIso, type ListFilters } from './list/listOptions';
import { resolveAvatarUrl } from '../../../lib/uploadsBase';
import { isPointsScored } from '../pointsScore';
import { DEFAULT_DAYS } from '../instance/useAuditHistoryFilters';
import { useAuditScores } from './useAuditScores';
import { ChecklistDefinitionRows, ChecklistDefinitionTable } from './ChecklistDefinitionViews';
import { checklistDefinitionApi, type ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { CARD_CLASS } from '@/components/card';

interface ChecklistTemplatesGridProps {
  className?: string;
}

const RECURRENCE_TABS: Array<ChecklistRecurrence | 'all'> = ['all', ...RECURRENCE_ORDER];

type DefinitionView = 'list' | 'table';
const VIEW_TABS: readonly SlidingTabOption<DefinitionView>[] = [
  { value: 'list', label: 'Cards', icon: LayoutGrid },
  { value: 'table', label: 'Table', icon: Table2 },
];
const VIEW_KEYS = VIEW_TABS.map((t) => t.value);

const FILTER_PARAMS = ['recurrence', 'store', 'department', 'user', 'period', 'group'] as const;

const BUILDER_PATH = '/admin/scheduled-checklists/builder';

/** Lets go of everything that narrows the list: the buttons on top, the filters and the search. */
const ClearFilters = ({ onClick, className }: { onClick: () => void; className?: string }) => (
  <Button variant="secondary" size="sm" onClick={onClick} aria-label="Clear all filters" className={cn('shrink-0 gap-1 border border-border bg-surface font-display font-semibold pointer-coarse:h-11', className)}>
    <X size={16} aria-hidden />
    Clear
  </Button>
);

const ChecklistCardSkeleton = () => (
  <div className={cn(CARD_CLASS, 'flex items-center gap-3 p-3 sm:flex-col sm:items-stretch')}>
    <div className="flex flex-1 flex-col gap-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
    <div className="flex items-center justify-between gap-3"><Skeleton className="hidden size-6 rounded-full sm:block" /><Skeleton className="hidden h-4 w-20 sm:block" /></div>
  </div>
);

export const ChecklistTemplatesGrid = ({ className = '' }: ChecklistTemplatesGridProps) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const canManage = user?.role === 'ADMIN' || user?.role === 'PC';
  const [showExport, setShowExport] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [showCreateImport, setShowCreateImport] = useState(false);
  const [createImportFile, setCreateImportFile] = useState<File | null>(null);
  const { data: checklistDrafts } = useDraftsQuery('CHECKLIST', canManage);
  const recurrenceParam = searchParams.get('recurrence')?.toLowerCase();
  const recurrence = RECURRENCE_TABS.find((r) => r.toLowerCase() === recurrenceParam) ?? 'all';
  const status = readOneOf(searchParams, 'status', STATUS_KEYS) ?? 'all';
  const storeId = searchParams.get('store') ?? '';
  const departmentId = searchParams.get('department') ?? '';
  const assigneeId = searchParams.get('user') ?? '';
  const view = readOneOf(searchParams, 'view', VIEW_KEYS) ?? 'list';
  const period = readOneOf(searchParams, 'period', PERIOD_KEYS) ?? 'all';
  const groupByStore = searchParams.get('group') === 'store';
  const sort = readOneOf(searchParams, 'sort', SORT_KEYS) ?? 'name';

  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const debouncedSearch = useDebouncedValue(search, 200);
  // Kept in the address, so coming back from a checklist finds the same list.
  useUrlSync({ q: debouncedSearch });
  const isFiltered = recurrence !== 'all' || status !== 'all' || period !== 'all' || !!storeId || !!departmentId || !!assigneeId || !!search.trim();
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const { data: stores } = useStoresQuery();
  const { data: departments } = useDepartmentsQuery();
  const { data: people } = useAssignableUsersQuery();
  const storeOptions = useMemo(() => (stores ?? []).filter((s) => s.isActive).map((s) => ({ value: s.id, label: s.name })), [stores]);
  const departmentOptions = useMemo(() => (departments ?? []).filter((d) => d.isActive).map((d) => ({ value: d.id, label: d.name })), [departments]);
  const peopleOptions = useMemo(() => personOptions(people ?? []), [people]);
  const storeNames = useMemo(() => new Map(storeOptions.map((o) => [o.value, o.label])), [storeOptions]);
  const departmentNames = useMemo(() => new Map(departmentOptions.map((o) => [o.value, o.label])), [departmentOptions]);
  const peopleNames = useMemo(() => new Map(peopleOptions.map((o) => [o.value, o.label])), [peopleOptions]);
  const peopleFaces = useMemo(
    () => new Map((people ?? []).map((u) => [u.id, { name: `${u.firstName} ${u.lastName ?? ''}`.trim(), src: resolveAvatarUrl(u.avatarUrl) }])),
    [people],
  );

  const createdFrom = useMemo(() => periodStartIso(period), [period]);

  const filterScope = {
    ...(storeId ? { storeId } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(assigneeId ? { assigneeId } : {}),
    ...(createdFrom ? { createdFrom } : {}),
  };
  const scope = { ...filterScope, ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}) };

  const { data, isPending, isError, isPlaceholderData, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useChecklistDefinitionsQuery({
    ...scope,
    ...(recurrence === 'all' ? {} : { recurrence }),
    ...STATUS_QUERY[status],
    ...(sort === 'name' ? {} : { sort }),
  });
  // The box updates at once; the cards follow as soon as there is room to draw them.
  const typed = useDeferredValue(search);
  const term = normalizeTerm(typed);
  const instant = useInstantSearch({ search: typed, status, recurrence, sort, scope: filterScope, storeNames, peopleNames });
  const isAnswered = !isPending && !isPlaceholderData && typed.trim() === debouncedSearch.trim();
  const preview = isAnswered ? null : instant.result;
  const loaded = useMemo(() => data?.pages.flatMap((p) => p.data) ?? [], [data]);
  const definitions = preview?.rows ?? loaded;
  const total = preview?.total ?? data?.pages[0]?.meta?.total ?? definitions.length;
  const isRefreshing = !isAnswered && !preview;
  const isLoadingList = isPending && !preview;
  const [quick, setQuick] = useState<{ id: string; tab: 'scores' | 'edit' } | null>(null);
  const openEditor = useCallback((id: string) => setQuick({ id, tab: 'edit' }), []);
  const auditScores = useAuditScores(storeId, status === 'audit' || definitions.some(isPointsScored));
  const quickDefinition = useMemo(() => (quick ? definitions.find((d) => d.id === quick.id) ?? null : null), [definitions, quick]);
  const filters: ListFilters = { recurrence, store: storeId, department: departmentId, user: assigneeId, period, sort, group: groupByStore };
  const activeFilterCount = [period !== 'all', recurrence !== 'all', groupByStore, storeId, departmentId, assigneeId].filter(Boolean).length;

  const { data: summary, isPending: countsPending, isError: countsFailed, isPlaceholderData: countsAreOld, refetch: refetchCounts } = useChecklistDefinitionsSummaryQuery(scope);

  const instantFigures = isAnswered && !countsAreOld ? null : instant.result;
  const savedFigures = useMemo(() => figuresOf(summary, status, recurrence), [summary, status, recurrence]);
  // Checklists this person started and saved with Save draft. They are not in the list yet, so Draft adds them.
  const anyUnfinished = useMemo(
    () => matchingDrafts(checklistDrafts ?? [], { search: typed, storeId, departmentId, assigneeId, createdFrom }, { storeNames, peopleNames }),
    [checklistDrafts, typed, storeId, departmentId, assigneeId, createdFrom, storeNames, peopleNames],
  );
  const unfinished = useMemo(() => (recurrence === 'all' ? anyUnfinished : matchingDrafts(anyUnfinished, { recurrence })), [anyUnfinished, recurrence]);
  const figures = instantFigures ?? savedFigures;
  const statusCounts = { ...figures.counts, draft: figures.counts.draft + unfinished.length };
  const repeatCounts = status !== 'draft' ? figures.repeats : Object.fromEntries(
    REPEAT_KEYS.map((key) => [key, (figures.repeats[key] ?? 0) + matchingDrafts(anyUnfinished, { recurrence: key }).length]),
  );
  const showUnfinished = status === 'draft' && unfinished.length > 0 && !selectMode;
  const openDraft = (id: string) => navigate(`${BUILDER_PATH}?draft=${id}`, { viewTransition: true });
  const hasRows = definitions.length > 0 || showUnfinished;
  const unfinishedCards = showUnfinished ? <UnfinishedCards drafts={unfinished} storeNames={storeNames} onOpen={openDraft} /> : null;

  const storeSections = useMemo(() => {
    if (!groupByStore) return null;
    const byStore = new Map<string, typeof definitions>();
    const noStore: typeof definitions = [];
    for (const d of definitions) {
      if (!d.storeIds.length) { noStore.push(d); continue; }
      for (const sid of d.storeIds) byStore.set(sid, [...(byStore.get(sid) ?? []), d]);
    }
    const sections = [...byStore.entries()]
      .map(([id, defs]) => ({ id, name: storeNames.get(id) ?? 'Unknown store', defs }))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (noStore.length) sections.push({ id: 'none', name: 'No store yet', defs: noStore });
    return sections;
  }, [groupByStore, definitions, storeNames]);

  const selection = useMemo(() => {
    const loaded = new Set(definitions.map((d) => d.id));
    return new Set([...selectedIds].filter((id) => loaded.has(id)));
  }, [definitions, selectedIds]);

  const setFilter = (key: 'recurrence' | 'status' | 'view' | 'store' | 'department' | 'user' | 'period' | 'group' | 'sort', value: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      const isDefault = value === 'all' || value === '' || (key === 'view' && value === 'list') || (key === 'sort' && value === 'name');
      if (isDefault) next.delete(key); else next.set(key, value);
      return next;
    }, { replace: true });
    if (key !== 'view' && key !== 'group') setSelectedIds(new Set());
  };
  const { stageRef, swapView } = useViewSwap(view, (next) => setFilter('view', next));
  useReturnToOpened(stageRef, !isLoadingList && hasRows);
  const changeFilter = <K extends keyof ListFilters>(key: K, value: ListFilters[K]) => {
    if (key === 'group') setFilter('group', value ? 'store' : '');
    else setFilter(key, key === 'recurrence' ? String(value).toLowerCase() : String(value));
  };
  const dropParams = (keys: readonly string[]) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const key of keys) next.delete(key);
      return next;
    }, { replace: true });
    setSelectedIds(new Set());
  };
  const resetSheet = () => dropParams([...FILTER_PARAMS, 'sort']);
  const clearFilters = () => {
    setSearch('');
    dropParams([...FILTER_PARAMS, 'status', 'q']);
  };
  // Filters are let go, so every draft is there.
  const showAllDrafts = () => {
    setSearch('');
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const key of [...FILTER_PARAMS, 'q']) next.delete(key);
      next.set('status', 'draft');
      return next;
    }, { replace: true });
    setSelectedIds(new Set());
  };

  // A search alone is cleared in its own box.
  const canClear = status !== 'all' || activeFilterCount > 0;
  const appliedFilters: AppliedFilter[] = [];
  if (period !== 'all') appliedFilters.push({ key: 'period', label: `Made this ${period}`, onRemove: () => setFilter('period', 'all') });
  // One with a button on top already shows there that it is on.
  if (recurrence !== 'all' && !isRepeatKey(recurrence)) appliedFilters.push({ key: 'recurrence', label: RECURRENCE_LABEL[recurrence], onRemove: () => setFilter('recurrence', 'all') });
  if (groupByStore) appliedFilters.push({ key: 'group', label: 'Grouped by store', onRemove: () => setFilter('group', '') });
  if (storeId) appliedFilters.push({ key: 'store', label: storeNames.get(storeId) ?? 'One store', onRemove: () => setFilter('store', '') });
  if (departmentId) appliedFilters.push({ key: 'department', label: departmentNames.get(departmentId) ?? 'One department', onRemove: () => setFilter('department', '') });
  if (assigneeId) appliedFilters.push({ key: 'user', label: peopleNames.get(assigneeId) ?? 'One person', onRemove: () => setFilter('user', '') });

  const exitSelectMode = useCallback(() => { setSelectMode(false); setSelectedIds(new Set()); }, []);
  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);
  const allLoadedSelected = definitions.length > 0 && definitions.every((d) => selection.has(d.id));
  const toggleSelectAll = () => setSelectedIds(allLoadedSelected ? new Set() : new Set(definitions.map((d) => d.id)));

  const handleBulkDelete = async () => {
    const ids = [...selection];
    if (!ids.length) return;
    const ok = await confirm({
      title: `Delete ${plural(ids.length, 'checklist')}?`,
      description: `${ids.length === 1 ? 'This checklist and every run tied to it' : 'These checklists and every run tied to them'} will be gone from the whole app.`,
      confirmLabel: `Yes, delete ${ids.length === 1 ? 'it' : 'all'}`,
      cancelLabel: 'Cancel',
      variant: 'danger',
    });
    if (!ok) return;

    setIsBulkDeleting(true);
    const results = await Promise.allSettled(ids.map((id) => checklistDefinitionApi.remove(id)));
    setIsBulkDeleting(false);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['checklist-definitions'] }),
      queryClient.invalidateQueries({ queryKey: ['checklist-instances'] }),
      queryClient.invalidateQueries({ queryKey: ['analytics'] }),
      invalidateScoreCaches(queryClient),
    ]);

    const failedIds = ids.filter((_, i) => results[i].status === 'rejected');
    const succeeded = ids.length - failedIds.length;
    if (succeeded) toast.success(`Deleted ${plural(succeeded, 'checklist')}`);
    if (failedIds.length) {
      toast.error(`Couldn't delete ${plural(failedIds.length, 'checklist')}. They stay selected so you can try again.`);
      setSelectedIds(new Set(failedIds));
    } else {
      exitSelectMode();
    }
  };

  const selectActions = (
    <div className="col-span-3 grid grid-cols-3 gap-2 sm:col-auto sm:ml-auto sm:flex sm:items-center">
      <Button size="sm" variant="secondary" className="border border-border bg-surface pointer-coarse:h-11" onClick={toggleSelectAll}>
        {allLoadedSelected ? 'Clear' : hasNextPage ? 'Select loaded' : 'Select all'}
      </Button>
      <Button size="sm" variant="danger" className="pointer-coarse:h-11" onClick={handleBulkDelete} isLoading={isBulkDeleting} disabled={!selection.size}>
        Delete{selection.size > 0 ? ` (${selection.size})` : ''}
      </Button>
      <Button size="sm" variant="secondary" className="border border-border bg-surface pointer-coarse:h-11" onClick={exitSelectMode}>
        Cancel
      </Button>
    </div>
  );

  return (
    <div className={cn('flex flex-col gap-4 w-full', className)}>
      <PageHeader
        icon={Repeat}
        title="Recurring checklists"
      />

      <ChecklistStatusFigures
        counts={statusCounts}
        isLoading={countsPending && !instantFigures}
        isError={countsFailed}
        onRetry={() => void refetchCounts()}
        active={status}
        onChange={(key) => setFilter('status', key)}
        repeats={repeatCounts}
        repeat={recurrence}
        onRepeat={(key) => changeFilter('recurrence', key)}
      />

      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 sm:flex sm:flex-wrap">
        <SearchField
          value={search}
          onChange={setSearch}
          onFocus={instant.warmUp}
          label="Search checklists by name, store or person"
          placeholder="Name, store or person"
          className="min-w-0 sm:max-w-none sm:flex-1 sm:basis-[calc(100%-9rem)] lg:max-w-md lg:basis-56 [&_input]:bg-surface [&_input]:text-ellipsis"
        />
        <ChecklistFilterSheet
          filters={filters}
          onChange={changeFilter}
          onReset={resetSheet}
          activeCount={activeFilterCount}
          total={total}
          stores={storeOptions}
          departments={departmentOptions}
          people={peopleOptions}
        />
        {canClear && <ClearFilters onClick={clearFilters} className="max-xl:hidden" />}
        {selectMode ? selectActions : (
          <>
            <div className="hidden shrink-0 sm:mr-auto sm:block lg:ml-auto lg:mr-0">
              <SlidingTabs label="View" value={view} options={VIEW_TABS} onChange={swapView} size="sm" />
            </div>
            {canManage && (
              <>
                <ChecklistToolsMenu
                  onAssign={() => setShowBulkImport(true)}
                  onExport={() => setShowExport(true)}
                  onSelect={definitions.length > 0 ? () => setSelectMode(true) : undefined}
                />
                <NewChecklistMenu
                  onBlank={() => navigate(BUILDER_PATH, { viewTransition: true })}
                  onUniformAudit={() => navigate(`${BUILDER_PATH}?ready=uniform`, { viewTransition: true })}
                  onFromSheet={() => setShowCreateImport(true)}
                  onContinue={showAllDrafts}
                  unfinished={checklistDrafts?.length ?? 0}
                />
              </>
            )}
          </>
        )}
      </div>

      {/* With only a search, the figures on top already show the count, so this row stays away and the cards never move. */}
      <p className="sr-only" aria-live="polite">{isAnswered && !isError && !!typed.trim() ? `${plural(total, 'checklist')} found` : ''}</p>
      {canClear && (
        <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2', appliedFilters.length === 0 && 'xl:hidden')}>
          <p className="t-meta font-display font-semibold tabular-nums text-text-secondary">{isRefreshing ? 'Searching' : plural(total, 'checklist')}</p>
          <ClearFilters onClick={clearFilters} className="max-sm:ml-auto sm:order-last xl:hidden" />
          {appliedFilters.length > 0 && <div className="min-w-0 max-sm:w-full"><AppliedFilters items={appliedFilters} /></div>}
        </div>
      )}

      {status === 'audit' && definitions.length > 0 && (
        <p className="t-meta text-text-muted">
          {view === 'table' ? <span className="max-sm:hidden">Scores from the last {DEFAULT_DAYS} days. </span> : null}<span className={view === 'table' ? 'sm:hidden' : undefined}>Open an audit to see its scores. </span><Link to="/checklists/audit-history" viewTransition className="font-semibold text-primary-700 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:text-primary-300">Audit history</Link> has every date.
        </p>
      )}

      {isError && (
        <InlineError message="We couldn't load your checklists. Check your connection and try again." onRetry={() => refetch()} />
      )}

      <div ref={stageRef} className="relative flex flex-col gap-4 empty:hidden">
        {isLoadingList && (
          <div className={CHECKLIST_CARD_GRID} aria-busy="true">
            {Array.from({ length: 20 }).map((_, i) => (
              <ChecklistCardSkeleton key={i} />
            ))}
          </div>
        )}

        {!isLoadingList && !isError && definitions.length === 0 && !showUnfinished && (
          isFiltered ? (
            <EmptyState
              icon={ClipboardList}
              title={`No ${status === 'all' || status === 'audit' ? '' : `${status} `}${recurrence === 'all' ? '' : `${RECURRENCE_LABEL[recurrence].toLowerCase()} `}${status === 'audit' ? 'audits' : 'checklists'}`}
              description="Try another tab, or clear the filters."
              action={{ label: 'Clear filters', onClick: clearFilters }}
            />
          ) : (
            <EmptyState
              icon={ClipboardList}
              title="No checklists yet"
              description={
                canManage
                  ? 'Make one for anything your stores repeat, like opening up or a safety round.'
                  : 'They show here once an admin makes one.'
              }
              action={canManage ? { label: 'New checklist', icon: Plus, onClick: () => navigate(BUILDER_PATH, { viewTransition: true }) } : undefined}
            />
          )
        )}

        {hasRows && view === 'table' && (
          <div className="hidden sm:block" aria-busy={isRefreshing}>
            <ChecklistDefinitionTable people={peopleFaces} term={term} auditScores={auditScores} auditsOnly={status === 'audit'} lead={showUnfinished && <UnfinishedRows drafts={unfinished} storeNames={storeNames} onOpen={openDraft} />} definitions={definitions} storeNames={storeNames} selectionMode={selectMode} selection={selection} onToggleSelected={toggleSelected} onOpen={openEditor} />
          </div>
        )}

        {hasRows && (view === 'list' || view === 'table') && (
          <div className={cn('flex flex-col gap-5', view === 'table' && 'sm:hidden')} aria-busy={isRefreshing}>
            {storeSections ? (<>
              {unfinishedCards && (
                <div className="flex flex-col gap-2">
                  <h3 data-view-part="" className="px-1 t-card font-display font-bold text-text">Not finished yet</h3>
                  <ul className={CHECKLIST_CARD_GRID}>{unfinishedCards}</ul>
                </div>
              )}
              {storeSections.map((section) => (
                <div key={section.id} className="flex flex-col gap-2">
                  <div data-view-part="" className="flex items-baseline gap-2 px-1">
                    <h3 className="t-card font-display font-bold text-text">{section.name}</h3>
                    <span className="t-meta font-display text-text-muted">{plural(section.defs.length, 'checklist')}</span>
                  </div>
                  <ChecklistDefinitionRows definitions={section.defs} people={peopleFaces} term={term} storeNames={storeNames} selectionMode={selectMode} selection={selection} onToggleSelected={toggleSelected} onOpen={openEditor} />
                </div>
              ))}
            </>) : (
              <ChecklistDefinitionRows lead={unfinishedCards} definitions={definitions} people={peopleFaces} term={term} storeNames={storeNames} selectionMode={selectMode} selection={selection} onToggleSelected={toggleSelected} onOpen={openEditor} />
            )}
          </div>
        )}
      </div>

      {!preview && !isPending && !isError && hasNextPage && (
        <Button
          variant="outline"
          size="sm"
          className="self-center pointer-coarse:h-11"
          onClick={() => fetchNextPage()}
          isLoading={isFetchingNextPage}
        >
          {isFetchingNextPage ? 'Loading' : `Show more (${total - definitions.length} left)`}
        </Button>
      )}

      <ChecklistQuickView definition={quickDefinition} auditScores={quickDefinition ? auditScores?.get(quickDefinition.id) : undefined} initialTab={quick?.tab} onClose={() => setQuick(null)} />

      {showExport && (
        <ExportDialog
          reportModule="checklists"
          title="Export checklists"
          description="Every run in the dates you pick, with how much was done."
          onClose={() => setShowExport(false)}
        />
      )}

      <ChecklistBulkImportModal
        open={showBulkImport}
        onClose={() => setShowBulkImport(false)}
        onCreateInstead={(file) => { setCreateImportFile(file); setShowCreateImport(true); }}
      />
      <ChecklistCreateImportModal
        open={showCreateImport}
        initialFile={createImportFile}
        onClose={() => { setShowCreateImport(false); setCreateImportFile(null); }}
      />
    </div>
  );
};

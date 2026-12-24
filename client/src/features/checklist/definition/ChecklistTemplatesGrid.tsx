import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { invalidateScoreCaches } from '../../../lib/queryHelpers';
import { useDebouncedValue } from '../../../lib/useDebouncedValue';
import { toast } from 'sonner';
import { DraftsDialog } from '../../drafts/DraftsDialog';
import { useDraftsQuery } from '../../drafts/hook';
import { ClipboardList, LayoutGrid, Plus, Repeat, Table2 } from 'lucide-react';
import { Button, SlidingTabs, Skeleton, EmptyState, InlineError, PageHeader, SearchField, AppliedFilters, type AppliedFilter, type SlidingTabOption } from '../../../components';
import { ChecklistQuickView } from './ChecklistQuickView';
import { useConfirm } from '@/components/confirmDialog';
import { cn } from '@/lib/utils';
import { useAuth } from '../../../context/AuthContext';
import { useChecklistDefinitionsQuery, useChecklistDefinitionsSummaryQuery, useStoresQuery, useDepartmentsQuery, useAssignableUsersQuery } from '../hook';
import { ChecklistBulkImportModal } from './bulkImport/ChecklistBulkImportModal';
import { ChecklistCreateImportModal } from './bulkImport/ChecklistCreateImportModal';
import { ExportDialog } from '../../reports';
import { plural } from '../checklistDisplay';
import { RECURRENCE_LABEL, RECURRENCE_ORDER } from '../recurrenceRegistry';
import { readOneOf, useUrlSync } from '../../../lib/useUrlSync';
import { ChecklistFilterSheet } from './list/ChecklistFilterSheet';
import { useInstantSearch } from './list/useInstantSearch';
import { ChecklistStatusFigures } from './list/ChecklistStatusFigures';
import { ChecklistToolsMenu } from './list/ChecklistToolsMenu';
import { NewChecklistMenu } from './list/NewChecklistMenu';
import { PERIOD_KEYS, SORT_KEYS, STATUS_KEYS, STATUS_QUERY, periodStartIso, type ListFilters, type StatusFilter } from './list/listOptions';
import { resolveAvatarUrl } from '../../../lib/uploadsBase';
import { ChecklistDefinitionRows, ChecklistDefinitionTable } from './ChecklistDefinitionViews';
import { checklistDefinitionApi, type ChecklistRecurrence } from '../../../api/checklistDefinitions';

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

const ChecklistCardSkeleton = () => (
  <div className="flex items-center gap-3 rounded-2xl border border-border/70 bg-surface p-3 sm:flex-col sm:items-stretch sm:p-4">
    <div className="flex flex-1 flex-col gap-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
    <div className="flex items-center justify-between gap-3"><Skeleton className="hidden size-8 rounded-full sm:block" /><Skeleton className="size-11 rounded-full sm:size-12" /></div>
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
  const [showDrafts, setShowDrafts] = useState(false);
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
  const peopleOptions = useMemo(() => (people ?? []).map((u) => ({ value: u.id, label: `${u.firstName} ${u.lastName ?? ''}`.trim() })), [people]);
  const storeNames = useMemo(() => new Map(storeOptions.map((o) => [o.value, o.label])), [storeOptions]);
  const departmentNames = useMemo(() => new Map(departmentOptions.map((o) => [o.value, o.label])), [departmentOptions]);
  const peopleNames = useMemo(() => new Map(peopleOptions.map((o) => [o.value, o.label])), [peopleOptions]);
  const peopleFaces = useMemo(
    () => new Map((people ?? []).map((u) => [u.id, { name: `${u.firstName} ${u.lastName ?? ''}`.trim(), src: resolveAvatarUrl(u.avatarUrl) }])),
    [people],
  );

  const createdFrom = useMemo(() => periodStartIso(period), [period]);

  const filterScope = {
    ...(recurrence === 'all' ? {} : { recurrence }),
    ...(storeId ? { storeId } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(assigneeId ? { assigneeId } : {}),
    ...(createdFrom ? { createdFrom } : {}),
  };
  const scope = { ...filterScope, ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}) };
  const { data, isPending, isError, isPlaceholderData, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useChecklistDefinitionsQuery({
    ...scope,
    ...STATUS_QUERY[status],
    ...(sort === 'name' ? {} : { sort }),
  });
  // The box updates at once; the cards follow as soon as there is room to draw them.
  const typed = useDeferredValue(search);
  const instant = useInstantSearch({ search: typed, status, sort, scope: filterScope, storeNames, peopleNames });
  const isAnswered = !isPending && !isPlaceholderData && typed.trim() === debouncedSearch.trim();
  const preview = isAnswered ? null : instant.result;
  const loaded = useMemo(() => data?.pages.flatMap((p) => p.data) ?? [], [data]);
  const definitions = preview?.rows ?? loaded;
  const total = preview?.total ?? data?.pages[0]?.meta?.total ?? definitions.length;
  const isRefreshing = !isAnswered && !preview;
  const isLoadingList = isPending && !preview;
  const [quick, setQuick] = useState<{ id: string; tab: 'scores' | 'edit' } | null>(null);
  const openEditor = useCallback((id: string) => setQuick({ id, tab: 'edit' }), []);
  const quickDefinition = useMemo(() => (quick ? definitions.find((d) => d.id === quick.id) ?? null : null), [definitions, quick]);
  const filters: ListFilters = { recurrence, store: storeId, department: departmentId, user: assigneeId, period, sort, group: groupByStore };
  const activeFilterCount = [period !== 'all', recurrence !== 'all', groupByStore, storeId, departmentId, assigneeId].filter(Boolean).length;

  const { data: statusSummary, isPending: countsPending, isError: countsFailed, isPlaceholderData: countsAreOld, refetch: refetchCounts } = useChecklistDefinitionsSummaryQuery(scope);

  const instantCounts = isAnswered && !countsAreOld ? null : instant.result?.counts;
  const statusCounts = useMemo<Record<StatusFilter, number>>(() => instantCounts ?? ({
    all: statusSummary?.total ?? 0,
    active: statusSummary?.active ?? 0,
    draft: statusSummary?.draft ?? 0,
    paused: statusSummary?.paused ?? 0,
  }), [instantCounts, statusSummary]);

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

  const appliedFilters: AppliedFilter[] = [];
  if (period !== 'all') appliedFilters.push({ key: 'period', label: `Made this ${period}`, onRemove: () => setFilter('period', 'all') });
  if (recurrence !== 'all') appliedFilters.push({ key: 'recurrence', label: RECURRENCE_LABEL[recurrence], onRemove: () => setFilter('recurrence', 'all') });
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
        title="Recurring Checklists"
      />

      <ChecklistStatusFigures
        counts={statusCounts}
        isLoading={countsPending && !instantCounts}
        isError={countsFailed}
        onRetry={() => void refetchCounts()}
        active={status}
        onChange={(key) => setFilter('status', key)}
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
        {selectMode ? selectActions : (
          <>
            <div className="hidden shrink-0 sm:mr-auto sm:block lg:ml-auto lg:mr-0">
              <SlidingTabs label="View" value={view} options={VIEW_TABS} onChange={(next) => setFilter('view', next)} size="sm" />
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
                  onFromSheet={() => setShowCreateImport(true)}
                  onContinue={() => setShowDrafts(true)}
                  unfinished={checklistDrafts?.length ?? 0}
                />
              </>
            )}
          </>
        )}
      </div>

      {/* With only a search, the figures on top already show the count, so this row stays away and the cards never move. */}
      <p className="sr-only" aria-live="polite">{isAnswered && !isError && !!typed.trim() ? `${plural(total, 'checklist')} found` : ''}</p>
      {appliedFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="t-meta font-display font-semibold tabular-nums text-text-secondary">{isRefreshing ? 'Searching' : plural(total, 'checklist')}</p>
          <AppliedFilters items={appliedFilters} onClearAll={clearFilters} />
        </div>
      )}

      {isError && (
        <InlineError message="We couldn't load your checklists. Check your connection and try again." onRetry={() => refetch()} />
      )}

      {isLoadingList && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <ChecklistCardSkeleton key={i} />
          ))}
        </div>
      )}

      {!isLoadingList && !isError && definitions.length === 0 && (
        isFiltered ? (
          <EmptyState
            icon={ClipboardList}
            title={`No ${status === 'all' ? '' : `${status} `}${recurrence === 'all' ? '' : `${RECURRENCE_LABEL[recurrence].toLowerCase()} `}checklists`}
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

      {definitions.length > 0 && view === 'table' && (
        <div className="hidden sm:block" aria-busy={isRefreshing}>
          <ChecklistDefinitionTable definitions={definitions} storeNames={storeNames} selectionMode={selectMode} selection={selection} onToggleSelected={toggleSelected} onOpen={openEditor} />
        </div>
      )}

      {definitions.length > 0 && (view === 'list' || view === 'table') && (
        <div className={cn('flex flex-col gap-5', view === 'table' && 'sm:hidden')} aria-busy={isRefreshing}>
          {storeSections ? (
            storeSections.map((section) => (
              <div key={section.id} className="flex flex-col gap-2">
                <div className="flex items-baseline gap-2 px-1">
                  <h3 className="t-card font-display font-bold text-text">{section.name}</h3>
                  <span className="t-meta font-display text-text-muted">{plural(section.defs.length, 'checklist')}</span>
                </div>
                <ChecklistDefinitionRows definitions={section.defs} people={peopleFaces} storeNames={storeNames} selectionMode={selectMode} selection={selection} onToggleSelected={toggleSelected} onOpen={openEditor} />
              </div>
            ))
          ) : (
            <ChecklistDefinitionRows definitions={definitions} people={peopleFaces} storeNames={storeNames} selectionMode={selectMode} selection={selection} onToggleSelected={toggleSelected} onOpen={openEditor} />
          )}
        </div>
      )}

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

      <ChecklistQuickView definition={quickDefinition} initialTab={quick?.tab} onClose={() => setQuick(null)} />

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
      <DraftsDialog kind="CHECKLIST" open={showDrafts} onClose={() => setShowDrafts(false)} onOpenDraft={(d) => { setShowDrafts(false); navigate(`${BUILDER_PATH}?draft=${d.id}`); }} />
    </div>
  );
};

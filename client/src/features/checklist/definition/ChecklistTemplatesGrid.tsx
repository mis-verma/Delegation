import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { invalidateScoreCaches } from '../../../lib/queryHelpers';
import { useDebouncedValue } from '../../../lib/useDebouncedValue';
import { toast } from 'sonner';
import { DraftsDialog } from '../../drafts/DraftsDialog';
import { useDraftsQuery } from '../../drafts/hook';
import { ChevronDown, ChevronRight, ClipboardList, Download, FilePen, FileSpreadsheet, ListChecks, Plus, Repeat, UserPlus, Wrench, type LucideIcon } from 'lucide-react';
import { Button, Fab, Modal, SlidingTabs, ToggleChip, Skeleton, EmptyState, InlineError, PageHeader, ENTITY_CARD_CLASS, SearchField, AppliedFilters, type AppliedFilter, type SlidingTabOption } from '../../../components';
import { ChoiceChip, ChoiceClear, ChoiceWrap, OptionSection, OptionsSheet } from '../../../components/optionsSheet';
import { ChecklistStatusTabs, type StatusTab } from './ChecklistStatusTabs';
import { ChecklistQuickView } from './ChecklistQuickView';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useConfirm } from '@/components/confirmDialog';
import { cn } from '@/lib/utils';
import { useAuth } from '../../../context/AuthContext';
import { useChecklistDefinitionsQuery, useChecklistDefinitionsSummaryQuery, useStoresQuery, useDepartmentsQuery, useAssignableUsersQuery } from '../hook';
import { ChecklistBulkImportModal } from './bulkImport/ChecklistBulkImportModal';
import { ChecklistCreateImportModal } from './bulkImport/ChecklistCreateImportModal';
import { ExportDialog } from '../../reports';
import { plural } from '../checklistDisplay';
import { RECURRENCE_LABEL, RECURRENCE_ORDER } from '../recurrenceRegistry';
import { readOneOf } from '../../../lib/useUrlSync';
import { resolveAvatarUrl } from '../../../lib/uploadsBase';
import { ChecklistDefinitionRows, ChecklistDefinitionTable } from './ChecklistDefinitionViews';
import { checklistDefinitionApi, type ChecklistRecurrence, type DefinitionSort } from '../../../api/checklistDefinitions';

interface ChecklistTemplatesGridProps {
  className?: string;
}

const RECURRENCE_TABS: Array<ChecklistRecurrence | 'all'> = ['all', ...RECURRENCE_ORDER];

const PERIOD_TABS: readonly SlidingTabOption<Period>[] = [
  { value: 'all', label: 'All' },
  { value: 'year', label: 'Year' },
];

const RECURRENCE_SHORT: Partial<Record<ChecklistRecurrence, string>> = {
  QUARTERLY: 'Qtr',
  TWICE_WEEKLY: '2×/wk',
  TWICE_MONTHLY: '2×/mo',
  ONE_TIME: 'Once',
};

const SORT_OPTIONS: { value: DefinitionSort; label: string }[] = [
  { value: 'name', label: 'A–Z' },
  { value: 'name-desc', label: 'Z–A' },
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
];

type DefinitionView = 'list' | 'table';
const VIEW_TABS: readonly SlidingTabOption<DefinitionView>[] = [
  { value: 'list', label: 'List' },
  { value: 'table', label: 'Table' },
];
const VIEW_KEYS = VIEW_TABS.map((t) => t.value);
const SORT_KEYS = SORT_OPTIONS.map((o) => o.value);

type StatusFilter = 'all' | 'active' | 'draft' | 'paused';

const STATUS_KEYS: readonly StatusFilter[] = ['all', 'active', 'draft', 'paused'];

const STATUS_QUERY: Record<StatusFilter, { isActive?: boolean; draft?: boolean }> = {
  all: {},
  active: { isActive: true },
  draft: { isActive: false, draft: true },
  paused: { isActive: false, draft: false },
};

const STATUS_TABS: readonly StatusTab<StatusFilter>[] = [
  { key: 'all', label: 'All', help: 'Every checklist' },
  { key: 'active', label: 'Active', help: 'Running on its schedule' },
  { key: 'draft', label: 'Draft', help: 'Saved, nobody assigned yet' },
  { key: 'paused', label: 'Paused', help: 'Switched off for now' },
];

type ToolKey = 'create' | 'assign' | 'drafts' | 'select' | 'export';
interface ToolItem { key: ToolKey; label: string; hint: string; icon: LucideIcon }

/** Tools, grouped by intent: a dropdown from `sm` up, a bottom sheet on phones. */
const TOOL_GROUPS: readonly { label: string; items: readonly ToolItem[] }[] = [
  { label: 'From a sheet', items: [
    { key: 'create', label: 'Create checklists', hint: 'One row per question', icon: FileSpreadsheet },
    { key: 'assign', label: 'Assign people and stores', hint: 'To checklists you already have', icon: UserPlus },
  ] },
  { label: 'Manage', items: [
    { key: 'drafts', label: 'Drafts', hint: 'Saved, not sent yet', icon: FilePen },
    { key: 'select', label: 'Select to delete', hint: 'Pick several, delete at once', icon: ListChecks },
  ] },
  { label: 'Share', items: [
    { key: 'export', label: 'Export', hint: 'Excel, PDF or CSV', icon: Download },
  ] },
];

const ToolIcon = ({ icon: Icon, large = false }: { icon: LucideIcon; large?: boolean }) => (
  <span className={cn('flex shrink-0 items-center justify-center rounded-lg bg-primary-500/10 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300', large ? 'size-10 rounded-xl' : 'size-8')} aria-hidden="true">
    <Icon size={large ? 18 : 15} strokeWidth={2.1} />
  </span>
);

type Period = 'all' | 'week' | 'month' | 'year';
const PERIOD_OPTIONS: readonly SlidingTabOption<Period>[] = [
  { value: 'all', label: 'All', shortLabel: 'All' },
  { value: 'week', label: 'Week', shortLabel: 'Week' },
  { value: 'month', label: 'Month', shortLabel: 'Month' },
  { value: 'year', label: 'Year', shortLabel: 'Year' },
];

const PERIOD_KEYS = PERIOD_OPTIONS.map((o) => o.value);

const PERIOD_START: Record<Period, ((now: Date) => Date) | null> = {
  all: null,
  week: (now) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)),
  month: (now) => new Date(now.getFullYear(), now.getMonth(), 1),
  year: (now) => new Date(now.getFullYear(), 0, 1),
};

const periodStartIso = (period: Period) => PERIOD_START[period]?.(new Date()).toISOString();

const BUILDER_PATH = '/admin/scheduled-checklists/builder';

const ChecklistCardSkeleton = () => (
  <div className={cn(ENTITY_CARD_CLASS, 'gap-3 sm:gap-4 justify-start')}>
    <div className="flex items-start justify-between gap-3">
      <Skeleton className="size-10 rounded-xl shrink-0" />
      <Skeleton className="h-6 w-20 rounded-full" />
    </div>
    <Skeleton className="h-5 w-3/4" />
    <div className="flex flex-wrap gap-1.5">
      <Skeleton className="h-6 w-20 rounded-full" />
      <Skeleton className="h-6 w-16 rounded-full" />
      <Skeleton className="h-6 w-24 rounded-full" />
    </div>
    <div className="flex flex-col gap-1.5">
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-1.5 w-full rounded-full" />
    </div>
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
  const [showToolsSheet, setShowToolsSheet] = useState(false);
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

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 200);
  const [sheetQuery, setSheetQuery] = useState('');
  const isFiltered = recurrence !== 'all' || status !== 'all' || period !== 'all' || !!storeId || !!departmentId || !!assigneeId || !!search.trim();
  const [showFilters, setShowFilters] = useState(false);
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

  const sheetNeedle = sheetQuery.trim().toLowerCase();
  const pickers = useMemo(() => ([
    { param: 'store', label: 'Store', value: storeId, options: storeOptions },
    { param: 'department', label: 'Department', value: departmentId, options: departmentOptions },
    { param: 'user', label: 'Person', value: assigneeId, options: peopleOptions },
  ] as const).map((p) => ({ ...p, options: p.options.filter((o) => !sheetNeedle || o.label.toLowerCase().includes(sheetNeedle)) })),
  [storeId, departmentId, assigneeId, storeOptions, departmentOptions, peopleOptions, sheetNeedle]);
  const noSheetMatch = sheetNeedle !== '' && pickers.every((p) => p.options.length === 0);

  const createdFrom = useMemo(() => periodStartIso(period), [period]);

  const scope = {
    ...(recurrence === 'all' ? {} : { recurrence }),
    ...(storeId ? { storeId } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(assigneeId ? { assigneeId } : {}),
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...(createdFrom ? { createdFrom } : {}),
  };
  const { data, isPending, isError, isPlaceholderData, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useChecklistDefinitionsQuery({
    ...scope,
    ...STATUS_QUERY[status],
    ...(sort === 'name' ? {} : { sort }),
  });
  const definitions = useMemo(() => data?.pages.flatMap((p) => p.data) ?? [], [data]);
  const total = data?.pages[0]?.meta?.total ?? definitions.length;
  const isRefreshing = isPlaceholderData;
  const [quick, setQuick] = useState<{ id: string; tab: 'scores' | 'edit' } | null>(null);
  const openEditor = useCallback((id: string) => setQuick({ id, tab: 'edit' }), []);
  const quickDefinition = useMemo(() => (quick ? definitions.find((d) => d.id === quick.id) ?? null : null), [definitions, quick]);
  const activeFilterCount = [period !== 'all', recurrence !== 'all', storeId, departmentId, assigneeId].filter(Boolean).length;

  const { data: statusSummary } = useChecklistDefinitionsSummaryQuery(scope);

  const statusCounts = useMemo<Record<StatusFilter, number>>(() => ({
    all: statusSummary?.total ?? 0,
    active: statusSummary?.active ?? 0,
    draft: statusSummary?.draft ?? 0,
    paused: statusSummary?.paused ?? 0,
  }), [statusSummary]);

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
  const clearFilters = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('recurrence');
      next.delete('status');
      next.delete('store');
      next.delete('department');
      next.delete('user');
      next.delete('period');
      return next;
    }, { replace: true });
    setSearch('');
    setSelectedIds(new Set());
  };

  const appliedFilters: AppliedFilter[] = [];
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
      description: `${ids.length === 1 ? 'This checklist and every run tied to it' : 'These checklists and every run tied to them'} will disappear from the app: My Checklists, Compliance, the Dashboard, everywhere.`,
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

  const runTool: Record<ToolKey, () => void> = {
    create: () => setShowCreateImport(true),
    assign: () => setShowBulkImport(true),
    drafts: () => setShowDrafts(true),
    select: () => setSelectMode(true),
    export: () => setShowExport(true),
  };
  const toolHidden = (key: ToolKey) => key === 'select' && definitions.length === 0;
  const toolLabel = (item: ToolItem) => (item.key === 'drafts' && checklistDrafts?.length ? `${item.label} (${checklistDrafts.length})` : item.label);

  const actions = selectMode ? (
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
  ) : (
    canManage && (
      <div className="col-span-3 grid grid-cols-1 gap-2 max-sm:hidden sm:col-auto sm:ml-auto sm:flex sm:items-center">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="secondary" className="gap-1 border border-border bg-surface font-display font-semibold max-sm:hidden pointer-coarse:h-11">
              Tools
              <ChevronDown size={16} className="text-text-muted" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} className="w-72">
            {TOOL_GROUPS.map((group, gi) => (
              <div key={group.label}>
                {gi > 0 && <DropdownMenuSeparator />}
                <DropdownMenuLabel className="t-meta font-display font-semibold text-text-muted">{group.label}</DropdownMenuLabel>
                {group.items.filter((item) => !toolHidden(item.key)).map((item) => (
                  <DropdownMenuItem key={item.key} onClick={runTool[item.key]} className="cursor-pointer items-center gap-2.5 pointer-coarse:min-h-11">
                    <ToolIcon icon={item.icon} />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-sm font-display font-semibold text-text">{toolLabel(item)}</span>
                      <span className="t-meta text-text-muted">{item.hint}</span>
                    </span>
                  </DropdownMenuItem>
                ))}
              </div>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {/* Phones and small tablets get the floating + button instead. */}
        <Button size="sm" className="gap-1.5 font-display font-semibold max-md:hidden pointer-coarse:h-11" onClick={() => navigate(BUILDER_PATH)}>
          <Plus size={16} strokeWidth={2.5} aria-hidden />
          New checklist
        </Button>
      </div>
    )
  );

  return (
    <div className={cn('flex flex-col gap-4 w-full', className)}>
      <PageHeader
        icon={Repeat}
        title="Recurring Checklists"
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-surface p-3 sm:p-4">
        <ChecklistStatusTabs tabs={STATUS_TABS} counts={statusCounts} active={status} onChange={(key) => setFilter('status', key)} label="Checklists by status" />
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 sm:flex">
          <SearchField
            value={search}
            onChange={setSearch}
            label="Search checklists, stores or people"
            placeholder="Search"
            className="sm:max-w-sm"
          />
        <OptionsSheet
          isOpen={showFilters}
          setIsOpen={setShowFilters}
          activeCount={activeFilterCount}
          subtitle={plural(total, 'checklist')}
          onReset={clearFilters}
          canReset={activeFilterCount > 0}
          triggerLabel="Filter and sort"
          iconOnly
          showLabel={`Show ${plural(total, 'checklist')}`}
        >
          <OptionSection label="Sort by">
            <ChoiceWrap>
              {SORT_OPTIONS.map((o) => (
                <ChoiceChip key={o.value} active={sort === o.value} onClick={() => setFilter('sort', o.value)}>
                  {o.label}
                </ChoiceChip>
              ))}
            </ChoiceWrap>
          </OptionSection>
          <OptionSection
            label="Period"
            aside={period !== 'all' && <ChoiceClear onClick={() => setFilter('period', 'all')} />}
          >
            <ChoiceWrap>
              {PERIOD_OPTIONS.map((o) => (
                <ChoiceChip key={o.value} active={period === o.value} onClick={() => setFilter('period', o.value)}>
                  {o.label}
                </ChoiceChip>
              ))}
            </ChoiceWrap>
          </OptionSection>
          <OptionSection
            label="How often"
            aside={recurrence !== 'all' && <ChoiceClear onClick={() => setFilter('recurrence', 'all')} />}
          >
            <ChoiceWrap>
              {RECURRENCE_TABS.map((r) => (
                <ChoiceChip
                  key={r}
                  active={recurrence === r}
                  onClick={() => setFilter('recurrence', r === 'all' ? 'all' : r.toLowerCase())}
                >
                  {r === 'all' ? 'All' : RECURRENCE_SHORT[r] ?? RECURRENCE_LABEL[r]}
                </ChoiceChip>
              ))}
            </ChoiceWrap>
          </OptionSection>
          <OptionSection label="Group">
            <ChoiceWrap>
              <ChoiceChip
                active={groupByStore}
                onClick={() => setFilter('group', groupByStore ? '' : 'store')}
              >
                By store
              </ChoiceChip>
            </ChoiceWrap>
          </OptionSection>
          <SearchField
            value={sheetQuery}
            onChange={setSheetQuery}
            label="Search stores, departments and people"
            placeholder="Find a store, department or person"
            className="w-full"
          />
          {pickers.map(({ param, label, value, options }) => options.length > 0 && (
            <OptionSection key={param} label={label} aside={!!value && <ChoiceClear onClick={() => setFilter(param, '')} />}>
              <ChoiceWrap>
                {options.map((o) => (
                  <ChoiceChip
                    key={o.value}
                    active={value === o.value}
                    onClick={() => setFilter(param, value === o.value ? '' : o.value)}
                  >
                    {o.label}
                  </ChoiceChip>
                ))}
              </ChoiceWrap>
            </OptionSection>
          ))}
          {noSheetMatch && <p className="t-meta text-text-muted">No store, department or person matches “{sheetQuery.trim()}”.</p>}
        </OptionsSheet>
          {canManage && !selectMode && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setShowToolsSheet(true)}
              className="h-11 shrink-0 gap-1.5 rounded-xl border border-border bg-surface px-3 text-text-secondary hover:border-border-hover hover:text-text sm:hidden"
            >
              <Wrench size={16} strokeWidth={2.25} aria-hidden />
              Tools
            </Button>
          )}
          {actions}
        </div>
        <div className="hidden items-center justify-between gap-2 border-t border-border/60 pt-3 sm:flex">
          <SlidingTabs label="Period" value={period} options={PERIOD_TABS} onChange={(next) => setFilter('period', next)} size="sm" />
          <div className="flex items-center gap-2">
            {view !== 'table' && (
              <ToggleChip on={groupByStore} onClick={() => setFilter('group', groupByStore ? '' : 'store')} className="min-h-10 rounded-full px-4">
                By store
              </ToggleChip>
            )}
            <div>
              <SlidingTabs label="View" value={view} options={VIEW_TABS} onChange={(next) => setFilter('view', next)} size="sm" />
            </div>
          </div>
        </div>
      </div>

      <AppliedFilters items={appliedFilters} onClearAll={clearFilters} />

      {isError && (
        <InlineError message="We couldn't load your checklists. Check your connection and try again." onRetry={() => refetch()} />
      )}

      {isPending && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <ChecklistCardSkeleton key={i} />
          ))}
        </div>
      )}

      {!isPending && !isError && definitions.length === 0 && (
        isFiltered ? (
          <EmptyState
            icon={ClipboardList}
            title={`No ${status === 'all' ? '' : `${status} `}${recurrence === 'all' ? '' : `${RECURRENCE_LABEL[recurrence].toLowerCase()} `}checklists`}
            description="Nothing matches these filters yet. Try another tab, or clear the filters."
            action={{ label: 'Clear filters', onClick: clearFilters }}
          />
        ) : (
          <EmptyState
            icon={ClipboardList}
            title="No checklists yet"
            description={
              canManage
                ? 'Set up your first recurring checklist for opening routines, safety walkthroughs, audits, or anything your stores repeat.'
                : 'Nothing here yet. Check back once an admin sets one up.'
            }
            action={canManage ? { label: 'Create new checklist', icon: Plus, onClick: () => navigate(BUILDER_PATH) } : undefined}
          />
        )
      )}

      {definitions.length > 0 && view === 'table' && (
        <div className={cn('hidden transition-opacity sm:block', isRefreshing && 'opacity-60')}>
          <ChecklistDefinitionTable definitions={definitions} selectionMode={selectMode} selection={selection} onToggleSelected={toggleSelected} onOpen={openEditor} />
        </div>
      )}

      {definitions.length > 0 && (view === 'list' || view === 'table') && (
        <div className={cn('flex flex-col gap-5 transition-opacity', view === 'table' && 'sm:hidden', isRefreshing && 'opacity-60')}>
          {storeSections ? (
            storeSections.map((section) => (
              <div key={section.id} className="flex flex-col gap-2">
                <div className="flex items-baseline gap-2 px-1">
                  <h3 className="t-card font-display font-bold text-text">{section.name}</h3>
                  <span className="t-meta font-display text-text-muted">{plural(section.defs.length, 'checklist')}</span>
                </div>
                <ChecklistDefinitionRows definitions={section.defs} people={peopleFaces} selectionMode={selectMode} selection={selection} onToggleSelected={toggleSelected} onOpen={openEditor} />
              </div>
            ))
          ) : (
            <ChecklistDefinitionRows definitions={definitions} people={peopleFaces} selectionMode={selectMode} selection={selection} onToggleSelected={toggleSelected} onOpen={openEditor} />
          )}
        </div>
      )}

      {!isPending && !isError && hasNextPage && (
        <Button
          variant="outline"
          size="sm"
          className="self-center px-6 py-2.5 font-display font-semibold border-2 border-primary-500/40 text-primary-600 dark:text-primary-400 hover:border-primary-500 hover:bg-primary-50/60 dark:hover:bg-primary-900/20 transition-all duration-200 shadow-sm hover:shadow-md"
          onClick={() => fetchNextPage()}
          isLoading={isFetchingNextPage}
        >
          {isFetchingNextPage ? 'Loading' : `Load more (${total - definitions.length} remaining)`}
        </Button>
      )}

      <ChecklistQuickView definition={quickDefinition} initialTab={quick?.tab} onClose={() => setQuick(null)} />

      {showExport && (
        <ExportDialog
          reportModule="checklists"
          title="Export Checklists"
          description="Every recurring checklist instance generated in the selected period, with completion progress per instance."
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
      <Modal open={showToolsSheet} onClose={() => setShowToolsSheet(false)} title="Tools" size="sm" bodyClassName="flex flex-col gap-4 px-3 pb-4">
        {TOOL_GROUPS.map((group) => {
          const items = group.items.filter((item) => !toolHidden(item.key));
          if (!items.length) return null;
          return (
            <section key={group.label} className="flex flex-col gap-1" aria-label={group.label}>
              <h3 className="px-2 t-meta font-display font-semibold text-text-muted">{group.label}</h3>
              {items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => { setShowToolsSheet(false); runTool[item.key](); }}
                  className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 text-left outline-none transition-colors duration-150 ease-out hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985] active:bg-surface-hover [-webkit-tap-highlight-color:transparent]"
                >
                  <ToolIcon icon={item.icon} large />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="t-card font-display font-semibold text-text">{toolLabel(item)}</span>
                    <span className="t-meta text-text-muted">{item.hint}</span>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-text-light" aria-hidden />
                </button>
              ))}
            </section>
          );
        })}
      </Modal>
      {canManage && !selectMode && (
        <Fab aria-label="New checklist" actions={[{ key: 'new', label: 'New checklist', icon: Plus, onClick: () => navigate(BUILDER_PATH) }]} />
      )}
      <DraftsDialog kind="CHECKLIST" open={showDrafts} onClose={() => setShowDrafts(false)} onOpenDraft={(d) => { setShowDrafts(false); navigate(`${BUILDER_PATH}?draft=${d.id}`); }} />
    </div>
  );
};

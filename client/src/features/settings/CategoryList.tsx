import { lazy, startTransition, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { Download, FileUp, LayoutGrid, List as ListIcon, ListChecks, ListPlus, MoreHorizontal, Pencil, SearchX, Table2, Tag, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import type { Category } from '../../api/categories';
import {
Button,Combobox,COMPACT_GRID,CompactCardSkeleton,Dropdown,EmptyState,FormChunkFallback,InlineError,LoadIn,PageNav,SelectBar,Skeleton,
type DropdownAction,type ViewTab,
} from '../../components';
import { ChoiceChip, ChoiceIcon, ChoiceWrap, OptionSection, OptionSelect } from '../../components/optionsSheet';
import { preloadWhenIdle } from '../../lib/preloadWhenIdle';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { usePicked } from '../../lib/usePicked';
import { changeUrlParams } from '../../lib/changeUrlParams';
import { OrgStatusSection, OrgTableSkeleton, OrgToolbar } from '../admin/directory/OrgToolbar';
import { useOrgList } from '../admin/directory/useOrgList';
import { PeriodTabControl } from '../dashboard/PeriodTabControl';
import { CategoryCard } from './CategoryCard';
import { CategoryRows, CategoryTable } from './CategoryViews';
import { CATEGORY_NEEDS, NEED_KEYS, SORT_LABEL, categorySorters, matchesCategory, type CategoryNeed, type UsageById } from './categoryFilters';
import { useCategoriesQuery, useCategoryDefaults, useCategoryUsage, useDownloadCategoriesMutation, useUpdateCategoryMutation } from './hook';
import { STARTER_CATEGORIES, normalizeCategoryName } from './starterCategories';
import { useRemoveCategories } from './useRemoveCategories';
import { useViewSwap } from '@/lib/useViewSwap';

const loadCategoryForm = () => import('./CategoryForm');
const loadImport = () => import('./ImportCategoriesModal');
const loadStarter = () => import('./StarterCategoriesModal');
const loadBulkForm = () => import('./CategoryBulkForm');
const CategoryForm = lazy(() => loadCategoryForm().then((m) => ({ default: m.CategoryForm })));
const ImportCategoriesModal = lazy(() => loadImport().then((m) => ({ default: m.ImportCategoriesModal })));
const StarterCategoriesModal = lazy(() => loadStarter().then((m) => ({ default: m.StarterCategoriesModal })));
const CategoryBulkForm = lazy(() => loadBulkForm().then((m) => ({ default: m.CategoryBulkForm })));
const CategoryTatPanel = lazy(() => import('./CategoryTatPanel').then((m) => ({ default: m.CategoryTatPanel })));

const PANES = ['list', 'tat'] as const;
type Pane = (typeof PANES)[number];
const PANE_LABELS: Record<Pane, string> = { list: 'Categories', tat: 'Time report' };

type CategoryView = 'cards' | 'list' | 'table';
const VIEW_TABS: ViewTab<CategoryView>[] = [
  { key: 'cards', label: 'Cards', icon: LayoutGrid },
  { key: 'list', label: 'List', icon: ListIcon },
  { key: 'table', label: 'Table', icon: Table2, mobileHidden: true },
];

const NOUN = ['category', 'categories'] as const;
const NO_CATEGORIES: readonly Category[] = [];
const NO_USAGE: UsageById = new Map();
const SKELETON_COUNT = 9;

/** The dialog that is open, and what it works on. */
type Open = { kind: 'form'; category?: Category; copyOf?: Category } | { kind: 'import' } | { kind: 'starter' } | { kind: 'bulk' };

const starterLeft = (categories: readonly Category[]) => {
  const have = new Map(categories.map((c) => [normalizeCategoryName(c.name), new Set(c.subcategories.map((sub) => normalizeCategoryName(sub.name)))]));
  return STARTER_CATEGORIES.filter((s) => {
    const subs = have.get(normalizeCategoryName(s.name));
    return !subs || s.subcategories.some((sub) => !subs.has(normalizeCategoryName(sub.name)));
  }).length;
};

export const CategoryList = () => {
  const { user } = useAuth();
  const canSeeReport = user?.role === 'ADMIN' || user?.role === 'PC';
  const [params, setParams] = useSearchParams();
  const setParam = useCallback((key: string, value: string | null) => {
    startTransition(() => changeUrlParams(setParams, (next) => {
      if (value) next.set(key, value);
      else next.delete(key);
    }));
  }, [setParams]);
  const pane: Pane = canSeeReport && params.get('pane') === 'tat' ? 'tat' : 'list';

  const tabs = canSeeReport && (
    <PeriodTabControl value={pane} options={PANES} labels={PANE_LABELS} onChange={(next) => setParam('pane', next === 'list' ? null : next)} fill="phone" className="max-sm:basis-full" />
  );

  return (
    <div key={pane} className="flex flex-col gap-3 duration-200 ease-out animate-in fade-in-0">
      {pane === 'tat' ? (
        <Suspense fallback={<Skeleton className="h-40 rounded-xl" />}>
          <CategoryTatPanel tabs={tabs} />
        </Suspense>
      ) : (
        <Categories tabs={tabs} canSeeReport={canSeeReport} isAdmin={canSeeReport} setParam={setParam} />
      )}
    </div>
  );
};

interface CategoriesProps {
  tabs: ReactNode;
  canSeeReport: boolean;
  isAdmin: boolean;
  setParam: (key: string, value: string | null) => void;
}

const Categories = ({ tabs, canSeeReport, isAdmin, setParam }: CategoriesProps) => {
  useEffect(() => preloadWhenIdle(loadCategoryForm, loadBulkForm, loadImport, loadStarter), []);
  const phone = useMediaQuery('(max-width: 639px)');
  const [params] = useSearchParams();
  const rawView = params.get('view');
  const view: CategoryView = !phone && (rawView === 'list' || rawView === 'table') ? rawView : 'cards';
  const setView = (next: CategoryView) => setParam('view', next === 'cards' ? null : next);
  const { stageRef, swapView } = useViewSwap(view, setView);
  const teamId = params.get('dept') ?? '';
  const need = NEED_KEYS.find((key) => key === params.get('need')) ?? null;

  const { data, isPending, isError, refetch } = useCategoriesQuery();
  const categories = data ?? NO_CATEGORIES;
  const usage = useCategoryUsage(canSeeReport);
  const { standardHours } = useCategoryDefaults();
  const canShow = (key: CategoryNeed) => !!usage || !CATEGORY_NEEDS[key].usesReport;
  const activeNeed = need && canShow(need) ? need : null;

  const scoped = useMemo(
    () => categories.filter((c) => (!teamId || c.departmentId?.id === teamId) && (!activeNeed || CATEGORY_NEEDS[activeNeed].test(c, usage ?? NO_USAGE))),
    [categories, teamId, activeNeed, usage],
  );
  const sorters = useMemo(() => categorySorters(usage ?? NO_USAGE), [usage]);
  const list = useOrgList({
    items: scoped,
    matches: matchesCategory,
    sorters,
    noun: NOUN,
    scope: { active: !!teamId || !!activeNeed, clear: () => { setParam('dept', null); setParam('need', null); }, total: categories.length },
  });

  const teamOptions = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const { departmentId: team } of categories) {
      if (team?.id) counts.set(team.id, { label: team.name, count: (counts.get(team.id)?.count ?? 0) + 1 });
    }
    return [...counts].map(([value, { label, count }]) => ({ value, label, hint: String(count) })).sort((a, b) => a.label.localeCompare(b.label));
  }, [categories]);

  const updateMut = useUpdateCategoryMutation();
  const { mutate: updateCategory } = updateMut;
  const { remove, removeMany, removingId, isClearing } = useRemoveCategories();
  const exportFile = useDownloadCategoriesMutation();
  const starterCount = useMemo(() => starterLeft(categories), [categories]);
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const onEdit = useCallback((category: Category) => setOpen({ kind: 'form', category }), []);
  const onCopy = useCallback((copyOf: Category) => setOpen({ kind: 'form', copyOf }), []);
  const onToggle = useCallback((c: Category) => updateCategory({ id: c.id, payload: { isActive: !c.isActive } }), [updateCategory]);
  const onRemove = isAdmin ? (c: Category) => { void remove(c); } : undefined;

  const selection = usePicked();
  const picked = categories.filter((c) => selection.ids.has(c.id));
  const allShown = list.filtered.length > 0 && list.filtered.every((c) => selection.ids.has(c.id));

  const deletePicked = async () => { if (await removeMany(picked)) selection.stop(); };
  const replaceAll = async () => { if (await removeMany(categories, { all: true })) setOpen({ kind: 'import' }); };

  const hasAny = categories.length > 0;
  const more: DropdownAction[] = hasAny ? [
    { label: 'Pick several', hint: 'Change or delete many at once', icon: ListChecks, onClick: () => selection.start() },
    { label: 'Export to Excel', hint: 'In the same format the import reads', icon: Download, onClick: () => exportFile.mutate('xlsx') },
    ...(isAdmin ? [{ label: 'Replace all categories', hint: 'Remove every one, then import a new set', icon: Trash2, variant: 'destructive' as const, separatorBefore: true, onClick: () => { void replaceAll(); } }] : []),
  ] : [];

  const renderContent = () => {
    if (isPending) return view === 'cards' ? (
      <div className={COMPACT_GRID}>
        {Array.from({ length: SKELETON_COUNT }, (_, i) => <CompactCardSkeleton key={i} square score={canSeeReport} />)}
      </div>
    ) : <OrgTableSkeleton />;
    if (!data) return <InlineError message="We couldn't load the categories. Check your connection and try again." onRetry={() => { void refetch(); }} />;
    if (!hasAny) return (
      <EmptyState
        icon={Tag}
        title="No categories yet"
        description="A category fills in the team, the people and the due time when someone picks it on a ticket."
        action={{ label: 'Add the usual categories', icon: ListPlus, onClick: () => setOpen({ kind: 'starter' }) }}
      />
    );
    if (list.filtered.length === 0) return (
      <EmptyState icon={SearchX} title="No categories match" description="Try a different search or clear the filters." action={{ label: 'Clear filters', onClick: list.toolbar.onClearFilters }} />
    );

    const busyId = (updateMut.isPending ? updateMut.variables?.id : undefined) ?? removingId;
    if (view !== 'cards') {
      const Rows = view === 'table' ? CategoryTable : CategoryRows;
      return <Rows items={list.pageItems} selection={selection} usageById={usage ?? NO_USAGE} busyId={busyId} onEdit={onEdit} onCopy={onCopy} onToggle={onToggle} onRemove={onRemove} />;
    }
    return (
      <LoadIn className={COMPACT_GRID}>
        {list.pageItems.map((c) => (
          <CategoryCard
            key={c.id}
            category={c}
            standardHours={standardHours}
            usage={usage?.get(c.id)}
            showUsage={!!usage}
            selected={selection.active ? selection.ids.has(c.id) : undefined}
            busy={busyId === c.id}
            onSelect={selection.toggle}
            onEdit={onEdit}
            onCopy={onCopy}
            onToggle={onToggle}
            onRemove={onRemove}
          />
        ))}
      </LoadIn>
    );
  };

  return (
    <div className="flex flex-col gap-3 max-md:pb-20">
      <OrgToolbar
        before={tabs}
        searchLabel="Search categories"
        searchPlaceholder="Search categories"
        {...list.toolbar}
        activeCount={Number(list.status !== 'all') + Number(!!teamId) + Number(!!activeNeed)}
        views={{ tabs: VIEW_TABS, value: view, onChange: swapView, storageKey: 'view:categories' }}
        newLabel="New category"
        hideFab={selection.active}
        onNew={() => setOpen({ kind: 'form' })}
        onPreloadForm={loadCategoryForm}
        createMenu={[
          { key: 'import', label: 'Import from a file', hint: 'Categories and subcategories from Excel or CSV', icon: FileUp, tone: 'bg-success-strong', onSelect: () => setOpen({ kind: 'import' }) },
          ...(starterCount > 0 ? [{ key: 'usual', label: 'Add the usual ones', hint: `${starterCount} ready to add, pick the team for each`, icon: ListPlus, tone: 'bg-status-approve', onSelect: () => setOpen({ kind: 'starter' }) }] : []),
        ]}
        extra={more.length > 0 && (
          <Dropdown
            align="end"
            items={more}
            trigger={
              <button
                type="button"
                aria-label="More category actions"
                disabled={isClearing || exportFile.isPending}
                className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-text-secondary outline-none transition-colors duration-150 hover:border-border-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:opacity-50 sm:size-9 pointer-coarse:size-11"
              >
                <MoreHorizontal className="size-4" aria-hidden />
              </button>
            }
          />
        )}
      >
        <OrgStatusSection value={list.status} onChange={list.changeStatus} counts={list.statusCounts} />
        {teamOptions.length > 1 && (
          <OptionSection label="Team">
            <Combobox id="category-team-filter" label="Team" value={teamId} onChange={(id) => setParam('dept', id)} options={teamOptions} emptyOptionLabel="All teams" placeholder="All teams" />
          </OptionSection>
        )}
        <OptionSection label="Worth a look">
          <ChoiceWrap>
            {NEED_KEYS.filter(canShow).map((key) => (
              <ChoiceChip key={key} active={activeNeed === key} onClick={() => setParam('need', activeNeed === key ? null : key)} lead={<ChoiceIcon icon={CATEGORY_NEEDS[key].icon} tone={CATEGORY_NEEDS[key].tone} />}>
                {CATEGORY_NEEDS[key].label}
              </ChoiceChip>
            ))}
          </ChoiceWrap>
        </OptionSection>
        <OptionSection label="Sort by">
          <OptionSelect labels={SORT_LABEL} value={list.sort} onChange={list.changeSort} />
        </OptionSection>
      </OrgToolbar>

      {isError && data && <InlineError message="We couldn't refresh the categories. Showing the last list we loaded." onRetry={() => { void refetch(); }} />}
      <div ref={stageRef} className="relative flex flex-col gap-3">{renderContent()}</div>
      {list.pageNav.totalPages > 1 && <PageNav {...list.pageNav} className="pt-1" />}

      {selection.active && (
        <SelectBar
          label="Actions for the picked categories"
          count={picked.length}
          allShown={allShown}
          busy={isClearing}
          onToggleAll={() => selection.replace(allShown ? [] : list.filtered.map((c) => c.id))}
          onClose={selection.stop}
        >
          <Button type="button" variant="primary" size="sm" disabled={picked.length === 0} onClick={() => setOpen({ kind: 'bulk' })}>
            <Pencil aria-hidden />
            Edit
          </Button>
          {isAdmin && (
            <Button type="button" variant="danger" size="sm" disabled={picked.length === 0} isLoading={isClearing} onClick={() => { void deletePicked(); }}>
              {!isClearing && <Trash2 aria-hidden />}
              Delete
            </Button>
          )}
        </SelectBar>
      )}

      {open && (
        <Suspense fallback={<FormChunkFallback />}>
          {open.kind === 'form' && <CategoryForm onClose={close} category={open.category} copyOf={open.copyOf} />}
          {open.kind === 'import' && <ImportCategoriesModal onClose={close} />}
          {open.kind === 'starter' && <StarterCategoriesModal onClose={close} />}
          {open.kind === 'bulk' && <CategoryBulkForm categories={picked} onClose={close} onDone={() => { close(); selection.stop(); }} />}
        </Suspense>
      )}
    </div>
  );
};

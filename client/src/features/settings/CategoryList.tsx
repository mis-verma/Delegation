import { startTransition, useCallback, useEffect, useMemo, useState, lazy, Suspense } from "react";
import { useSearchParams } from "react-router";
import { preloadWhenIdle } from "../../lib/preloadWhenIdle";
import { CreateButton } from '../../components/createButton';
import { Tag, Users, Search, CircleOff, CirclePower, ListPlus, Plus, FileUp, Download, Trash2, MoreHorizontal, ListChecks, X } from "lucide-react";
import { PeriodTabControl } from "../dashboard/PeriodTabControl";
import { useAuth } from "@/context/AuthContext";
import {
  Button, Dropdown, type DropdownAction, Input, Skeleton, SelectDropdown, PriorityChip, Fab, EmptyState, InlineError, useConfirm, ViewToggle, type ViewTab,
  ENTITY_CARD_CLASS, ColorIconTile, EntityCardActions,
} from "../../components";
import { useCategoriesQuery, useCategoryTatQuery, useClearCategoriesMutation, useDeleteCategoryMutation, useDepartmentsQuery, useDownloadCategoriesMutation, useUpdateCategoryMutation } from "./hook";
import type { Category, CategoryTatRow } from "../../api/categories";
import { ApiError } from "../../api/http";
import { toast } from "sonner";
import { CardChip } from "../admin/directory/orgScores";
import { getInitials } from "../../lib/getInitials";
import { PRIORITY_CONFIG } from "../tickets/ticketDisplay";
import { avatarColorClass } from "../../lib/avatarColors";
import { STARTER_CATEGORIES, normalizeCategoryName } from "./starterCategories";
import { CategoryStats, type CategoryStatKey } from "./CategoryStats";
import { CategoryRows, CategoryTable, SelectMark, type CategorySelection } from "./CategoryViews";
import { SLA_BAR, SLA_TEXT, departmentSummary, formatTatHours, slaTone } from "./tatFormat";

const loadCategoryForm = () => import("./CategoryForm");
const CategoryForm = lazy(() =>
  loadCategoryForm().then(module => ({ default: module.CategoryForm }))
);

const CategoryTatPanel = lazy(() =>
  import("./CategoryTatPanel").then(module => ({ default: module.CategoryTatPanel }))
);

const loadImportCategories = () => import("./ImportCategoriesModal");
const loadStarterCategories = () => import("./StarterCategoriesModal");
const ImportCategoriesModal = lazy(() =>
  loadImportCategories().then(module => ({ default: module.ImportCategoriesModal }))
);
const StarterCategoriesModal = lazy(() =>
  loadStarterCategories().then(module => ({ default: module.StarterCategoriesModal }))
);

type CategoryTab = "list" | "tat";
const TAB_OPTIONS: readonly CategoryTab[] = ["list", "tat"];
const TAB_LABELS: Record<CategoryTab, string> = { list: "Categories", tat: "Time report" };

type StatusFilter = "all" | "active" | "inactive" | "head";

type CategoryView = "cards" | "list" | "table";
const VIEW_TABS: ViewTab<CategoryView>[] = [
  { key: "cards", label: "Cards" },
  { key: "list", label: "List" },
  { key: "table", label: "Table", mobileHidden: true },
];

const isOneOf = <T extends string>(options: readonly T[], value: string | null): value is T => !!value && (options as readonly string[]).includes(value);
const VIEW_KEYS: readonly CategoryView[] = ["cards", "list", "table"];
const FILTER_KEYS: readonly StatusFilter[] = ["all", "active", "inactive", "head"];
const STAT_TO_FILTER: Record<CategoryStatKey, StatusFilter> = { total: "all", active: "active", inactive: "inactive", headPicks: "head" };
const FILTER_TO_STAT: Partial<Record<StatusFilter, CategoryStatKey>> = { active: "active", inactive: "inactive", head: "headPicks" };

const MAX_VISIBLE_AVATARS = 3;
const NO_DEPARTMENT = "No department";
const ROW_LABEL = "t-meta font-display font-medium text-text-muted";

interface CategoryCardProps {
  category: Category;
  selection: CategorySelection;
  busy: boolean;
  departmentNames: ReadonlyMap<string, string>;
  usage?: CategoryTatRow;
  onEdit: (category: Category) => void;
  onToggle: (category: Category) => void;
  onRemove?: (category: Category) => void;
}

const CategoryCard = ({ category: c, selection, busy, departmentNames, usage, onEdit, onToggle, onRemove }: CategoryCardProps) => {
  const people = c.assigneeIds ?? [];
  const names = people.map((p) => `${p.firstName} ${p.lastName ?? ""}`.trim());
  const tone = slaTone(usage?.slaMetPct ?? null);
  const departmentsLine = departmentSummary(c, departmentNames);

  return (
    <article className={`${ENTITY_CARD_CLASS} justify-start gap-3 ${!c.isActive ? "bg-surface-hover/30" : ""} ${selection.ids.has(c.id) ? "border-primary-500 bg-primary-500/5" : ""} ${busy ? "opacity-60 pointer-events-none" : ""}`}>
      <header className="flex items-start gap-3">
        {selection.active && <SelectMark selected={selection.ids.has(c.id)} label={`Select ${c.name}`} />}
        <ColorIconTile icon={Tag} name={c.name} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <button
            type="button"
            onClick={() => (selection.active ? selection.toggle(c.id) : onEdit(c))}
            className="rounded-md text-left outline-none cursor-pointer focus-visible:ring-2 focus-visible:ring-primary-500/40"
            aria-label={selection.active ? `Select ${c.name}` : `Edit ${c.name}`}
          >
            <h4 className={`t-card font-display font-bold leading-snug line-clamp-2 break-words ${c.isActive ? "text-text" : "text-text-secondary"}`} title={c.name}>
              {c.name}
            </h4>
          </button>
          {!c.isActive && (
            <span className="w-fit">
              <CardChip icon={CircleOff} label="Inactive" />
            </span>
          )}
        </div>
        {!selection.active && <div className="-mr-2 -mt-1">
          <EntityCardActions
            onEdit={() => onEdit(c)}
            onDelete={onRemove ? () => onRemove(c) : undefined}
            isDeleting={false}
            editLabel={`Edit ${c.name}`}
            deleteLabel={`Delete ${c.name}`}
            extraItems={[{ label: c.isActive ? "Deactivate" : "Activate", icon: c.isActive ? CircleOff : CirclePower, onClick: () => onToggle(c) }]}
          />
        </div>}
      </header>

      <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 border-t border-border/50 pt-3">
        <dt className={ROW_LABEL}>Due</dt>
        <dd className={c.tatHours ? "t-card font-display font-bold tabular-nums text-text" : "t-meta font-display font-semibold text-text-muted"}>
          {c.tatHours ? `Within ${formatTatHours(c.tatHours)}` : "Default due time"}
        </dd>

        <dt className={ROW_LABEL}>Priority</dt>
        <dd className="min-w-0">
          {c.priority ? <PriorityChip meta={PRIORITY_CONFIG[c.priority]} /> : <span className="t-meta font-display font-semibold text-text-muted">Not set</span>}
        </dd>

        {c.subcategories.length > 0 && (
          <>
            <dt className={ROW_LABEL}>Types</dt>
            <dd className="min-w-0 t-meta font-display font-semibold text-text-secondary line-clamp-2 leading-snug">
              {c.subcategories.filter((sub) => sub.isActive).map((sub) => sub.name).join(", ") || "All turned off"}
            </dd>
          </>
        )}

        {departmentsLine && (
          <>
            <dt className={ROW_LABEL}>Departments</dt>
            <dd className="min-w-0 t-meta font-display font-semibold text-text-secondary line-clamp-2 leading-snug">{departmentsLine}</dd>
          </>
        )}

        <dt className={ROW_LABEL}>Goes to</dt>
        <dd className="flex min-w-0 items-center gap-2">
          {people.length > 0 ? (
            <>
              <span className="flex shrink-0 items-center -space-x-1.5">
                {names.slice(0, MAX_VISIBLE_AVATARS).map((name, i) => (
                  <span key={people[i]!.id} title={name} className={`flex size-7 items-center justify-center rounded-full ring-2 ring-surface text-white t-meta font-bold ${avatarColorClass(name)}`}>
                    {getInitials(name)}
                  </span>
                ))}
                {people.length > MAX_VISIBLE_AVATARS && (
                  <span className="flex size-7 items-center justify-center rounded-full ring-2 ring-surface bg-surface-hover text-text-secondary t-meta font-bold" title={names.slice(MAX_VISIBLE_AVATARS).join(", ")}>
                    +{people.length - MAX_VISIBLE_AVATARS}
                  </span>
                )}
              </span>
              <span className="truncate t-meta font-display font-semibold text-text-secondary">
                {names[0]}{people.length > 1 ? ` and ${people.length - 1} more` : ""}
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 t-meta font-display font-semibold text-text-muted">
              <Users className="size-3.5 shrink-0" aria-hidden />
              Department head picks
            </span>
          )}
        </dd>
      </dl>

      {usage && usage.total > 0 && (
        <div className="mt-auto flex flex-col gap-1.5 border-t border-border/50 pt-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="t-meta font-display font-medium text-text-muted">On time, last 90 days</span>
            <span className={`t-card font-display font-bold tabular-nums ${SLA_TEXT[tone]}`}>{usage.slaMetPct === null ? "–" : `${usage.slaMetPct}%`}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-hover">
            <div className={`h-full rounded-full transition-all duration-300 ease-out ${SLA_BAR[tone]}`} style={{ width: `${usage.slaMetPct ?? 0}%` }} />
          </div>
          <span className="t-meta tabular-nums text-text-muted">{usage.total} {usage.total === 1 ? "ticket" : "tickets"} filed</span>
        </div>
      )}
    </article>
  );
};

export const CategoryList = () => {
  useEffect(() => preloadWhenIdle(loadCategoryForm, loadImportCategories, loadStarterCategories), []);
  const confirm = useConfirm();
  const { user } = useAuth();
  const canSeeReport = user?.role === "ADMIN" || user?.role === "PC";
  const [params, setParams] = useSearchParams();
  const rawTab = params.get("pane");
  const tab: CategoryTab = canSeeReport && isOneOf(TAB_OPTIONS, rawTab) ? rawTab : "list";
  const rawStatus = params.get("status");
  const status: StatusFilter = isOneOf(FILTER_KEYS, rawStatus) ? rawStatus : "all";
  const rawView = params.get("view");
  const view: CategoryView = isOneOf(VIEW_KEYS, rawView) ? rawView : "cards";
  const query = params.get("q") ?? "";
  const departmentId = params.get("dept") ?? "";
  const setParam = useCallback((key: string, value: string, fallback = "") => {
    startTransition(() => {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        if (value === fallback) next.delete(key);
        else next.set(key, value);
        return next;
      }, { replace: true });
    });
  }, [setParams]);
  const setTab = (next: CategoryTab) => setParam("pane", next, "list");
  const setStatus = (next: StatusFilter) => setParam("status", next, "all");
  const setView = (next: CategoryView) => setParam("view", next, "cards");
  const setQuery = (next: string) => setParam("q", next);
  const setDepartmentId = (next: string) => setParam("dept", next);
  const clearFilters = () => startTransition(() => setParams((prev) => {
    const next = new URLSearchParams(prev);
    ["q", "status", "dept"].forEach((k) => next.delete(k));
    return next;
  }, { replace: true }));
  const [showForm, setShowForm] = useState(false);
  const [showStarter, setShowStarter] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const exportFile = useDownloadCategoriesMutation();
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const { data: categories = [], isPending, isError, refetch } = useCategoriesQuery();
  const { data: usageReport } = useCategoryTatQuery(90, canSeeReport);
  const { data: departmentList = [] } = useDepartmentsQuery();
  const departmentNames = useMemo(() => new Map(departmentList.map((d) => [d.id, d.name])), [departmentList]);
  const updateMut = useUpdateCategoryMutation();
  const deleteMut = useDeleteCategoryMutation();
  const clearMut = useClearCategoriesMutation();

  const usageById = useMemo(() => new Map((usageReport?.rows ?? []).flatMap((row) => (row.categoryId ? [[row.categoryId, row] as const] : []))), [usageReport]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return categories.filter((c) => {
      if (status === "active" && !c.isActive) return false;
      if (status === "inactive" && c.isActive) return false;
      if (status === "head" && (!c.isActive || (c.assigneeIds?.length ?? 0) > 0)) return false;
      if (departmentId && c.departmentId?.id !== departmentId) return false;
      return !needle || c.name.toLowerCase().includes(needle) || (c.departmentId?.name ?? "").toLowerCase().includes(needle);
    });
  }, [categories, query, status, departmentId]);

  const departmentOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of categories) if (c.departmentId?.id) seen.set(c.departmentId.id, c.departmentId.name);
    const named = [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
    return [{ value: "", label: "All departments" }, ...named];
  }, [categories]);

  const groups = useMemo(() => {
    const byDepartment = new Map<string | null, { id: string | null; name: string; items: Category[] }>();
    for (const c of shown) {
      const id = c.departmentId?.id ?? null;
      const group = byDepartment.get(id) ?? { id, name: c.departmentId?.name || NO_DEPARTMENT, items: [] };
      group.items.push(c);
      byDepartment.set(id, group);
    }
    return [...byDepartment.values()].sort((a, b) => (a.id === null ? 1 : b.id === null ? -1 : a.name.localeCompare(b.name)));
  }, [shown]);

  const activeCount = useMemo(() => categories.filter((c) => c.isActive).length, [categories]);
  const headPicksCount = useMemo(() => categories.filter((c) => c.isActive && (c.assigneeIds?.length ?? 0) === 0).length, [categories]);
  const missingStarter = useMemo(() => {
    const have = new Map(categories.map((c) => [normalizeCategoryName(c.name), c]));
    return STARTER_CATEGORIES.filter((s) => {
      const found = have.get(normalizeCategoryName(s.name));
      if (!found) return true;
      const names = new Set(found.subcategories.map((sub) => normalizeCategoryName(sub.name)));
      return (s.subcategories ?? []).some((sub) => !names.has(normalizeCategoryName(sub.name)));
    }).length;
  }, [categories]);

  const toggleActive = (c: Category) => updateMut.mutate({ id: c.id, payload: { isActive: !c.isActive } });

  const remove = async (c: Category) => {
    const ok = await confirm({
      title: `Delete "${c.name}"?`,
      description: "This only works if no ticket was ever filed under it. If some were, turn it off instead and it stops showing on new tickets.",
      confirmLabel: "Delete",
      variant: "danger",
    });
    if (!ok) return;
    const blocked = await deleteMut.mutateAsync({ id: c.id, quiet: true }).then(() => null, (err: unknown) => {
      if (err instanceof ApiError && err.status === 409) return err.message;
      toast.error(err instanceof Error ? err.message : "Failed to delete category");
      return null;
    });
    if (!blocked) return;
    const force = await confirm({
      title: `Delete "${c.name}" anyway?`,
      description: `${blocked} They stay, with everything on them, but lose this category, so they drop out of reports counted by category. This can't be undone.`,
      confirmLabel: "Delete and detach tickets",
      variant: "danger",
    });
    if (force) deleteMut.mutate({ id: c.id, detachTickets: true });
  };

  const [selectMode, setSelectMode] = useState(false);
  const [pickedIds, setPickedIds] = useState<ReadonlySet<string>>(new Set());
  const selectedIds = useMemo(() => new Set(categories.filter((c) => pickedIds.has(c.id)).map((c) => c.id)), [categories, pickedIds]);
  const toggleSelected = useCallback((id: string) => setPickedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  }), []);
  const selection = useMemo(() => ({ active: selectMode, ids: selectedIds, toggle: toggleSelected }), [selectMode, selectedIds, toggleSelected]);
  const allShownSelected = shown.length > 0 && shown.every((c) => selectedIds.has(c.id));
  const toggleSelectAll = () => setPickedIds(allShownSelected ? new Set() : new Set(shown.map((c) => c.id)));
  const exitSelectMode = () => { setSelectMode(false); setPickedIds(new Set()); };

  const removeMany = async (list: Category[], thenImport: boolean) => {
    if (list.length === 0) return;
    const all = list.length === categories.length;
    const ok = await confirm({
      title: all ? `Remove all ${list.length} categories?` : `Remove ${list.length} ${list.length === 1 ? "category" : "categories"}?`,
      description: `Categories no ticket ever used are deleted for good. Ones with tickets are turned off, so old tickets keep their category. This can't be undone.${thenImport ? " The import opens next so you can add the new set." : ""}`,
      confirmLabel: thenImport ? "Remove all and import" : "Remove",
      variant: "danger",
    });
    if (!ok) return;
    const first = await clearMut.mutateAsync({ targets: list.map((c) => ({ id: c.id, name: c.name, isActive: c.isActive })) });
    if (first.failed.length > 0) return;
    if (first.kept.length > 0) {
      const force = await confirm({
        title: `Delete ${first.kept.length} more that tickets use?`,
        description: `${first.kept.map((c) => c.name).join(", ")}. Their tickets stay, with everything on them, but lose the category. This can't be undone.`,
        confirmLabel: "Delete and detach tickets",
        cancelLabel: "Keep them turned off",
        variant: "danger",
      });
      if (force) {
        const second = await clearMut.mutateAsync({ targets: first.kept, detachTickets: true });
        if (second.failed.length > 0) return;
      }
    }
    exitSelectMode();
    if (thenImport) setShowImport(true);
  };

  const replaceAll = () => removeMany(categories, true);

  const closeForm = () => {
    setShowForm(false);
    setEditingCategory(null);
  };

  const renderContent = () => {
    if (isPending) return <CategoryGridSkeleton />;
    if (isError) return <InlineError message="We couldn't load the categories. Check your connection and try again." onRetry={() => { void refetch(); }} />;
    if (categories.length === 0) {
      return (
        <EmptyState
          icon={Tag}
          title="No categories yet"
          description="A category fills in the department, default people and due time when someone picks it on a ticket."
          action={{ label: "Add the usual categories", icon: ListPlus, onClick: () => setShowStarter(true) }}
        />
      );
    }
    if (shown.length === 0) {
      return <EmptyState icon={Search} title="No categories match" description="Try another name or department." action={{ label: "Clear search and filter", onClick: clearFilters }} />;
    }

    const busyId = (updateMut.isPending ? updateMut.variables?.id : undefined) ?? (deleteMut.isPending ? deleteMut.variables?.id : undefined);
    const onRemove = user?.role === "ADMIN" ? (category: Category) => { void remove(category); } : undefined;
    if (view !== "cards") {
      const Rows = view === "table" ? CategoryTable : CategoryRows;
      return <Rows items={shown} selection={selection} usageById={usageById} busyId={busyId} onEdit={setEditingCategory} onToggle={toggleActive} onRemove={onRemove} />;
    }

    return (
      <div className="flex flex-col gap-5">
        {groups.map((group) => (
          <section key={group.id} aria-label={group.name} className="flex flex-col gap-3">
            <h3 className="flex items-center gap-2 t-card font-display font-bold text-text">
              {group.name}
              <span className="t-meta font-semibold tabular-nums text-text-muted">{group.items.length}</span>
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {group.items.map((c) => (
                <CategoryCard
                  key={c.id}
                  category={c}
                  selection={selection}
                  departmentNames={departmentNames}
                  usage={usageById.get(c.id)}
                  busy={(updateMut.isPending && updateMut.variables?.id === c.id) || (deleteMut.isPending && deleteMut.variables?.id === c.id)}
                  onEdit={setEditingCategory}
                  onToggle={toggleActive}
                  onRemove={user?.role === "ADMIN" ? (category) => { void remove(category); } : undefined}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  };

  const activeModal = showForm || editingCategory;

  const moreItems: DropdownAction[] = [
    ...(missingStarter > 0 && categories.length > 0 ? [{ label: `Add the usual categories (${missingStarter})`, icon: ListPlus, onClick: () => setShowStarter(true) }] : []),
    ...(categories.length > 0 ? [{ label: "Export to Excel", icon: Download, onClick: () => exportFile.mutate("xlsx") }] : []),
    ...(categories.length > 0 && user?.role === "ADMIN" ? [{ label: "Remove all categories", icon: Trash2, variant: "destructive" as const, separatorBefore: true, onClick: () => { void replaceAll(); } }] : []),
  ];

  const canSelect = user?.role === "ADMIN" && categories.length > 0;

  const selectBar = (
    <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
      <span className="t-meta font-display font-semibold tabular-nums text-text-secondary" aria-live="polite">{selectedIds.size} selected</span>
      <Button variant="outline" size="sm" onClick={toggleSelectAll} className="h-9 font-display font-semibold">
        {allShownSelected ? "Clear all" : "Select all"}
      </Button>
      <Button
        variant="danger"
        size="sm"
        disabled={selectedIds.size === 0}
        isLoading={clearMut.isPending}
        onClick={() => { void removeMany(categories.filter((c) => selectedIds.has(c.id)), false); }}
        className="h-9 font-display font-semibold"
      >
        {!clearMut.isPending && <Trash2 size={15} aria-hidden />}
        Delete{selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
      </Button>
      <Button variant="outline" size="sm" onClick={exitSelectMode} aria-label="Cancel selection" className="h-9 font-display font-semibold">
        <X size={16} aria-hidden />
        Cancel
      </Button>
    </div>
  );

  const actions = selectMode ? selectBar : (
    <div className="flex items-center gap-2 sm:ml-auto">
      {tab === "list" && canSelect && (
        <Button variant="outline" size="sm" onClick={() => setSelectMode(true)} className="hidden h-9 md:inline-flex font-display font-semibold">
          <ListChecks size={16} aria-hidden />
          Select
        </Button>
      )}
      {tab === "list" && (
        <Button variant="outline" size="sm" onClick={() => setShowImport(true)} className="hidden h-9 md:inline-flex font-display font-semibold">
          <FileUp size={16} aria-hidden />
          Import from file
        </Button>
      )}
      {tab === "list" && moreItems.length > 0 && (
        <Dropdown
          align="end"
          items={moreItems}
          trigger={
            <button
              type="button"
              aria-label="More category actions"
              disabled={clearMut.isPending || exportFile.isPending}
              className="hidden size-9 cursor-pointer items-center justify-center rounded-lg border border-border/60 bg-surface text-text-muted outline-none transition-colors duration-150 hover:border-border-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:opacity-50 md:flex"
            >
              <MoreHorizontal className="size-4" aria-hidden />
            </button>
          }
        />
      )}
      {tab === "list" && <CreateButton label="New category" onClick={() => setShowForm(true)} className="hidden md:inline-flex" />}
    </div>
  );

  return (
    <div className="flex flex-col gap-3 w-full">
      <div className="flex flex-wrap items-center gap-2">
        {canSeeReport && <PeriodTabControl value={tab} options={TAB_OPTIONS} labels={TAB_LABELS} onChange={setTab} />}
        {actions}
      </div>

      {tab === "tat" && canSeeReport ? (
        <Suspense fallback={<Skeleton className="h-40 rounded-2xl" />}>
          <CategoryTatPanel />
        </Suspense>
      ) : (
        <>
          <CategoryStats
            counts={{ total: categories.length, active: activeCount, inactive: categories.length - activeCount, headPicks: headPicksCount }}
            active={FILTER_TO_STAT[status] ?? null}
            onToggle={(key) => setStatus(STAT_TO_FILTER[key] === status ? "all" : STAT_TO_FILTER[key])}
            isLoading={isPending}
            error={isError}
            onRetry={() => { void refetch(); }}
          />

          {categories.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-44 sm:max-w-64">
                <Input
                  id="category-search"
                  type="search"
                  icon={Search}
                  aria-label="Search categories"
                  placeholder="Search categories..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              {departmentOptions.length > 2 && (
                <div className="w-full sm:w-52">
                  <SelectDropdown aria-label="Filter by department" value={departmentId} options={departmentOptions} onChange={setDepartmentId} />
                </div>
              )}
              <div className="sm:ml-auto">
                <ViewToggle iconOnly tabs={VIEW_TABS} value={view} onChange={setView} storageKey="view:categories" />
              </div>
            </div>
          )}

          {renderContent()}
        </>
      )}

      {tab === "list" && (
        <Fab
          sheetTitle="Create"
          actions={[
            { key: "new", label: "New category", description: "Set the team, people, priority and due time", icon: Plus, onClick: () => setShowForm(true) },
            { key: "import", label: "Import from a file", description: "Add categories and sub categories from Excel or CSV", icon: FileUp, onClick: () => setShowImport(true) },
            ...(categories.length > 0 ? [{ key: "export", label: "Export to Excel", description: "Download every category in the same format the import reads", icon: Download, onClick: () => exportFile.mutate("xlsx") }] : []),
            ...(missingStarter > 0 ? [{ key: "usual", label: "Add the usual categories", description: `${missingStarter} ready to add, pick the team for each`, icon: ListPlus, onClick: () => setShowStarter(true) }] : []),
          ]}
        />
      )}

      {activeModal && (
        <Suspense fallback={null}>
          <CategoryForm onClose={closeForm} category={editingCategory ?? undefined} />
        </Suspense>
      )}
      {showImport && (
        <Suspense fallback={null}>
          <ImportCategoriesModal onClose={() => setShowImport(false)} />
        </Suspense>
      )}
      {showStarter && (
        <Suspense fallback={null}>
          <StarterCategoriesModal onClose={() => setShowStarter(false)} />
        </Suspense>
      )}
    </div>
  );
};

const CategoryGridSkeleton = () => (
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3" aria-hidden>
    {Array.from({ length: 6 }).map((_, i) => (
      <div key={i} className={`${ENTITY_CARD_CLASS} justify-start gap-3`}>
        <div className="flex items-start gap-3">
          <Skeleton className="size-10 rounded-xl shrink-0" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
        <Skeleton className="h-6 w-28 rounded-full" />
        <Skeleton className="h-7 w-40" />
      </div>
    ))}
  </div>
);

import { useState, useMemo, useCallback, useEffect, lazy, Suspense } from "react";
import { preloadWhenIdle } from "../../../lib/preloadWhenIdle";
import { useSearchParams } from "react-router";
import { cn } from "@/lib/utils";
import { Plus, Inbox } from "lucide-react";
import type { Department } from "../../../api/departments";
import { DepartmentCard } from "./DepartmentCard";
import { DepartmentTable } from "./DepartmentTable";
import {
useUsersQuery,
useUpdateDepartmentMutation,
useDeleteDepartmentMutation,
} from "../hook";
import { useDepartmentsQuery, useStoresQuery } from "../../tickets/hook";
import { countPeopleBy, hasPeople, NOBODY, peopleText, withSubDepartments } from "../orgCounts";
import { departmentPath, groupByStore, nestDepartments } from "../../departments/departmentOptions";
import { matchesTerms, searchTerms } from "../../../components/dropdown/optionFilter";
import { OptionSection, OptionSelect } from "../../../components/optionsSheet";
import { useMediaQuery } from "../../../lib/useMediaQuery";
import { OrgGroup, OrgGroupSkeleton } from "../directory/OrgGroup";
import { OrgStatusSection, OrgTableSkeleton, OrgToolbar } from "../directory/OrgToolbar";
import { DIRECTORY_VIEW_TABS, useDirectoryView } from "../directory/useDirectoryView";
import { useOrgList } from "../directory/useOrgList";
import { facesBy, type Face } from "../orgFaces";
import { useMonthScores } from "../directory/orgScoreData";
import { useAuth } from "../../../context/AuthContext";
import {
Button,
Combobox,
EmptyState,
FormChunkFallback,
FormLoadError,
InlineError,
LoadIn,
PageNav,
useConfirm,
} from "../../../components";
import { useViewSwap } from '@/lib/useViewSwap';
import { changeUrlParams } from '@/lib/changeUrlParams';

type SortKey = "name" | "members";
const SORT_LABEL: Record<SortKey, string> = { name: "Name A-Z", members: "Members, most first" };
const NOUN = ["department", "departments"] as const;
const departmentsText = (list: readonly Department[]) => {
  const subs = list.filter((d) => d.parentId).length;
  const main = list.length - subs;
  const text = [main > 0 && `${main} ${main === 1 ? NOUN[0] : NOUN[1]}`, subs > 0 && subsText(subs)].filter(Boolean).join(', ');
  return text || `0 ${NOUN[1]}`;
};
const subsText = (n: number) => `${n} ${n === 1 ? 'sub-department' : 'sub-departments'}`;
/** The full name carries the store, so "rohru sales" finds Sales in Rohru. */
const matches = (d: Department, needle: string) => matchesTerms(d.name.toLowerCase(), searchTerms(needle));

/** The same small cards as Users and Stores, as a divided list on a phone. */
const DEPARTMENT_GRID = 'sm:grid sm:grid-cols-[repeat(auto-fill,minmax(max(13rem,(100%-3.1rem)/5),1fr))] sm:gap-3';

const NO_FACES: Face[] = [];

/** What the form opens on: a department to edit, or the store or department a new one goes under. */
type FormTarget = { department?: Department; storeId?: string; parent?: Department };

const loadDepartmentForm = () => import("./DepartmentForm");

const DepartmentForm = lazy(() =>
  loadDepartmentForm().then(module => ({ default: module.DepartmentForm })).catch(() => ({
    default: FormLoadError,
  }))
);

export const DepartmentList = () => {
  useEffect(() => preloadWhenIdle(loadDepartmentForm), []);
  const [form, setForm] = useState<FormTarget | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useDirectoryView();
  const { stageRef, swapView } = useViewSwap(view, setView);
  const isNarrow = useMediaQuery('(max-width: 639px)');
  const showTable = view === 'table' && !isNarrow;

  const { data: allDepartments, isPending, isError, refetch } = useDepartmentsQuery();
  const { data: stores, isPending: storesPending, isError: storesError, refetch: refetchStores } = useStoresQuery();
  const storeId = searchParams.get('store') ?? '';
  const setStoreId = useCallback((next: string) => changeUrlParams(setSearchParams, (params) => {
    if (next) params.set('store', next);
    else params.delete('store');
  }), [setSearchParams]);
  const departments = useMemo(
    () => (allDepartments ?? []).filter((d) => !storeId || d.storeId === storeId),
    [allDepartments, storeId],
  );
  const { data: users, isError: usersError, refetch: refetchUsers } = useUsersQuery();
  const updateMut = useUpdateDepartmentMutation();
  const deleteMut = useDeleteDepartmentMutation();
  const { mutate: updateDepartment } = updateMut;
  const { mutate: deleteDepartment } = deleteMut;
  const confirm = useConfirm();
  const { user } = useAuth();
  const canDelete = user?.role === "ADMIN";

  const memberCounts = useMemo(() => (users ? countPeopleBy(users, 'departmentId') : undefined), [users]);

  const totalCounts = useMemo(() => memberCounts && withSubDepartments(memberCounts, allDepartments ?? []), [memberCounts, allDepartments]);
  const subCountOf = useCallback((id: string) => (allDepartments ?? []).filter((d) => d.parentId === id).length, [allDepartments]);

  const facesByDepartment = useMemo(() => (users ? facesBy(users, 'departmentId') : undefined), [users]);

  const scores = useMonthScores('department');
  const scoreWindow = useMemo(() => ({ from: scores.from, to: scores.to, failed: scores.failed }), [scores.from, scores.to, scores.failed]);

  const storeNameById = useMemo(() => {
    const names = new Map<string, string>();
    (stores ?? []).forEach(s => names.set(s.id, s.name));
    return names;
  }, [stores]);

  const sorters = useMemo<Record<SortKey, ((a: Department, b: Department) => number) | null>>(() => ({
    name: null,
    members: (a, b) => (totalCounts?.get(b.id)?.active ?? 0) - (totalCounts?.get(a.id)?.active ?? 0),
  }), [totalCounts]);
  const list = useOrgList({
    items: departments,
    matches,
    sorters,
    noun: NOUN,
    scope: { active: !!storeId, clear: () => setStoreId(''), total: allDepartments?.length ?? 0 },
  });
  const { filtered, narrowed } = list;

  // A store with no departments yet still shows, with a way to add the first, until a search or filter is on.
  const groups = useMemo(
    () => groupByStore(filtered, stores ?? [])
      .filter((g) => g.departments.length > 0 || (!narrowed && !!g.store?.isActive))
      .map((g) => {
        const branches = nestDepartments(g.departments);
        // Those with sub-departments take the full width, so they come first and leave no holes in the grid.
        return { ...g, branches: [...branches.filter((b) => b.subs.length > 0), ...branches.filter((b) => b.subs.length === 0)] };
      }),
    [filtered, narrowed, stores],
  );

  const toggleActive = useCallback(async (department: Department) => {
    if (department.isActive) {
      const subs = subCountOf(department.id);
      const ok = await confirm({
        title: `Deactivate ${department.name}?`,
        description: `${subs > 0 ? `It and its ${subsText(subs)}` : 'It'} will be hidden from pickers. People and past records stay as they are.`,
        confirmLabel: 'Deactivate',
        variant: 'danger',
      });
      if (!ok) return;
    }
    updateDepartment({ id: department.id, payload: { isActive: !department.isActive } });
  }, [confirm, subCountOf, updateDepartment]);

  const handleDelete = useCallback(async (department: Department) => {
    const count = memberCounts?.get(department.id);
    const subs = subCountOf(department.id);

    if (subs > 0) {
      await confirm({
        title: `${department.name} has ${subsText(subs)}`,
        description: 'Delete them or move them somewhere else first.',
        confirmLabel: 'Got it',
        cancelLabel: 'Close',
      });
      return;
    }

    if (count && hasPeople(count)) {
      const total = count.active + count.inactive;
      const stranded = `${peopleText(count)} ${total === 1 ? 'is' : 'are'} in this department. Move them first, or they will be left without one.`;
      if (department.isActive) {
        const ok = await confirm({
          title: `${department.name} still has people`,
          description: `${stranded} You can deactivate it instead to hide it from pickers.`,
          confirmLabel: 'Deactivate instead',
          cancelLabel: 'Close',
        });
        if (ok) updateDepartment({ id: department.id, payload: { isActive: false } });
      } else {
        await confirm({
          title: `${department.name} still has people`,
          description: stranded,
          confirmLabel: 'Got it',
          cancelLabel: 'Close',
        });
      }
      return;
    }

    const ok = await confirm({
      title: `Delete ${department.name}?`,
      description: count
        ? 'Nobody is in this department. This permanently removes it and cannot be undone.'
        : 'This permanently removes the department and cannot be undone. If people are still in it, we will let you know.',
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (ok) deleteDepartment(department.id);
  }, [memberCounts, subCountOf, confirm, updateDepartment, deleteDepartment]);

  const closeForm = useCallback(() => setForm(null), []);
  const editDepartment = useCallback((department: Department) => setForm({ department }), []);

  const addSubDepartment = useCallback((parent: Department) => setForm({ parent }), []);

  const renderCard = (d: Department, title: string) => (
    <DepartmentCard
      department={d}
      title={title}
      people={totalCounts ? (totalCounts.get(d.id) ?? NOBODY) : usersError ? null : undefined}
      faces={facesByDepartment ? (facesByDepartment.get(d.id) ?? NO_FACES) : undefined}
      score={scores.byId ? (scores.byId.get(d.id) ?? null) : scores.failed ? null : undefined}
      scoreWindow={scoreWindow}
      busy={(updateMut.isPending && updateMut.variables?.id === d.id) || (deleteMut.isPending && deleteMut.variables === d.id)}
      isDeleting={deleteMut.isPending && deleteMut.variables === d.id}
      onToggleActive={toggleActive}
      onEdit={editDepartment}
      onDelete={canDelete ? handleDelete : undefined}
      onAddSub={!d.parentId && d.isActive ? addSubDepartment : undefined}
    />
  );

  const renderContent = () => {
    if (isPending || storesPending) {
      if (showTable) return <OrgTableSkeleton />;
      return (
        <div role="status" aria-label="Loading departments" className="flex flex-col gap-3">
          <OrgGroupSkeleton />
          <OrgGroupSkeleton />
        </div>
      );
    }

    if (!allDepartments || !stores) {
      return (
        <InlineError
          message="Couldn't load departments. Check your connection and try again."
          onRetry={() => { if (isError) refetch(); if (storesError) refetchStores(); }}
        />
      );
    }

    if (allDepartments.length === 0) {
      return (
        <EmptyState
          icon={Inbox}
          title="No departments yet"
          description="Departments sit inside your stores, like Sales in Rohru. They group your people and decide who sees which checklists."
          action={{ label: 'New department', icon: Plus, onClick: () => setForm({}), desktopOnly: true }}
        />
      );
    }

    if (filtered.length === 0) {
      return (
        <EmptyState
          icon={Inbox}
          title="No departments match"
          description="Try a different search or clear the filters."
          action={{ label: 'Clear filters', onClick: list.toolbar.onClearFilters }}
        />
      );
    }

    if (showTable) {
      return (
        <DepartmentTable
          departments={list.pageItems}
          storeNameById={storeNameById}
          memberCounts={totalCounts}
          membersFailed={usersError}
          facesByDepartment={facesByDepartment}
          scoreById={scores.byId}
          scoreWindow={scoreWindow}
          updatingId={updateMut.isPending ? updateMut.variables?.id : undefined}
          deletingId={deleteMut.isPending ? deleteMut.variables : undefined}
          onToggleActive={toggleActive}
          onEdit={editDepartment}
          onDelete={canDelete ? handleDelete : undefined}
        />
      );
    }

    return (
      <LoadIn className="flex flex-col gap-3">
        {groups.map(({ id, name, store, departments: inStore, branches }) => (
          <OrgGroup
            key={id ?? 'company'}
            storeId={id}
            title={name}
            note={store && !store.isActive ? `${departmentsText(inStore)}, store inactive` : id ? departmentsText(inStore) : `${departmentsText(inStore)}, not tied to one store`}
            muted={store ? !store.isActive : false}
            action={(
              <Button variant="ghost" size="sm" onClick={() => setForm({ storeId: id ?? undefined })} aria-label={`Add a department to ${name}`} className="shrink-0 pointer-coarse:min-h-11">
                <Plus aria-hidden />
                Add
              </Button>
            )}
          >
            {inStore.length === 0 ? (
              <p className="px-3 py-4 t-meta text-text-muted sm:px-4">No departments here yet. Add the first one, like Sales or Accounts.</p>
            ) : (
              <ul className={cn('flex flex-col divide-y divide-border/50', DEPARTMENT_GRID, 'sm:divide-y-0 sm:p-3')}>
                {branches.map(({ department, subs }) => (
                  <li key={department.id} className={cn('grid min-w-0', subs.length > 0 && 'sm:col-span-full sm:gap-3')}>
                    {renderCard(department, departmentPath(department))}
                    {subs.length > 0 && (
                      <ul
                        aria-label={`Sub-departments of ${department.name}`}
                        className={cn('ml-7 flex flex-col divide-y divide-border/50 border-l-2 border-border sm:ml-5', DEPARTMENT_GRID, 'sm:divide-y-0 sm:pl-4')}
                      >
                        {subs.map((sub) => <li key={sub.id} className="grid min-w-0">{renderCard(sub, sub.shortName)}</li>)}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </OrgGroup>
        ))}
      </LoadIn>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <OrgToolbar
        searchLabel="Search departments"
        searchPlaceholder="Search departments"
        {...list.toolbar}
        views={{ tabs: DIRECTORY_VIEW_TABS, value: view, onChange: swapView, storageKey: 'view:directory' }}
        newLabel="New department"
        onNew={() => setForm({ storeId: storeId || undefined })}
        onPreloadForm={loadDepartmentForm}
      >
        <OptionSection label="Store">
          <Combobox
            id="department-store-filter"
            label="Store"
            value={storeId}
            onChange={setStoreId}
            options={(stores ?? []).map((s) => ({ value: s.id, label: s.name }))}
            emptyOptionLabel="All stores"
            placeholder="Search stores..."
          />
        </OptionSection>
        <OrgStatusSection value={list.status} onChange={list.changeStatus} counts={list.statusCounts} />
        <OptionSection label="Sort by">
          <OptionSelect labels={SORT_LABEL} value={list.sort} onChange={list.changeSort} />
        </OptionSection>
      </OrgToolbar>

      {isError && allDepartments && (
        <InlineError message="Couldn't refresh departments. Showing the last list we loaded." onRetry={() => refetch()} />
      )}
      {usersError && !users && (
        <InlineError message="Member counts aren't loading." onRetry={() => refetchUsers()} />
      )}

      <div ref={stageRef} className="relative flex flex-col gap-3">{renderContent()}</div>

      {showTable && list.pageNav.totalPages > 1 && <PageNav {...list.pageNav} className="pt-1" />}

      {form && (
        <Suspense fallback={<FormChunkFallback />}>
          <DepartmentForm onClose={closeForm} department={form.department} parent={form.parent} prefillStoreId={form.storeId} />
        </Suspense>
      )}
    </div>
  );
};

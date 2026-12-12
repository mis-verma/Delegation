import { useState, useMemo, useCallback, useEffect, lazy, Suspense } from "react";
import { preloadWhenIdle } from "../../../lib/preloadWhenIdle";
import { Plus, Inbox, ArrowDownAZ, Users, type LucideIcon } from "lucide-react";
import type { Department } from "../../../api/departments";
import { DepartmentCard, DepartmentCardSkeleton } from "./DepartmentCard";
import { DepartmentTable } from "./DepartmentTable";
import {
  useUsersQuery,
  useUpdateDepartmentMutation,
  useDeleteDepartmentMutation,
} from "../hook";
import { useDepartmentsQuery, useStoresQuery } from "../../tickets/hook";
import { countPeopleBy, hasPeople, peopleText } from "../orgCounts";
import { OptionSection, OptionSelect } from "../../../components/optionsSheet";
import { useMediaQuery } from "../../../lib/useMediaQuery";
import { OrgStatusSection, OrgTableSkeleton, OrgToolbar } from "../directory/OrgToolbar";
import { useDirectoryView } from "../directory/useDirectoryView";
import { useOrgList } from "../directory/useOrgList";
import { isDepartmentHead } from "../orgStructure/orgStructureDisplay";
import { useMonthScores } from "../directory/orgScoreData";
import { useAuth } from "../../../context/AuthContext";
import {
  EmptyState,
  FormChunkFallback,
  FormLoadError,
  InlineError,
  PageNav,
  useConfirm,
} from "../../../components";

type SortKey = "name" | "members";
const SORT_LABEL: Record<SortKey, string> = { name: "Name A-Z", members: "Members, most first" };
const SORT_ICON: Record<SortKey, LucideIcon> = { name: ArrowDownAZ, members: Users };

const SKELETON_COUNT = 6;
const GRID_CLASS = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 min-[112rem]:grid-cols-4 gap-3";
const NOUN = ["department", "departments"] as const;

const loadDepartmentForm = () => import("./DepartmentForm");

const DepartmentForm = lazy(() =>
  loadDepartmentForm().then(module => ({ default: module.DepartmentForm })).catch(() => ({
    default: FormLoadError,
  }))
);

export const DepartmentList = () => {
  useEffect(() => preloadWhenIdle(loadDepartmentForm), []);
  const [showForm, setShowForm] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(null);
  const [view, setView] = useDirectoryView();
  const isNarrow = useMediaQuery('(max-width: 639px)');
  const showTable = view === 'table' && !isNarrow;

  const { data: allDepartments, isPending, isError, refetch } = useDepartmentsQuery();
  const departments = useMemo(() => allDepartments ?? [], [allDepartments]);
  const { data: users, isError: usersError, refetch: refetchUsers } = useUsersQuery();
  const { data: stores } = useStoresQuery();
  const updateMut = useUpdateDepartmentMutation();
  const deleteMut = useDeleteDepartmentMutation();
  const { mutate: updateDepartment } = updateMut;
  const { mutate: deleteDepartment } = deleteMut;
  const confirm = useConfirm();
  const { user } = useAuth();
  const canDelete = user?.role === "ADMIN";

  const memberCounts = useMemo(() => (users ? countPeopleBy(users, 'departmentId') : undefined), [users]);

  const headByDepartment = useMemo(() => {
    if (!users) return undefined;
    const heads = new Map<string, string>();
    users
      .filter(u => u.departmentId && isDepartmentHead(u))
      .sort((a, b) => a.firstName.localeCompare(b.firstName))
      .forEach(u => { if (!heads.has(u.departmentId as string)) heads.set(u.departmentId as string, `${u.firstName} ${u.lastName ?? ''}`.trim()); });
    return heads;
  }, [users]);

  const scores = useMonthScores('department');
  const scoreWindow = useMemo(() => ({ from: scores.from, to: scores.to, failed: scores.failed }), [scores.from, scores.to, scores.failed]);

  const storeNameById = useMemo(() => {
    const names = new Map<string, string>();
    (stores ?? []).forEach(s => names.set(s.id, s.name));
    return names;
  }, [stores]);

  const sorters = useMemo<Record<SortKey, ((a: Department, b: Department) => number) | null>>(() => ({
    name: null,
    members: (a, b) => (memberCounts?.get(b.id)?.active ?? 0) - (memberCounts?.get(a.id)?.active ?? 0),
  }), [memberCounts]);
  const matches = useCallback(
    (d: Department, needle: string) => d.name.toLowerCase().includes(needle) || (!!d.storeId && (storeNameById.get(d.storeId) ?? '').toLowerCase().includes(needle)),
    [storeNameById],
  );
  const list = useOrgList({ items: departments, matches, sorters, noun: NOUN });
  const { pageItems: pageDepartments } = list;

  const toggleActive = useCallback(async (department: Department) => {
    if (department.isActive) {
      const ok = await confirm({
        title: `Deactivate ${department.name}?`,
        description: 'It will be hidden from pickers. People and past records stay as they are.',
        confirmLabel: 'Deactivate',
        variant: 'danger',
      });
      if (!ok) return;
    }
    updateDepartment({ id: department.id, payload: { isActive: !department.isActive } });
  }, [confirm, updateDepartment]);

  const handleDelete = useCallback(async (department: Department) => {
    const count = memberCounts?.get(department.id);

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
  }, [memberCounts, confirm, updateDepartment, deleteDepartment]);

  const closeForm = useCallback(() => {
    setShowForm(false);
    setEditingDepartment(null);
  }, []);

  const renderContent = () => {
    if (isPending) {
      if (showTable) return <OrgTableSkeleton />;
      return (
        <div className={GRID_CLASS}>
          {Array.from({ length: SKELETON_COUNT }).map((_, i) => <DepartmentCardSkeleton key={i} />)}
        </div>
      );
    }

    if (isError && !allDepartments) {
      return <InlineError message="Couldn't load departments. Check your connection and try again." onRetry={() => refetch()} />;
    }

    if (list.filtered.length === 0) {
      return departments.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No departments yet"
          description="Departments group your people and decide who sees which checklists. Create the first one to get started."
          action={{ label: 'New department', icon: Plus, onClick: () => setShowForm(true) }}
        />
      ) : (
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
          departments={pageDepartments}
          storeNameById={stores ? storeNameById : undefined}
          memberCounts={memberCounts}
          membersFailed={usersError}
          headByDepartment={headByDepartment}
          scoreById={scores.byId}
          scoreWindow={scoreWindow}
          updatingId={updateMut.isPending ? updateMut.variables?.id : undefined}
          deletingId={deleteMut.isPending ? deleteMut.variables : undefined}
          onToggleActive={toggleActive}
          onEdit={setEditingDepartment}
          onDelete={canDelete ? handleDelete : undefined}
        />
      );
    }

    return (
      <div className={GRID_CLASS}>
        {pageDepartments.map(d => {
          const count = memberCounts?.get(d.id);
          return (
            <DepartmentCard
              key={d.id}
              department={d}
              storeLabel={d.storeId ? (stores ? (storeNameById.get(d.storeId) ?? 'Unknown store') : undefined) : null}
              activeCount={memberCounts ? (count?.active ?? 0) : usersError ? null : undefined}
              inactiveCount={count?.inactive ?? 0}
              headName={headByDepartment ? (headByDepartment.get(d.id) ?? null) : undefined}
              score={scores.byId ? (scores.byId.get(d.id) ?? null) : scores.failed ? null : undefined}
              scoreWindow={scoreWindow}
              isUpdating={updateMut.isPending && updateMut.variables?.id === d.id}
              isDeleting={deleteMut.isPending && deleteMut.variables === d.id}
              onToggleActive={toggleActive}
              onEdit={setEditingDepartment}
              onDelete={canDelete ? handleDelete : undefined}
            />
          );
        })}
      </div>
    );
  };

  const activeModal = showForm || editingDepartment;

  return (
    <div className="flex flex-col gap-3">
      <OrgToolbar
        searchLabel="Search departments"
        searchPlaceholder="Search departments"
        {...list.toolbar}
        view={view}
        onView={setView}
        newLabel="New department"
        onNew={() => setShowForm(true)}
        onPreloadForm={loadDepartmentForm}
      >
        <OrgStatusSection value={list.status} onChange={list.changeStatus} counts={list.statusCounts} />
        <OptionSection icon={ArrowDownAZ} label="Sort by">
          <OptionSelect labels={SORT_LABEL} icons={SORT_ICON} value={list.sort} onChange={list.changeSort} />
        </OptionSection>
      </OrgToolbar>

      {isError && allDepartments && (
        <InlineError message="Couldn't refresh departments. Showing the last list we loaded." onRetry={() => refetch()} />
      )}
      {usersError && !users && (
        <InlineError message="Member counts aren't loading." onRetry={() => refetchUsers()} />
      )}

      {renderContent()}

      {list.pageNav.totalPages > 1 && <PageNav {...list.pageNav} className="pt-1" />}

      {activeModal && (
        <Suspense fallback={<FormChunkFallback />}>
          <DepartmentForm
            onClose={closeForm}
            department={editingDepartment ?? undefined}
          />
        </Suspense>
      )}
    </div>
  );
};

import { useState, useMemo, useCallback, useEffect, lazy, Suspense } from 'react';
import { preloadWhenIdle } from '../../../lib/preloadWhenIdle';
import { useAuth } from '../../../context/AuthContext';
import { Plus, Store as StoreIcon } from 'lucide-react';
import { OptionSection, OptionSelect } from '../../../components/optionsSheet';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { OrgStatusSection, OrgTableSkeleton, OrgToolbar } from '../directory/OrgToolbar';
import { DIRECTORY_VIEW_TABS, useDirectoryView } from '../directory/useDirectoryView';
import { useOrgList } from '../directory/useOrgList';
import { useMonthScores } from '../directory/orgScoreData';
import {
SMALL_CARD_GRID,
EmptyState,
FormChunkFallback,
FormLoadError,
InlineError,
LoadIn,
PageNav,
useConfirm,
} from '../../../components';
import { useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { useUsersQuery, useUpdateStoreMutation, useDeleteStoreMutation } from '../hook';
import { facesBy } from '../orgFaces';
import { countPeopleBy, hasPeople, peopleText } from '../orgCounts';
import { departmentsInOrder } from '../../departments/departmentOptions';
import { StoreCard, StoreCardSkeleton } from './StoreCard';
import { StoreTable } from './StoreTable';
import type { Store } from '../../../api/stores';
import { useViewSwap } from '@/lib/useViewSwap';

type SortKey = 'name' | 'staff' | 'departments';
const SORT_LABEL: Record<SortKey, string> = { name: 'Name A-Z', staff: 'Staff, most first', departments: 'Departments, most first' };
const SKELETON_COUNT = 6;
const NOUN = ['store', 'stores'] as const;
const matches = (st: Store, needle: string) => [st.name, st.code, st.address].some((v) => (v ?? '').toLowerCase().includes(needle));

const loadStoreForm = () => import('./StoreForm');

const StoreForm = lazy(() =>
  loadStoreForm().then(module => ({ default: module.StoreForm })).catch(() => ({
    default: FormLoadError,
  }))
);

export const StoreList = () => {
  useEffect(() => preloadWhenIdle(loadStoreForm), []);
  const [showForm, setShowForm] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const [view, setView] = useDirectoryView();
  const { stageRef, swapView } = useViewSwap(view, setView);
  const isNarrow = useMediaQuery('(max-width: 639px)');
  const showTable = view === 'table' && !isNarrow;

  const { data: allStores, isPending, isError, refetch } = useStoresQuery();
  const stores = useMemo(() => allStores ?? [], [allStores]);
  const { data: users, isError: usersError, refetch: refetchUsers } = useUsersQuery();
  const { data: departments } = useDepartmentsQuery();
  const updateMut = useUpdateStoreMutation();
  const deleteMut = useDeleteStoreMutation();
  const isAdminUser = useAuth().user?.role === 'ADMIN';
  const { mutate: updateStore } = updateMut;
  const { mutate: deleteStore } = deleteMut;
  const confirm = useConfirm();

  const memberCounts = useMemo(() => (users ? countPeopleBy(users, 'storeId') : undefined), [users]);

  const facesByStore = useMemo(() => (users ? facesBy(users, 'storeId') : undefined), [users]);

  const managerNameOf = useCallback((store: Store) => {
    const person = store.managerId ? users?.find((u) => u.id === store.managerId) : undefined;
    return person && `${person.firstName} ${person.lastName ?? ''}`.trim();
  }, [users]);

  const departmentsByStore = useMemo(
    () => departments && new Map(departmentsInOrder(departments, stores).map((g) => [g.id, g.departments])),
    [departments, stores],
  );

  const scores = useMonthScores('store');
  const scoreWindow = useMemo(() => ({ from: scores.from, to: scores.to, failed: scores.failed }), [scores.from, scores.to, scores.failed]);

  const sorters = useMemo<Record<SortKey, ((a: Store, b: Store) => number) | null>>(() => ({
    name: null,
    staff: (a, b) => (memberCounts?.get(b.id)?.active ?? 0) - (memberCounts?.get(a.id)?.active ?? 0),
    departments: (a, b) => (departmentsByStore?.get(b.id)?.length ?? 0) - (departmentsByStore?.get(a.id)?.length ?? 0),
  }), [memberCounts, departmentsByStore]);
  const list = useOrgList({ items: stores, matches, sorters, noun: NOUN });
  const { pageItems: pageStores } = list;

  const toggleActive = useCallback(async (store: Store) => {
    if (store.isActive) {
      const ok = await confirm({
        title: `Deactivate ${store.name}?`,
        description: 'It will be hidden from pickers and left out of checklist reports. People and past records stay as they are.',
        confirmLabel: 'Deactivate',
        variant: 'danger',
      });
      if (!ok) return;
    }
    updateStore({ id: store.id, payload: { isActive: !store.isActive } });
  }, [confirm, updateStore]);

  const handleDelete = useCallback(async (store: Store) => {
    const people = memberCounts?.get(store.id);
    const deptCount = departmentsByStore?.get(store.id)?.length ?? 0;
    const peopleKnown = !!memberCounts && !!departmentsByStore;

    if ((people && hasPeople(people)) || deptCount > 0) {
      const parts: string[] = [];
      if (deptCount > 0) parts.push(`${deptCount} ${deptCount === 1 ? 'department' : 'departments'}`);
      if (people && hasPeople(people)) parts.push(peopleText(people));
      const held = `${store.name} still has ${parts.join(' and ')}. Move them first.`;
      if (store.isActive) {
        const ok = await confirm({
          title: `${store.name} is not empty`,
          description: `${held} Or deactivate the store to hide it from pickers.`,
          confirmLabel: 'Deactivate instead',
          cancelLabel: 'Close',
        });
        if (ok) updateStore({ id: store.id, payload: { isActive: false } });
      } else {
        await confirm({
          title: `${store.name} is not empty`,
          description: held,
          confirmLabel: 'Got it',
          cancelLabel: 'Close',
        });
      }
      return;
    }

    const ok = await confirm({
      title: `Delete ${store.name}?`,
      description: peopleKnown
        ? 'No departments or people are tied to this store. This permanently removes it and cannot be undone.'
        : 'This permanently removes the store and cannot be undone. If departments or people are still tied to it, we will let you know.',
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (ok) deleteStore(store.id);
  }, [memberCounts, departmentsByStore, confirm, updateStore, deleteStore]);

  const closeForm = useCallback(() => {
    setShowForm(false);
    setEditingStore(null);
  }, []);

  const activeModal = showForm || editingStore;

  const renderContent = () => {
    if (isPending) return showTable ? <OrgTableSkeleton /> : (
      <div className={SMALL_CARD_GRID}>
        {Array.from({ length: SKELETON_COUNT }).map((_, i) => <StoreCardSkeleton key={i} />)}
      </div>
    );

    if (isError && !allStores) return (
      <InlineError message="Couldn't load stores. Check your connection and try again." onRetry={() => refetch()} />
    );

    if (list.filtered.length === 0) {
      return stores.length === 0 ? (
        <EmptyState
          icon={StoreIcon}
          title="No stores yet"
          description="Add your first store before setting up recurring checklists. Every checklist runs in one or more stores."
          action={{ label: 'New store', icon: Plus, onClick: () => setShowForm(true), desktopOnly: true }}
        />
      ) : (
        <EmptyState
          icon={StoreIcon}
          title="No stores match"
          description="Try a different search or clear the filters."
          action={{ label: 'Clear filters', onClick: list.toolbar.onClearFilters }}
        />
      );
    }

    if (showTable) {
      return (
        <StoreTable
          stores={pageStores}
          memberCounts={memberCounts}
          membersFailed={usersError}
          managerNameOf={managerNameOf}
          departmentsByStore={departmentsByStore}
          scoreById={scores.byId}
          scoreWindow={scoreWindow}
          updatingId={updateMut.isPending ? updateMut.variables?.id : undefined}
          deletingId={deleteMut.isPending ? deleteMut.variables : undefined}
          onToggleActive={toggleActive}
          onEdit={setEditingStore}
          onDelete={isAdminUser ? handleDelete : undefined}
        />
      );
    }

    return (
      <LoadIn className={SMALL_CARD_GRID}>
        {pageStores.map(s => {
          const count = memberCounts?.get(s.id);
          return (
            <StoreCard
              key={s.id}
              store={s}
              activeCount={memberCounts ? (count?.active ?? 0) : usersError ? null : undefined}
              inactiveCount={count?.inactive ?? 0}
              departments={departmentsByStore?.get(s.id)}
              faces={facesByStore?.get(s.id)}
              managerName={managerNameOf(s)}
              score={scores.byId ? (scores.byId.get(s.id) ?? null) : scores.failed ? null : undefined}
              scoreWindow={scoreWindow}
              isUpdating={updateMut.isPending && updateMut.variables?.id === s.id}
              isDeleting={deleteMut.isPending && deleteMut.variables === s.id}
              onToggleActive={toggleActive}
              onEdit={setEditingStore}
              onDelete={isAdminUser ? handleDelete : undefined}
            />
          );
        })}
      </LoadIn>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <OrgToolbar
        searchLabel="Search stores"
        searchPlaceholder="Search stores"
        {...list.toolbar}
        views={{ tabs: DIRECTORY_VIEW_TABS, value: view, onChange: swapView, storageKey: 'view:directory' }}
        newLabel="New store"
        onNew={() => setShowForm(true)}
        onPreloadForm={loadStoreForm}
      >
        <OrgStatusSection value={list.status} onChange={list.changeStatus} counts={list.statusCounts} />
        <OptionSection label="Sort by">
          <OptionSelect labels={SORT_LABEL} value={list.sort} onChange={list.changeSort} />
        </OptionSection>
      </OrgToolbar>

      {isError && allStores && (
        <InlineError message="Couldn't refresh stores. Showing the last list we loaded." onRetry={() => refetch()} />
      )}
      {usersError && !users && (
        <InlineError message="Staff counts aren't loading." onRetry={() => refetchUsers()} />
      )}

      <div ref={stageRef} className="relative flex flex-col gap-3">{renderContent()}</div>

      {list.pageNav.totalPages > 1 && <PageNav {...list.pageNav} className="pt-1" />}

      {activeModal && (
        <Suspense fallback={<FormChunkFallback />}>
          <StoreForm onClose={closeForm} store={editingStore ?? undefined} />
        </Suspense>
      )}
    </div>
  );
};

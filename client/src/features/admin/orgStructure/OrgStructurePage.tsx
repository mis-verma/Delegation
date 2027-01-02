import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { MotionConfig } from 'framer-motion';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { countOrg } from '../directory/orgCounts';
import { Building2, Network, Search, Maximize2, Minimize2, Inbox, Layers, TriangleAlert, CircleCheck, UserX } from 'lucide-react';
import { Button, EmptyState, IconChip, InlineError, Input, PANEL_CLASS, PageHeader, Skeleton, ToggleChip, ViewToggle, useConfirm, type ViewTab } from '../../../components';
import { adminApi, type AdminUser } from '../../../api/admin';
import type { Department } from '../../../api/departments';
import type { Store as StoreRow } from '../../../api/stores';
import { useDepartmentsQuery, usePresenceQuery, useUsersQuery } from '../hook';
import { OrgTreeView } from './OrgTreeView';
import { useStoresQuery } from '../../tickets/hook';
import { StoreSection } from './StoreSection';
import { DepartmentSection } from './DepartmentSection';
import { UserRow } from './UserRow';
import { OrgMoveContext, type MoveTarget, type OrgMoveApi } from './orgMoveContext';
import { WHOLE_COMPANY, departmentPath, departmentsInOrder, needsOwnHead } from '../../departments/departmentOptions';
import { OrgScoresContext, useAllMonthScores } from '../directory/orgScoreData';
import {
  buildOrgTree,
  filterOrgTree,
  isDepartmentHead,
  isLeavingDropTarget,
  needsDepartment,
  readDraggedUser,
  withSubs,
  type OrgMovePatch,
} from './orgStructureDisplay';
import { useViewSwap } from '@/lib/useViewSwap';
import { CARD_CLASS } from '@/components/card';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

type OrgView = 'tree' | 'matrix';
const VIEW_TABS: ViewTab<OrgView>[] = [
  { key: 'tree', label: 'Org chart', icon: Network },
  { key: 'matrix', label: 'Directory', icon: Layers },
];

const USERS_KEY = ['admin-users'] as const;
const DEPARTMENTS_KEY = ['departments'] as const;
const STORES_KEY = ['stores'] as const;

const OrgStructureSkeleton = () => (
  <div className="flex flex-col gap-4">
    {Array.from({ length: 3 }).map((_, i) => (
      <Skeleton key={i} className="h-24 rounded-2xl" />
    ))}
  </div>
);

const BucketHeader = ({ title, hint, count, alert = false }: { title: string; hint: string; count: number; alert?: boolean }) => (
  <div className="flex items-start gap-3">
    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl text-white', alert ? 'bg-alert' : 'bg-solid-muted')}>
      {alert ? <TriangleAlert className="size-4" aria-hidden /> : <Building2 className="size-4" aria-hidden />}
    </span>
    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
      <h3 className="t-card font-display font-bold leading-snug text-text">{title}</h3>
      <p className="t-meta font-display text-text-muted">{hint}</p>
    </div>
    <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 t-meta font-display font-bold tabular-nums', alert ? 'bg-alert text-white' : 'bg-surface-hover text-text-secondary')}>
      {count}
    </span>
  </div>
);

interface OrgStructurePageProps {
  embedded?: boolean;
}

export const OrgStructurePage = ({ embedded = false }: OrgStructurePageProps) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { data: stores, isPending: storesPending, isError: storesError, refetch: refetchStores } = useStoresQuery();
  const { data: departments, isPending: deptsPending, isError: deptsError, refetch: refetchDepts } = useDepartmentsQuery();
  const { data: users, isPending: usersPending, isError: usersError, refetch: refetchUsers } = useUsersQuery();

  const [params, setParams] = useSearchParams();
  const view: OrgView = params.get('orgview') === 'matrix' ? 'matrix' : 'tree';
  const setView = (next: OrgView) => setParams((prev) => {
    const out = new URLSearchParams(prev);
    if (next === 'tree') out.delete('orgview'); else out.set('orgview', next);
    return out;
  }, { replace: true });
  const { stageRef, swapView } = useViewSwap(view, setView);
  const presence = usePresenceQuery();
  const [query, setQuery] = useKeptOnBack('org:search', '');
  const deferredQuery = useDeferredValue(query);
  const [showDeactivated, setShowDeactivated] = useKeptOnBack('org:deactivated', false);
  const [expandedStores, setExpandedStores] = useKeptOnBack<Set<string>>('org:stores', () => new Set());
  const [expandedDepts, setExpandedDepts] = useKeptOnBack<Set<string>>('org:departments', () => new Set());
  const [isUnassignDropTarget, setIsUnassignDropTarget] = useState(false);
  const orgScores = useAllMonthScores();

  const isPending = storesPending || deptsPending || usersPending;
  const isError = storesError || deptsError || usersError;
  const hasAllData = !!stores && !!departments && !!users;

  const tree = useMemo(
    () => buildOrgTree(stores ?? [], departments ?? [], users ?? [], showDeactivated),
    [stores, departments, users, showDeactivated]
  );
  const visibleTree = useMemo(() => filterOrgTree(tree, deferredQuery), [tree, deferredQuery]);
  const forceOpen = deferredQuery.trim().length > 0;

  const people = useMemo(() => countOrg(users, departments, stores), [users, departments, stores]);

  const attention = useMemo(() => {
    const activeDepartments = (departments ?? []).filter((d) => d.isActive);
    const headedDepartmentIds = new Set(
      (users ?? []).filter((u) => u.departmentId && isDepartmentHead(u)).map((u) => u.departmentId)
    );
    return [
      { key: 'no-dept', label: 'People without a department', count: (users ?? []).filter(needsDepartment).length },
      { key: 'no-head', label: 'Departments without a head', count: activeDepartments.filter((d) => needsOwnHead(d) && !headedDepartmentIds.has(d.id)).length },
    ].filter((item) => item.count > 0);
  }, [departments, users]);

  const toggleInSet = (set: Set<string>, id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  };
  const toggleStore = useCallback((id: string) => setExpandedStores((prev) => toggleInSet(prev, id)), [setExpandedStores]);
  const toggleDept = useCallback((id: string) => setExpandedDepts((prev) => toggleInSet(prev, id)), [setExpandedDepts]);
  const isDeptOpen = useCallback((id: string) => expandedDepts.has(id), [expandedDepts]);

  const moveMutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: OrgMovePatch; successMessage: string }) =>
      adminApi.update(id, patch).then((r) => r.data),
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: USERS_KEY });
      const previous = queryClient.getQueryData<AdminUser[]>(USERS_KEY);
      queryClient.setQueryData<AdminUser[]>(USERS_KEY, (old) =>
        old?.map((u) =>
          u.id === id ? { ...u, departmentId: patch.departmentId, ...(patch.storeId !== undefined ? { storeId: patch.storeId } : {}) } : u
        )
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(USERS_KEY, context.previous);
      toast.error(err instanceof Error ? err.message : "Couldn't move this person. Nothing was changed.");
    },
    onSuccess: (_data, { successMessage }) => toast.success(successMessage),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: USERS_KEY });
      queryClient.invalidateQueries({ queryKey: ['assignable-users'] });
    },
  });
  const { mutate: runMove } = moveMutation;

  const moveUser = useCallback(
    async (userId: string, patch: OrgMovePatch) => {
      const person = queryClient.getQueryData<AdminUser[]>(USERS_KEY)?.find((u) => u.id === userId);
      const first = person?.firstName ?? 'Person';
      if (!patch.departmentId && person?.departmentId) {
        const ok = await confirm({
          title: `Take ${first} out of their department?`,
          description: patch.storeId === null
            ? 'They will have no department and no store until you move them again.'
            : 'They will have no department, only the store, until you move them again.',
          confirmLabel: 'Remove',
          variant: 'danger',
        });
        if (!ok) return;
      }
      let successMessage: string;
      if (patch.departmentId) {
        const name = queryClient.getQueryData<Department[]>(DEPARTMENTS_KEY)?.find((d) => d.id === patch.departmentId)?.name;
        successMessage = `Moved ${first} to ${name ?? 'the new department'}`;
      } else if (patch.storeId) {
        const name = queryClient.getQueryData<StoreRow[]>(STORES_KEY)?.find((s) => s.id === patch.storeId)?.name;
        successMessage = `Moved ${first} to ${name ?? 'the store'}`;
      } else {
        successMessage = `${first} no longer has a department or store`;
      }
      runMove({ id: userId, patch, successMessage });
    },
    [queryClient, runMove, confirm]
  );

  const moveTargets = useMemo<MoveTarget[]>(
    () => departmentsInOrder((departments ?? []).filter((d) => d.isActive), stores ?? [])
      .flatMap((group) => group.departments.map((d) => ({ id: d.id, name: departmentPath(d), storeId: d.storeId, group: group.name }))),
    [departments, stores],
  );
  const nameOf = useCallback(
    (userId: string) => {
      const person = users?.find((u) => u.id === userId);
      return person ? `${person.firstName} ${person.lastName ?? ''}`.trim() : undefined;
    },
    [users],
  );
  const moveApi = useMemo<OrgMoveApi>(() => ({ targets: moveTargets, moveUser, nameOf }), [moveTargets, moveUser, nameOf]);

  const handleUserDragStart = useCallback((_user: AdminUser) => {}, []);
  const handleUserDragEnd = useCallback(() => {}, []);

  const expandAll = () => {
    setExpandedStores(new Set(tree.stores.map((s) => s.store.id)));
    setExpandedDepts(new Set(withSubs([...tree.stores.flatMap((s) => s.departments), ...tree.unassignedDepartments]).map((d) => d.department.id)));
  };
  const collapseAll = () => {
    setExpandedStores(new Set());
    setExpandedDepts(new Set());
  };

  const retryAll = () => {
    refetchStores();
    refetchDepts();
    refetchUsers();
  };

  const hasAnyResults =
    visibleTree.stores.length > 0 || visibleTree.unassignedDepartments.length > 0 || visibleTree.unassignedUsers.length > 0;

  const renderContent = () => {
    if (isPending) return <OrgStructureSkeleton />;
    if (isError && !hasAllData) {
      return <InlineError message="Couldn't load the organization structure. Check your connection and try again." onRetry={retryAll} />;
    }
    if (!hasAnyResults) {
      return deferredQuery.trim() ? (
        <EmptyState
          icon={Search}
          title="No matches"
          description="Nothing here matches that search. Try a store, a department, a role or a person's name."
          action={{ label: 'Clear search', onClick: () => setQuery('') }}
        />
      ) : (
        <EmptyState
          icon={Inbox}
          title="Nothing set up yet"
          description="Add stores and departments, then assign people to them to see the structure here."
          action={{ label: 'Open People and teams', onClick: () => navigate('/admin/directory?tab=departments') }}
        />
      );
    }

    return (
      <div className="flex flex-col gap-4 sm:gap-6">
        {visibleTree.stores.map((node) => (
          <StoreSection
            key={node.store.id}
            node={node}
            isOpen={expandedStores.has(node.store.id)}
            forceOpen={forceOpen}
            onToggle={toggleStore}
            isDeptOpen={isDeptOpen}
            onToggleDept={toggleDept}
            onDropUser={moveUser}
            onUserDragStart={handleUserDragStart}
            onUserDragEnd={handleUserDragEnd}
          />
        ))}

        {visibleTree.unassignedDepartments.length > 0 && (
          <section aria-label={WHOLE_COMPANY} className={cn(CARD_CLASS, 'flex flex-col gap-4 p-4 sm:p-5')}>
            <BucketHeader
              title={WHOLE_COMPANY}
              hint="Departments that work for every store, not one."
              count={visibleTree.unassignedDepartments.length}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 items-start gap-3 sm:gap-4">
              {visibleTree.unassignedDepartments.map((d) => (
                <DepartmentSection
                  key={d.department.id}
                  node={d}
                  isOpen={expandedDepts.has(d.department.id)}
                  forceOpen={forceOpen}
                  isDeptOpen={isDeptOpen}
                  onToggle={toggleDept}
                  onDropUser={moveUser}
                  onUserDragStart={handleUserDragStart}
                  onUserDragEnd={handleUserDragEnd}
                />
              ))}
            </div>
          </section>
        )}

        {visibleTree.unassignedUsers.length > 0 && (
          <section
            aria-label="People without a department or store"
            onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
            onDragEnter={() => setIsUnassignDropTarget(true)}
            onDragLeave={(e) => { if (isLeavingDropTarget(e)) setIsUnassignDropTarget(false); }}
            onDrop={(e) => {
              e.preventDefault();
              setIsUnassignDropTarget(false);
              const dragged = readDraggedUser(e);
              if (!dragged || (dragged.departmentId === null && dragged.storeId === null)) return;
              moveUser(dragged.id, { departmentId: null, storeId: null });
            }}
            className={cn(
              'flex flex-col gap-4 rounded-2xl border p-4 sm:p-5 transition-colors duration-200',
              isUnassignDropTarget ? 'border-warning bg-warning/15 outline outline-2 -outline-offset-2 outline-warning/40' : 'border-warning/40 bg-warning/5',
            )}
          >
            <BucketHeader
              alert
              title={isUnassignDropTarget ? 'Drop to unassign' : 'People without a department or store'}
              hint="Drag someone onto a department, or use Move to on their row."
              count={visibleTree.unassignedUsers.length}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
              {visibleTree.unassignedUsers.map((u) => (
                <UserRow
                  key={u.id}
                  user={u}
                  className="border border-border bg-surface"
                  onDragStart={handleUserDragStart}
                  onDragEnd={handleUserDragEnd}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    );
  };

  const expandCollapse = (
    <>
      <Button variant="outline" size="sm" onClick={expandAll} disabled={isPending} aria-label="Expand all" className="max-sm:size-11 max-sm:px-0">
        <Maximize2 className="size-4 sm:size-3.5" aria-hidden /> <span className="max-sm:sr-only">Expand all</span>
      </Button>
      <Button variant="outline" size="sm" onClick={collapseAll} disabled={isPending} aria-label="Collapse all" className="max-sm:size-11 max-sm:px-0">
        <Minimize2 className="size-4 sm:size-3.5" aria-hidden /> <span className="max-sm:sr-only">Collapse all</span>
      </Button>
    </>
  );

  return (
    <MotionConfig reducedMotion="user">
      <OrgMoveContext.Provider value={moveApi}>
      <OrgScoresContext.Provider value={orgScores}>
        <div className="flex flex-col gap-5 sm:gap-6 w-full">
          {!embedded && (
            <PageHeader
              icon={Network}
              title="Organization structure"
              subtitle="Every store, its departments, and who sits where. Drag a person onto a department, or use Move to on their row."
              actions={expandCollapse}
            />
          )}

          {(isPending || hasAllData) && (
            <section aria-label="Needs attention" className={cn(PANEL_CLASS, 'flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3')}>
              <h2 className="flex items-center gap-2 t-card font-display font-bold text-text shrink-0">
                {attention.length === 0 && !isPending ? (
                  <CircleCheck className="size-4 text-success" aria-hidden />
                ) : (
                  <TriangleAlert className="size-4 text-warning" aria-hidden />
                )}
                Needs attention
              </h2>
              {isPending ? (
                <Skeleton className="h-6 w-1/2" />
              ) : attention.length === 0 ? (
                <p className="t-meta font-display text-text-muted">
                  Every active department has a store and a head, and everyone is in a department.
                </p>
              ) : (
                <ul className="flex flex-wrap items-center gap-2">
                  {attention.map((item) => (
                    <li key={item.key}>
                      <IconChip icon={TriangleAlert} tone="bg-gold-deep" label={`${item.label} ${item.count}`} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="min-w-0 flex-1 basis-full sm:basis-40 sm:max-w-xl">
              <Input
                id="org-search"
                type="search"
                icon={Search}
                aria-label="Search stores, departments, roles or people"
                placeholder="Search stores, departments, people"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            {(people.deactivated > 0 || showDeactivated) && (
              <ToggleChip on={showDeactivated} onClick={() => setShowDeactivated((v) => !v)}>
                <UserX className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="first-letter:uppercase"><span className="max-sm:hidden">Show </span>deactivated{people.deactivated > 0 ? ` (${people.deactivated})` : ''}</span>
              </ToggleChip>
            )}
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {embedded && view === 'matrix' && expandCollapse}
              <ViewToggle tabs={VIEW_TABS} value={view} onChange={swapView} shortcuts={false} storageKey="view:org-structure" />
            </div>
          </div>

          {isError && hasAllData && (
            <InlineError message="Couldn't refresh the latest changes. Showing what we loaded earlier." onRetry={retryAll} />
          )}

          <div ref={stageRef} className="relative">
            {view === 'tree' && hasAllData ? (
              <OrgTreeView stores={stores} departments={departments} users={users} presence={presence.data} query={deferredQuery} showDeactivated={showDeactivated} />
            ) : renderContent()}
          </div>
        </div>
      </OrgScoresContext.Provider>
      </OrgMoveContext.Provider>
    </MotionConfig>
  );
};

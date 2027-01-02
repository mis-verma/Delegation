import { useCallback, useEffect, useMemo, useState, lazy, Suspense, type ReactNode } from 'react';
import { preloadWhenIdle } from '../../../lib/preloadWhenIdle';
import { toast } from 'sonner';
import { BriefcaseBusiness, Plus, SearchX, Users } from 'lucide-react';
import type { AdminUser, Role } from '../../../api/admin';
import {
  useUsersQuery,
  useDepartmentsQuery,
  useUpdateUserMutation,
  useDeleteUserMutation,
  useBulkUpdateUsersMutation,
  usePresenceQuery,
} from '../hook';
import { useStoresQuery } from '../../tickets/hook';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { useAuth } from '../../../context/AuthContext';
import { UserCard, UserCardSkeleton } from './UserCard';
import { UserTable } from './UserTable';
import { UserRows } from './UserRows';
import { UserTeams } from './UserTeams';
import { UserToolbar } from './UserToolbar';
import { UserImportModal } from './UserImportModal';
import { BulkBar } from './BulkBar';
import { OccupationDialog } from './OccupationDialog';
import { OccupationSuggestDialog } from './OccupationSuggestDialog';
import { canHaveOccupation } from './occupationPlan';
import { OffboardDialog } from './OffboardDialog';
import type { UserActionHandlers } from './UserActionsMenu';
import { ResetPasswordDialog } from './ResetPasswordDialog';
import { useFilteredUsers } from './useFilteredUsers';
import { fullName, peopleCount, type DepartmentNameOf } from './userDisplay';
import { occupationSuggestions } from '../../departments/occupations';
import { departmentLabelBeside, departmentOptions, departmentsInOrder } from '../../departments/departmentOptions';
import { useOccupationNames } from '../department/useOccupationNames';
import { presenceLabel } from '../presenceDisplay';
import { OrgGroupSkeleton } from '../directory/OrgGroup';
import { useMonthScores } from '../directory/orgScoreData';
import { ROLE_META, isDepartmentHead } from '../roleBadge';
import { exportTitle, type TableRows } from '../../../lib/exportTable';
import { peopleRosterRows, type PeopleExportOrder } from './peopleExport';
import { TableSkeleton } from '../../../components/dataTable';
import {
  Button,
  SMALL_CARD_GRID,
  EmptyState,
  ExportMenu,
  FormChunkFallback,
  FormLoadError,
  InlineError,
  LoadIn,
  PageNav,
  useConfirm,
} from '../../../components';
import { useViewSwap } from '@/lib/useViewSwap';
import { CARD_CLASS } from '@/components/card';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 25;
const BULK_LIMIT = 100;

type Place = 'department' | 'store';

const PLACE_FIELD = { department: 'departmentId', store: 'storeId' } as const;

const loadUserForm = () => import('./UserForm');
const UserForm = lazy(() =>
  loadUserForm().then(module => ({ default: module.UserForm })).catch(() => ({
    default: FormLoadError,
  }))
);

const UserGridSkeleton = () => (
  <div className={SMALL_CARD_GRID} role="status" aria-label="Loading people">
    {Array.from({ length: 6 }).map((_, i) => <UserCardSkeleton key={i} />)}
  </div>
);

const UserTreeSkeleton = () => (
  <div className="flex flex-col gap-3" role="status" aria-label="Loading people">
    <OrgGroupSkeleton rows={4} columns={1} />
    <OrgGroupSkeleton rows={4} columns={1} />
  </div>
);

const UserTableSkeleton = () => <TableSkeleton label="Loading people" />;

export const UserList = () => {
  useEffect(() => preloadWhenIdle(loadUserForm), []);
  const [showForm, setShowForm] = useState(false);
  const [importing, setImporting] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [offboarding, setOffboarding] = useState<AdminUser | null>(null);
  const [resetting, setResetting] = useState<AdminUser | null>(null);
  const [settingOccupation, setSettingOccupation] = useState<AdminUser | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const { data: allUsers, isPending, isError, refetch } = useUsersQuery();
  const users = useMemo(() => allUsers ?? [], [allUsers]);
  const { data: departments } = useDepartmentsQuery();
  const { data: stores } = useStoresQuery();
  const { data: presenceRows } = usePresenceQuery();
  const reactivateMut = useUpdateUserMutation({ successMessage: (u) => `Reactivated ${fullName(u)}` });
  const deleteMut = useDeleteUserMutation();
  const bulkMut = useBulkUpdateUsersMutation();
  const confirm = useConfirm();
  const { user: me } = useAuth();
  const isPc = me?.role === 'PC';
  const phone = useMediaQuery('(max-width: 639px)');

  const departmentsById = useMemo(() => new Map((departments ?? []).map(d => [d.id, d])), [departments]);
  const departmentNames = useMemo(() => new Map((departments ?? []).map(d => [d.id, d.name])), [departments]);
  const departmentNameOf = useCallback<DepartmentNameOf>((u) => {
    const department = u.departmentId ? departmentsById.get(u.departmentId) : undefined;
    return department && departmentLabelBeside(department, u.storeId);
  }, [departmentsById]);
  const parentOf = useMemo(() => new Map((departments ?? []).flatMap(d => (d.parentId ? [[d.id, d.parentId] as const] : []))), [departments]);
  const occupationNames = useOccupationNames();
  const storeNames = useMemo(() => new Map((stores ?? []).map(s => [s.id, s.name])), [stores]);
  const presenceById = useMemo(() => new Map((presenceRows ?? []).map(p => [p.id, p])), [presenceRows]);
  const scores = useMonthScores('person');
  const scoreWindow = useMemo(() => ({ from: scores.from, to: scores.to, failed: scores.failed }), [scores.from, scores.to, scores.failed]);

  const list = useFilteredUsers({ users, departmentNames, storeNames, occupationNames, parentOf, presenceById, pageSize: PAGE_SIZE });
  const { filters, filtered, pageRows } = list;
  // On a phone the cards are already a list, so only the by-store view stays separate.
  const view = phone && list.view !== 'group' ? 'cards' : list.view;
  const { stageRef, swapView } = useViewSwap(view, list.setView);

  const departmentChoices = useMemo(() => departmentOptions(departments ?? [], stores ?? []), [departments, stores]);
  const occupationChoices = useMemo(
    () => departmentsInOrder(departments ?? [], stores ?? []).flatMap((g) => g.departments.flatMap((d) => (d.occupations ?? []).map((o) => ({ value: o.id, label: o.name, group: d.name })))),
    [departments, stores],
  );
  const occupationsToSet = useMemo(() => occupationSuggestions(departments ?? []), [departments]);
  const storeChoices = useMemo(() => (stores ?? []).map(s => ({ value: s.id, label: s.name })), [stores]);

  const { mutate: updateUser } = reactivateMut;
  const { mutate: deleteUser } = deleteMut;

  const handleEdit = useCallback((user: AdminUser) => {
    if (me?.role === 'PC' && (user.role === 'ADMIN' || user.role === 'OWNER')) {
      toast.info('Only an admin can change admin and owner accounts.');
      return;
    }
    setEditingUser(user);
  }, [me?.role]);
  const handleResetPassword = useCallback((user: AdminUser) => setResetting(user), []);
  const handleDeactivate = useCallback((user: AdminUser) => setOffboarding(user), []);
  const handleReactivate = useCallback((user: AdminUser) => updateUser({ id: user.id, payload: { isActive: true } }), [updateUser]);
  const handleDelete = useCallback(async (user: AdminUser) => {
    const ok = await confirm({
      title: `Delete ${fullName(user)}?`,
      description: 'This permanently removes their account and can’t be undone. Anyone who has worked in the system can’t be deleted. Deactivate them instead, and they keep their name on old records.',
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (ok) deleteUser(user.id);
  }, [confirm, deleteUser]);

  const actions = useMemo<UserActionHandlers>(() => ({
    onEdit: handleEdit,
    onSetOccupation: setSettingOccupation,
    onResetPassword: handleResetPassword,
    onDeactivate: handleDeactivate,
    onReactivate: handleReactivate,
    onDelete: handleDelete,
  }), [handleEdit, handleResetPassword, handleDeactivate, handleReactivate, handleDelete]);

  const busyId = (reactivateMut.isPending && reactivateMut.variables?.id) || (deleteMut.isPending && deleteMut.variables) || null;

  const peopleById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const exportRowsBy = (order: PeopleExportOrder): TableRows => peopleRosterRows(filtered, order, { departmentNameOf, storeNames, peopleById, occupationNames });

  const canSelect = useCallback((u: AdminUser) => u.id !== me?.id && !(me?.role === 'PC' && (u.role === 'ADMIN' || u.role === 'OWNER')), [me?.id, me?.role]);
  const occupationPeople = useMemo(() => users.filter((u) => canHaveOccupation(u, isPc)), [users, isPc]);
  const toSet = occupationPeople.filter((u) => u.departmentId && !u.occupationId).length;
  const selectedPeople = useMemo(() => filtered.filter(u => selectedIds.has(u.id) && canSelect(u)), [filtered, selectedIds, canSelect]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const togglePage = useCallback((ids: string[], select: boolean) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      ids.forEach(id => (select ? next.add(id) : next.delete(id)));
      return next;
    });
  }, []);
  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

  const runBulk = async (
    change: { departmentId?: string | null; storeId?: string | null; role?: Role; occupation?: string | null },
    copy: { title: string; description: string; confirmLabel: string; done: string },
  ) => {
    const ids = selectedPeople.map(u => u.id);
    if (ids.length === 0) return;
    if (ids.length > BULK_LIMIT) {
      toast.error(`Pick at most ${BULK_LIMIT} people at a time. You picked ${ids.length}.`);
      return;
    }
    const ok = await confirm({ title: copy.title, description: copy.description, confirmLabel: copy.confirmLabel });
    if (!ok) return;
    bulkMut.mutate({ ids, ...change, successMessage: copy.done }, { onSuccess: clearSelection });
  };

  const moveTo = (place: Place, id: string) => {
    const who = peopleCount(selectedPeople.length);
    const name = id ? ({ department: departmentNames, store: storeNames }[place].get(id) ?? `this ${place}`) : null;
    runBulk(
      { [PLACE_FIELD[place]]: id || null },
      name
        ? { title: `Move ${who} to ${name}?`, description: `Their ${place} changes right away. You can move them again any time.`, confirmLabel: 'Move', done: `Moved ${who} to ${name}` }
        : { title: `Take ${who} out of their ${place}?`, description: `They will have no ${place} until you move them again.`, confirmLabel: 'Remove', done: `Removed ${who} from their ${place}` },
    );
  };

  const setOccupation = (name: string | null) => {
    const n = selectedPeople.length;
    const who = peopleCount(n);
    const unplaced = selectedPeople.filter((u) => !u.departmentId).length;
    if (name && unplaced > 0) {
      toast.error(`${peopleCount(unplaced)} you picked ${unplaced === 1 ? 'has' : 'have'} no department yet. Move them to one first, then set the occupation.`);
      return;
    }
    runBulk(
      { occupation: name },
      name
        ? { title: `Set ${who} as ${name}?`, description: `${n === 1 ? 'Their' : 'Each person’s'} occupation changes to ${name}. Their role, department and store stay the same.`, confirmLabel: 'Set occupation', done: `Set ${who} as ${name}` }
        : { title: `Remove the occupation from ${who}?`, description: 'Their role, department and store stay the same.', confirmLabel: 'Remove', done: `Removed the occupation from ${who}` },
    );
  };

  const changeRole = (role: Role) => {
    const n = selectedPeople.length;
    const meta = ROLE_META[role];
    const withoutDepartment = isDepartmentHead(role) ? selectedPeople.filter(u => !u.departmentId).length : 0;
    runBulk(
      { role },
      {
        title: `Change ${peopleCount(n)} to ${meta.label}?`,
        description: `${meta.description} This changes what they can see.${withoutDepartment > 0 ? ` ${peopleCount(withoutDepartment)} ${withoutDepartment === 1 ? 'has' : 'have'} no department yet, so they won’t see a team.` : ''}`,
        confirmLabel: 'Change role',
        done: `Changed ${peopleCount(n)} to ${meta.label}`,
      },
    );
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingUser(null);
  };

  const preloadForm = useCallback(() => { void loadUserForm(); }, []);

  const hasData = allUsers !== undefined;
  const resultText = list.hasFilters ? `${filtered.length} of ${peopleCount(users.length)}` : null;

  const renderCard = (u: AdminUser) => {
    const presence = presenceById.get(u.id);
    return (
      <UserCard
        key={u.id}
        user={u}
        departmentName={departmentNameOf(u)}
        storeName={u.storeId ? storeNames.get(u.storeId) : undefined}
        online={presence?.online}
        presenceText={presenceLabel(presence)}
        score={scores.byId ? (scores.byId.get(u.id) ?? null) : scores.failed ? null : undefined}
        scoreWindow={scoreWindow}
        busy={busyId === u.id}
        isSelf={u.id === me?.id}
        {...actions}
      />
    );
  };

  const renderContent = () => {
    if (isPending) return view === 'table' ? <UserTableSkeleton /> : view === 'group' ? <UserTreeSkeleton /> : <UserGridSkeleton />;
    if (!hasData) {
      return <InlineError message="We couldn’t load your people just now. Check your connection and try again." onRetry={() => refetch()} />;
    }

    if (filtered.length === 0) {
      return users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No people yet"
          description={isPc ? 'An admin can add the first person.' : 'Add the first person to get started.'}
          action={isPc ? undefined : { label: 'Add a person', icon: Plus, onClick: () => setShowForm(true) }}
        />
      ) : (
        <EmptyState
          icon={SearchX}
          title="No one matches"
          description="Try a different search or clear the filters."
          action={{ label: 'Clear filters', onClick: list.clearFilters }}
        />
      );
    }

    const VIEW_BODY: Record<typeof view, () => ReactNode> = {
      table: () => (
        <UserTable
          users={pageRows}
          departmentNameOf={departmentNameOf}
          storeNames={storeNames}
          presenceById={presenceById}
          selectedIds={selectedIds}
          canSelect={canSelect}
          busyId={busyId}
          selfId={me?.id}
          sort={list.sort}
          dir={list.dir}
          onSort={list.toggleSort}
          onToggleSelect={toggleSelect}
          onTogglePage={togglePage}
          {...actions}
        />
      ),
      group: () => (
        <UserTeams
          users={filtered}
          everyone={users ?? []}
          departments={departments ?? []}
          stores={stores ?? []}
          openAll={list.activeFilterCount > 0 || filters.q !== ''}
          phone={phone}
          renderCard={renderCard}
          renderRows={(people, team) => (
            <UserRows
              users={people}
              departmentNameOf={departmentNameOf}
              storeNames={storeNames}
              presenceById={presenceById}
              busyId={busyId ?? undefined}
              selfId={me?.id}
              team={team}
              {...actions}
            />
          )}
        />
      ),
      list: () => (
        <UserRows
          users={pageRows}
          departmentNameOf={departmentNameOf}
          storeNames={storeNames}
          presenceById={presenceById}
          busyId={busyId ?? undefined}
          selfId={me?.id}
          {...actions}
        />
      ),
      cards: () => <LoadIn className={SMALL_CARD_GRID}>{pageRows.map(renderCard)}</LoadIn>,
    };

    return (
      <>
        {isError && <InlineError message="We couldn’t refresh the list. You are seeing the last version we loaded." onRetry={() => refetch()} />}
        {VIEW_BODY[view]()}
      </>
    );
  };

  const activeModal = showForm || editingUser;

  return (
    <div className="flex flex-col gap-3">
      <UserToolbar
        searchText={list.searchText}
        onSearchText={list.setSearchText}
        filters={filters}
        onFilters={list.setFilters}
        counts={list.counts}
        sort={list.sort}
        dir={list.dir}
        onSort={list.setSort}
        view={view}
        onView={swapView}
        hasFilters={list.hasFilters}
        onClear={list.clearFilters}
        departmentOptions={departmentChoices}
        storeOptions={storeChoices}
        occupationOptions={occupationChoices}
        shownCount={filtered.length}
        totalPeople={users.length}
        resultText={resultText}
        onNew={isPc ? undefined : () => setShowForm(true)}
        onImport={me?.role === 'ADMIN' ? () => setImporting(true) : undefined}
        onPreloadForm={preloadForm}
        exportMenu={
          <ExportMenu
            iconOnly={!phone}
            disabled={filtered.length === 0}
            aria-label="Export the people in this list"
            filename="people-by-department"
            sheetName="People"
            label="By department"
            title={exportTitle({ what: 'People, by department', filters: { Search: list.searchText.trim() || null } })}
            getRows={() => exportRowsBy('department')}
            more={[{
              filename: 'people-by-store',
              sheetName: 'People',
              label: 'By store',
              title: exportTitle({ what: 'People, by store', filters: { Search: list.searchText.trim() || null } }),
              getRows: () => exportRowsBy('store'),
            }]}
          />
        }
      />

      {toSet > 0 && (
        <div className={cn(CARD_CLASS, 'flex items-center gap-3 py-2 pl-3 pr-2')}>
          <BriefcaseBusiness className="size-4 shrink-0 text-text-muted" aria-hidden />
          <p className="min-w-0 flex-1 text-sm text-text-secondary">
            <span className="font-semibold tabular-nums text-text">{peopleCount(toSet)}</span> without an occupation
          </p>
          <Button variant="outline" size="sm" onClick={() => setSuggesting(true)} className="shrink-0 pointer-coarse:h-11">Set occupations</Button>
        </div>
      )}

      <div ref={stageRef} className="relative flex flex-col gap-3">{renderContent()}</div>

      {importing && <UserImportModal people={users} departments={departments ?? []} stores={stores ?? []} onClose={() => setImporting(false)} />}

      {view !== 'group' && (
        <PageNav page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} className="pt-1" />
      )}

      {view === 'table' && selectedPeople.length > 0 && (
        <BulkBar
          count={selectedPeople.length}
          departments={departments ?? []}
          stores={stores ?? []}
          occupations={occupationsToSet}
          disabled={bulkMut.isPending}
          onMoveDepartment={(id) => moveTo('department', id)}
          onMoveStore={(id) => moveTo('store', id)}
          onSetOccupation={setOccupation}
          onChangeRole={isPc ? undefined : changeRole}
          onClear={clearSelection}
        />
      )}

      {activeModal && (
        <Suspense fallback={<FormChunkFallback />}>
          <UserForm onClose={closeForm} user={editingUser ?? undefined} />
        </Suspense>
      )}

      {offboarding && (
        <OffboardDialog
          user={offboarding}
          people={users}
          department={offboarding.departmentId ? departmentsById.get(offboarding.departmentId) : undefined}
          onClose={() => setOffboarding(null)}
        />
      )}

      {settingOccupation && (
        <OccupationDialog
          user={settingOccupation}
          choices={occupationsToSet}
          onPick={(name) => bulkMut.mutate({
            ids: [settingOccupation.id],
            occupation: name,
            successMessage: name ? `Set ${fullName(settingOccupation)} as ${name}` : `Removed the occupation from ${fullName(settingOccupation)}`,
          })}
          onClose={() => setSettingOccupation(null)}
        />
      )}

      {suggesting && (
        <OccupationSuggestDialog
          people={occupationPeople}
          occupations={occupationsToSet}
          occupationNames={occupationNames}
          departmentNameOf={departmentNameOf}
          storeNames={storeNames}
          onClose={() => setSuggesting(false)}
        />
      )}

      {resetting && <ResetPasswordDialog user={resetting} onClose={() => setResetting(null)} />}
    </div>
  );
};

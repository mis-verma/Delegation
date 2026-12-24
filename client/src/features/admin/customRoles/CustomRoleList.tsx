import { useCallback, useState, type ReactNode } from 'react';
import { ArrowDownAZ, Plus, SearchX, ShieldCheck, Tag, Users, type LucideIcon } from 'lucide-react';
import { useCustomRolesQuery, useUpdateCustomRoleMutation, useDeleteCustomRoleMutation } from '../hook';
import { CustomRoleForm } from './CustomRoleForm';
import { CustomRoleCard } from './CustomRoleCard';
import {
  COMPACT_GRID,
  CompactCardSkeleton,
  EmptyState,
  InlineError,
  LoadIn,
  PageNav,
  useConfirm,
} from '../../../components';
import { OptionSection, OptionSelect } from '../../../components/optionsSheet';
import type { CustomRole } from '../../../api/customRoles';
import { OrgStatusSection, OrgToolbar } from '../directory/OrgToolbar';
import { useOrgList } from '../directory/useOrgList';
import { ROLE_META, ROLE_ORDER } from '../roleBadge';

type SortKey = 'name' | 'people' | 'access';
const SORT_LABEL: Record<SortKey, string> = { name: 'Name A-Z', people: 'People, most first', access: 'Behaves like' };
const SORT_ICON: Record<SortKey, LucideIcon> = { name: ArrowDownAZ, people: Users, access: ShieldCheck };
const SORTERS: Record<SortKey, ((a: CustomRole, b: CustomRole) => number) | null> = {
  name: null,
  people: (a, b) => b.peopleCount - a.peopleCount,
  access: (a, b) => ROLE_ORDER.indexOf(a.baseRole) - ROLE_ORDER.indexOf(b.baseRole),
};

const NOUN = ['role', 'roles'] as const;
const NO_ROLES: readonly CustomRole[] = [];
const SKELETON_COUNT = 6;
const matches = (role: CustomRole, needle: string) => [role.name, role.description, ROLE_META[role.baseRole].label].some((v) => (v ?? '').toLowerCase().includes(needle));

export const CustomRoleList = ({ tabs }: { tabs: ReactNode }) => {
  const { data, isPending, isError, refetch } = useCustomRolesQuery();
  const roles = data ?? NO_ROLES;
  const updateMut = useUpdateCustomRoleMutation();
  const deleteMut = useDeleteCustomRoleMutation();
  const { mutate: updateRole } = updateMut;
  const { mutate: deleteRole } = deleteMut;
  const confirm = useConfirm();
  const list = useOrgList({ items: roles, matches, sorters: SORTERS, noun: NOUN });

  const [showForm, setShowForm] = useState(false);
  const [editingRole, setEditingRole] = useState<CustomRole | null>(null);

  const toggleActive = useCallback((role: CustomRole) => updateRole({ id: role.id, payload: { isActive: !role.isActive } }), [updateRole]);

  const handleDelete = useCallback(async (role: CustomRole) => {
    if (role.peopleCount > 0) {
      await confirm({
        title: `${role.name} still has people`,
        description: `${role.peopleCount} ${role.peopleCount === 1 ? 'person uses' : 'people use'} this role. Move them to another role first, or turn it off instead.`,
        confirmLabel: 'Got it',
        cancelLabel: 'Close',
      });
      return;
    }
    const ok = await confirm({
      title: `Delete ${role.name}?`,
      description: 'This permanently removes the role and cannot be undone.',
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (ok) deleteRole(role.id);
  }, [confirm, deleteRole]);

  const renderContent = () => {
    if (isPending) return (
      <div className={COMPACT_GRID}>
        {Array.from({ length: SKELETON_COUNT }, (_, i) => <CompactCardSkeleton key={i} square facts={2} score={false} />)}
      </div>
    );
    if (!data) return <InlineError message="Couldn't load roles. Check your connection and try again." onRetry={() => refetch()} />;
    if (roles.length === 0) return (
      <EmptyState
        icon={Tag}
        title="No custom roles yet"
        description="Create a role to give someone a job title of their own, like Billing Executive, while it quietly behaves like Cashier underneath."
        action={{ label: 'New role', icon: Plus, onClick: () => setShowForm(true) }}
      />
    );
    if (list.filtered.length === 0) return (
      <EmptyState icon={SearchX} title="No roles match" description="Try a different search or clear the filters." action={{ label: 'Clear filters', onClick: list.toolbar.onClearFilters }} />
    );
    return (
      <LoadIn className={COMPACT_GRID}>
        {list.pageItems.map((r) => (
          <CustomRoleCard
            key={r.id}
            role={r}
            isUpdating={updateMut.isPending && updateMut.variables?.id === r.id}
            isDeleting={deleteMut.isPending && deleteMut.variables === r.id}
            onEdit={setEditingRole}
            onDelete={handleDelete}
            onToggleActive={toggleActive}
          />
        ))}
      </LoadIn>
    );
  };

  return (
    <div className="flex flex-col gap-3 max-md:pb-20">
      <OrgToolbar before={tabs} searchLabel="Search roles" searchPlaceholder="Search roles" {...list.toolbar} newLabel="New role" onNew={() => setShowForm(true)}>
        <OrgStatusSection value={list.status} onChange={list.changeStatus} counts={list.statusCounts} />
        <OptionSection icon={ArrowDownAZ} label="Sort by">
          <OptionSelect labels={SORT_LABEL} icons={SORT_ICON} value={list.sort} onChange={list.changeSort} />
        </OptionSection>
      </OrgToolbar>

      {isError && data && <InlineError message="Couldn't refresh roles. Showing the last list we loaded." onRetry={() => refetch()} />}
      {renderContent()}
      {list.pageNav.totalPages > 1 && <PageNav {...list.pageNav} className="pt-1" />}

      {(showForm || editingRole) && (
        <CustomRoleForm
          onClose={() => { setShowForm(false); setEditingRole(null); }}
          customRole={editingRole ?? undefined}
        />
      )}
    </div>
  );
};

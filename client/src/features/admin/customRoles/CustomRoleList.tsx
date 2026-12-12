import { useMemo, useState } from 'react';
import { Plus, Tag } from 'lucide-react';
import { useCustomRolesQuery, useUpdateCustomRoleMutation, useDeleteCustomRoleMutation } from '../hook';
import { CustomRoleForm } from './CustomRoleForm';
import { CustomRoleCard } from './CustomRoleCard';
import {
  Button,
  EmptyState,
  IdBadgeSkeleton,
  InlineError,
  useConfirm,
} from '../../../components';
import type { CustomRole } from '../../../api/customRoles';

const SKELETON_ROWS = 3;
const GRID_CLASS = 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 [&>li>*]:flex-1';

export const CustomRoleList = () => {
  const { data, isPending, isError, refetch } = useCustomRolesQuery();
  const roles = useMemo(() => data ?? [], [data]);
  const updateMut = useUpdateCustomRoleMutation();
  const deleteMut = useDeleteCustomRoleMutation();
  const confirm = useConfirm();

  const [showForm, setShowForm] = useState(false);
  const [editingRole, setEditingRole] = useState<CustomRole | null>(null);

  const toggleActive = (role: CustomRole) => {
    updateMut.mutate({ id: role.id, payload: { isActive: !role.isActive } });
  };

  const handleDelete = async (role: CustomRole) => {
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
    if (ok) deleteMut.mutate(role.id);
  };

  const activeModal = showForm || editingRole;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="t-meta font-display text-text-muted">
          Give people a role name of your own, built on an existing role's access.
        </p>
        <Button size="sm" onClick={() => setShowForm(true)} className="gap-1.5 shrink-0">
          <Plus size={15} aria-hidden />
          New role
        </Button>
      </div>

      {isError && !data && (
        <InlineError message="Couldn't load roles. Check your connection and try again." onRetry={() => refetch()} />
      )}

      {isPending ? (
        <div className={GRID_CLASS}>
          {Array.from({ length: SKELETON_ROWS }).map((_, i) => <IdBadgeSkeleton key={i} leadShape="square" lines={1} />)}
        </div>
      ) : roles.length === 0 ? (
        <EmptyState
          icon={Tag}
          title="No custom roles yet"
          description="Create a role to give someone a job title of their own, like Billing Executive, while it quietly behaves like Cashier underneath."
          action={{ label: 'New role', icon: Plus, onClick: () => setShowForm(true) }}
        />
      ) : (
        <ul className={GRID_CLASS} aria-label="Custom roles">
          {roles.map((r) => (
            <li key={r.id} className="flex">
              <CustomRoleCard
                role={r}
                isUpdating={updateMut.isPending && updateMut.variables?.id === r.id}
                isDeleting={deleteMut.isPending && deleteMut.variables === r.id}
                onEdit={setEditingRole}
                onDelete={handleDelete}
                onToggleActive={toggleActive}
              />
            </li>
          ))}
        </ul>
      )}

      {activeModal && (
        <CustomRoleForm
          onClose={() => { setShowForm(false); setEditingRole(null); }}
          customRole={editingRole ?? undefined}
        />
      )}
    </div>
  );
};

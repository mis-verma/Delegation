import { useNavigate } from 'react-router';
import { Copy, MoreVertical, Pencil, Trash2, UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Dropdown, Switch } from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { useSetChecklistDefinitionActiveMutation } from '../hook';
import { addPeoplePath, definitionState, STATE_LABEL } from './definitionState';
import { DefinitionStatePill } from './DefinitionStatePill';
import type { ChecklistDefinition } from '../../../api/checklistDefinitions';

interface DefinitionProps {
  definition: ChecklistDefinition;
}

interface DefinitionMenuProps extends DefinitionProps {
  onDelete: () => void;
  deleting: boolean;
}

const useCanManage = () => {
  const { user } = useAuth();
  return user?.role === 'ADMIN' || user?.role === 'PC';
};

const AddPeopleButton = ({ id }: { id: string }) => {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate(addPeoplePath(id))}
      className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-surface px-3 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 hover:border-primary-300 hover:text-primary-700 focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:h-11 dark:hover:text-primary-300"
    >
      <UserPlus size={16} aria-hidden />
      Add people
    </button>
  );
};

/** The on/off switch. A draft has nobody to run it, so it gets "Add people" instead. */
export const DefinitionToggle = ({ definition, showState = false }: DefinitionProps & { showState?: boolean }) => {
  const canManage = useCanManage();
  const setActive = useSetChecklistDefinitionActiveMutation();
  const state = definitionState(definition);
  const { id, name, isActive } = definition;

  if (!canManage) return <DefinitionStatePill state={state} />;
  if (state === 'draft') {
    return (
      <span className="relative z-10 flex min-h-11 flex-1 items-center justify-between gap-2 sm:min-h-9">
        {showState && <DefinitionStatePill state={state} />}
        <AddPeopleButton id={id} />
      </span>
    );
  }
  return (
    <label className="relative z-10 flex min-h-8 shrink-0 cursor-pointer items-center gap-2 pointer-coarse:min-h-11" title={isActive ? 'Active. Switch off to pause.' : 'Paused. Switch on to resume.'}>
      {/* The list flips optimistically, so the switch stays put while saving (no spinner swap) and ignores repeat taps. */}
      <Switch checked={isActive} onChange={(next) => { if (!setActive.isPending) setActive.mutate({ id, isActive: next }); }} aria-label={`${isActive ? 'Pause' : 'Resume'} ${name}`} />
      {showState && <span className={cn('t-meta font-display font-semibold', isActive ? 'text-success' : 'text-text-muted')} aria-hidden="true">{STATE_LABEL[state]}</span>}
    </label>
  );
};

export const DefinitionMenu = ({ definition, onDelete, deleting }: DefinitionMenuProps) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canManage = useCanManage();
  const { id, name } = definition;
  if (!canManage) return null;
  return (
    <span className="relative z-10 shrink-0">
      <Dropdown
        align="end"
        title={name}
        items={[
          { label: 'Edit in builder', icon: Pencil, onClick: () => navigate(`/admin/scheduled-checklists/builder/${id}`) },
          { label: 'Duplicate', icon: Copy, onClick: () => navigate(`/admin/scheduled-checklists/builder?copyFrom=${id}`) },
          ...(user?.role === 'ADMIN' ? [{ label: 'Delete', icon: Trash2, variant: 'destructive' as const, separatorBefore: true, onClick: onDelete }] : []),
        ]}
        trigger={
          <button
            type="button"
            aria-label={`More actions for ${name}`}
            disabled={deleting}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:opacity-50 sm:size-9 pointer-coarse:size-11"
          >
            <MoreVertical size={16} aria-hidden />
          </button>
        }
      />
    </span>
  );
};

/** For a table row: a draft's "Add people" sits in its own cell, so this keeps to the switch and the menu. */
export const DefinitionActions = (props: DefinitionMenuProps) => (
  <div className="flex min-w-0 items-center justify-end gap-1">
    {definitionState(props.definition) !== 'draft' && <DefinitionToggle definition={props.definition} />}
    <DefinitionMenu {...props} />
  </div>
);

/** Who is missing on a checklist nobody fills in yet: a way to add them, or just the fact for people who can't. */
export const NobodyYet = ({ definition }: DefinitionProps) =>
  useCanManage() ? <AddPeopleButton id={definition.id} /> : <span className="text-text-muted">Nobody yet</span>;

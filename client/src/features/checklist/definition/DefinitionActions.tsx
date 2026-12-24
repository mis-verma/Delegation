import { useNavigate } from 'react-router';
import { Copy, MoreVertical, Pause, Pencil, Play, Trash2, UserPlus } from 'lucide-react';
import { Dropdown, Switch } from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { useSetChecklistDefinitionActiveMutation } from '../hook';
import { addPeoplePath, definitionState } from './definitionState';
import type { ChecklistDefinition } from '../../../api/checklistDefinitions';

interface DefinitionProps {
  definition: ChecklistDefinition;
}

interface DefinitionMenuProps extends DefinitionProps {
  onDelete: () => void;
  deleting: boolean;
  /** Adds Pause or Resume, for places with no switch beside the menu. */
  withPause?: boolean;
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
      onClick={() => navigate(addPeoplePath(id), { viewTransition: true })}
      className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-surface px-3 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 hover:border-primary-300 hover:text-primary-700 focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:h-11 dark:hover:text-primary-300"
    >
      <UserPlus size={16} aria-hidden />
      Add people
    </button>
  );
};

/** The on/off switch a table row has. */
const DefinitionToggle = ({ definition }: DefinitionProps) => {
  const canManage = useCanManage();
  const setActive = useSetChecklistDefinitionActiveMutation();
  const { id, name, isActive } = definition;
  if (!canManage) return null;
  return (
    // The list flips optimistically, so the switch stays put while saving (no spinner swap) and ignores repeat taps.
    <Switch
      checked={isActive}
      onChange={(next) => { if (!setActive.isPending) setActive.mutate({ id, isActive: next }); }}
      aria-label={`${isActive ? 'Pause' : 'Resume'} ${name}`}
    />
  );
};

const SWITCH_LOOK = {
  pause: { label: 'Pause', hint: "Take it off everyone's list", icon: Pause, tone: 'bg-gold-deep' },
  resume: { label: 'Resume', hint: "Put it back on people's lists", icon: Play, tone: 'bg-success-strong' },
} as const;

export const DefinitionMenu = ({ definition, onDelete, deleting, withPause = false }: DefinitionMenuProps) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canManage = useCanManage();
  const setActive = useSetChecklistDefinitionActiveMutation();
  const { id, name, isActive } = definition;
  if (!canManage) return null;
  const canPause = withPause && definitionState(definition) !== 'draft';
  return (
    <span className="relative z-10 shrink-0">
      <Dropdown
        align="end"
        title={name}
        items={[
          { label: 'Edit in builder', hint: 'Questions, people and times', icon: Pencil, tone: 'bg-primary-600', onClick: () => navigate(`/admin/scheduled-checklists/builder/${id}`, { viewTransition: true }) },
          ...(canPause ? [{ ...SWITCH_LOOK[isActive ? 'pause' : 'resume'], onClick: () => setActive.mutate({ id, isActive: !isActive }) }] : []),
          { label: 'Duplicate', hint: 'Start a new one from this', icon: Copy, tone: 'bg-status-approve', onClick: () => navigate(`/admin/scheduled-checklists/builder?copyFrom=${id}`, { viewTransition: true }) },
          ...(user?.role === 'ADMIN' ? [{ label: 'Delete', hint: 'Its past runs go too', icon: Trash2, tone: 'bg-alert', variant: 'destructive' as const, separatorBefore: true, onClick: onDelete }] : []),
        ]}
        trigger={
          <button
            type="button"
            aria-label={`More actions for ${name}`}
            disabled={deleting}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:opacity-50 data-[state=open]:bg-surface-hover data-[state=open]:text-text sm:size-9 pointer-coarse:size-11"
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

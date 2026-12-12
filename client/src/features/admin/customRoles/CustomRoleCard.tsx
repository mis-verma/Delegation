import { memo } from 'react';
import { Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BadgeBandLabel, BadgeIconTile, EntityCardActions, IdBadge, ROLE_LOOK, StatusPill } from '../../../components';
import type { CustomRole } from '../../../api/customRoles';
import { ROLE_META } from '../roleBadge';
import { RolePill } from '../users/UserBits';
import { roleBadgeTone } from './roleLookTone';

interface CustomRoleCardProps {
  role: CustomRole;
  isUpdating: boolean;
  isDeleting: boolean;
  onEdit: (role: CustomRole) => void;
  onDelete: (role: CustomRole) => void;
  onToggleActive: (role: CustomRole) => void;
}

export const CustomRoleCard = memo(({ role, isUpdating, isDeleting, onEdit, onDelete, onToggleActive }: CustomRoleCardProps) => {
  const tone = roleBadgeTone(role.baseRole);
  return (
    <IdBadge
      tone={tone}
      muted={!role.isActive}
      busy={isDeleting}
      band={<BadgeBandLabel icon={<Users />} label={`${role.peopleCount} ${role.peopleCount === 1 ? 'person' : 'people'}`} />}
      actions={
        <EntityCardActions
          onEdit={() => onEdit(role)}
          onDelete={() => onDelete(role)}
          isDeleting={isDeleting}
          editLabel={`Edit ${role.name} role`}
          deleteLabel={`Delete ${role.name} role`}
        />
      }
      leadShape="square"
      lead={<BadgeIconTile icon={ROLE_LOOK[role.baseRole].icon} tone={tone} />}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="min-w-0">
          <button
            type="button"
            onClick={() => onEdit(role)}
            title={role.name}
            className={cn(
              'max-w-full cursor-pointer text-left t-card font-display font-bold leading-snug line-clamp-2 break-words outline-none transition-colors duration-150',
              'after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-primary-500/50',
              role.isActive ? 'text-text group-hover:text-primary-600 dark:group-hover:text-primary-400' : 'text-text-secondary',
            )}
          >
            {role.name}
          </button>
        </h3>
        <p className={cn('t-meta font-display line-clamp-2', role.description ? 'text-text-muted' : 'text-text-light')}>{role.description || 'No description'}</p>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/60 pt-3">
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="t-meta font-display text-text-muted">Behaves like</span>
          <RolePill role={role.baseRole} label={ROLE_META[role.baseRole].label} />
        </span>
        <span className="relative z-10">
          <StatusPill active={role.isActive} isUpdating={isUpdating} onToggle={() => onToggleActive(role)} ariaLabel={`${role.isActive ? 'Turn off' : 'Turn on'} ${role.name}`} />
        </span>
      </div>
    </IdBadge>
  );
});
CustomRoleCard.displayName = 'CustomRoleCard';

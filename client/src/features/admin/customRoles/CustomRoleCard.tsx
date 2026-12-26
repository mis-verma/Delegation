import { memo } from 'react';
import { CircleOff, CirclePower, Eye, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BadgeIconTile, CardFact, CardFacts, CompactCard, COMPACT_CARD_TITLE, EntityCardActions, MUTED_TONE, ROLE_LOOK, Switch } from '../../../components';
import type { CustomRole } from '../../../api/customRoles';
import { ROLE_META } from '../roleBadge';
import { RoleChip } from '../../../components/roleChip';
import { peopleCount } from '../users/userDisplay';
import { REACH_LABEL, roleBadgeTone } from './roleLookTone';

interface CustomRoleCardProps {
  role: CustomRole;
  isUpdating: boolean;
  isDeleting: boolean;
  onEdit: (role: CustomRole) => void;
  onDelete: (role: CustomRole) => void;
  onToggleActive: (role: CustomRole) => void;
}

export const CustomRoleCard = memo(({ role, isUpdating, isDeleting, onEdit, onDelete, onToggleActive }: CustomRoleCardProps) => {
  const base = ROLE_META[role.baseRole];
  return (
    <CompactCard
      busy={isDeleting || isUpdating}
      lead={<BadgeIconTile icon={ROLE_LOOK[role.baseRole].icon} tone={role.isActive ? roleBadgeTone(role.baseRole) : MUTED_TONE} size="md" />}
      title={
        <button
          type="button"
          onClick={() => onEdit(role)}
          className={cn(COMPACT_CARD_TITLE, 'group-hover:text-primary-600 dark:group-hover:text-primary-300', role.isActive ? 'text-text' : 'text-text-muted')}
        >
          {role.name}
        </button>
      }
      tags={
        <>
          <span className="t-meta font-display text-text-muted">Behaves like</span>
          <RoleChip role={role.baseRole} label={base.label} />
        </>
      }
      phoneLine={[base.label, role.peopleCount === 0 ? 'Nobody yet' : peopleCount(role.peopleCount), !role.isActive && 'Turned off']}
      menu={
        <EntityCardActions
          onEdit={() => onEdit(role)}
          onDelete={() => onDelete(role)}
          isDeleting={isDeleting}
          editLabel={`Edit ${role.name} role`}
          deleteLabel={`Delete ${role.name} role`}
          extraItems={[{ label: role.isActive ? 'Turn off' : 'Turn on', icon: role.isActive ? CircleOff : CirclePower, onClick: () => onToggleActive(role) }]}
        />
      }
      footer={
        <label className="relative z-10 flex h-11 cursor-pointer items-center justify-between gap-3 px-4 t-meta font-display font-semibold text-text-secondary">
          {role.isActive ? 'Can be given to people' : 'Turned off'}
          <Switch checked={role.isActive} disabled={isUpdating} onChange={() => onToggleActive(role)} aria-label={`${role.name} can be given to people`} />
        </label>
      }
    >
      <p className="line-clamp-2 t-meta font-display leading-relaxed text-text-muted">{role.description || base.description}</p>
      <div className="mt-auto">
        <CardFacts>
          <CardFact icon={Users} name="People with this role" quiet={role.peopleCount === 0}>{role.peopleCount === 0 ? 'Nobody yet' : peopleCount(role.peopleCount)}</CardFact>
          <CardFact icon={Eye} name="What they see">{REACH_LABEL[base.scope]}</CardFact>
        </CardFacts>
      </div>
    </CompactCard>
  );
});
CustomRoleCard.displayName = 'CustomRoleCard';

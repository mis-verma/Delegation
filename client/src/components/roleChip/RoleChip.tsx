import { cn } from '@/lib/utils';
import { IconChip } from '../iconChip';
import { ROLE_LABEL } from '../../features/admin/roleBadge';
import type { Role } from '../../api/auth';
import { ROLE_LOOK } from './roleLook';

interface RoleChipProps {
  role: Role;
  label?: string;
  compact?: boolean;
  /** The round icon alone; the role is its tooltip and is still read out. */
  iconOnly?: boolean;
  className?: string;
}

export const RoleChip = ({ role, label, compact = false, iconOnly = false, className }: RoleChipProps) => {
  const look = ROLE_LOOK[role] ?? ROLE_LOOK.USER;
  const name = label ?? ROLE_LABEL[role] ?? role;
  return (
    <IconChip
      icon={compact ? false : look.icon}
      tone={look.tone}
      label={name}
      title={iconOnly ? name : undefined}
      className={cn(iconOnly && 'shrink-0 gap-0 not-last:pr-0', className)}
      labelClassName={iconOnly ? 'sr-only' : undefined}
    />
  );
};

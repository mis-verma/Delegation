import { memo } from 'react';
import { cn } from '@/lib/utils';
import { Avatar, DepartmentChip, PresenceChip, RoleChip, StoreChip } from '../../../components';
import { resolveAvatarUrl } from '../../../lib/uploadsBase';
import type { AdminUser, UserPresence } from '../../../api/admin';
import { presenceLabel } from '../presenceDisplay';
import { OccupationTag } from './UserBits';
import { UserActionsMenu, type UserActionHandlers } from './UserActionsMenu';
import { deactivatedLabel, fullName, type DepartmentNameOf } from './userDisplay';
import { useCustomRoleNames } from '../customRoles/useCustomRoleNames';

interface UserRowsProps extends UserActionHandlers {
  users: readonly AdminUser[];
  departmentNameOf: DepartmentNameOf;
  storeNames: ReadonlyMap<string, string>;
  presenceById: ReadonlyMap<string, UserPresence>;
  busyId?: string;
  selfId?: string;
  /** Under a team's heading its department is already named, and so is its store unless this person works in another. */
  team?: { storeId: string | null };
}

export const UserRows = memo(({ users, departmentNameOf, storeNames, presenceById, busyId, selfId, team, ...handlers }: UserRowsProps) => {
  const customRoleNames = useCustomRoleNames();
  return (
  <ul className="flex flex-col gap-2">
    {users.map((user) => {
      const name = fullName(user);
      const presence = presenceById.get(user.id);
      const department = departmentNameOf(user);
      const store = user.storeId ? storeNames.get(user.storeId) : undefined;
      return (
        <li
          key={user.id}
          className={cn('flex items-center gap-3 rounded-lg border border-border/60 bg-surface p-2.5 sm:px-3', !user.isActive && 'bg-surface-hover/30', busyId === user.id && 'pointer-events-none opacity-50')}
        >
          <Avatar name={name} src={resolveAvatarUrl(user.avatarUrl)} size="md" online={presence?.online} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <button
              type="button"
              onClick={() => handlers.onEdit(user)}
              aria-label={`Edit ${name}`}
              className="w-fit max-w-full cursor-pointer rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
            >
              <span className={cn('line-clamp-2 break-words t-card font-display font-bold leading-snug', user.isActive ? 'text-text' : 'text-text-secondary')}>{name}</span>
            </button>
            <span className="flex flex-wrap items-center gap-1.5">
              <RoleChip role={user.role} label={user.customRoleId ? customRoleNames.get(user.customRoleId) : undefined} compact />
              <OccupationTag id={user.occupationId} />
              {department && !team && <DepartmentChip name={department} iconOnlyOnMobile />}
              {store && (!team || team.storeId !== user.storeId) && <StoreChip name={store} className={team ? undefined : 'max-sm:hidden'} />}
            </span>
          </div>
          <span className="hidden shrink-0 md:inline-flex">
            <PresenceChip online={presence?.online} text={presenceLabel(presence)} deactivated={!user.isActive} deactivatedLabel={deactivatedLabel(user)} />
          </span>
          <UserActionsMenu user={user} isBusy={busyId === user.id} isSelf={user.id === selfId} {...handlers} />
        </li>
      );
    })}
  </ul>
  );
});
UserRows.displayName = 'UserRows';

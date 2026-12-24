import { memo } from 'react';
import { Check } from 'lucide-react';
import { avatarColorClass } from '../../lib/avatarColors';
import { getInitials } from '../../lib/getInitials';
import type { AssignableUser } from '../../api/users';
import { cn } from '@/lib/utils';
import { userLabel } from './people';

/** One person to tick. Redraws only when its own tick changes. */
export const UserRow = memo(({ user, nameIsShared, checked, onToggle }: { user: AssignableUser; nameIsShared: boolean; checked: boolean; onToggle: (id: string) => void }) => {
  const name = userLabel(user);
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onToggle(user.id)}
      className={cn(
        'flex cursor-pointer touch-manipulation items-center gap-2.5 rounded-md px-2 py-2 text-left font-display text-sm transition-colors duration-150 ease-out pointer-coarse:min-h-12 pointer-coarse:px-3',
        // Rows out of view are not laid out or painted, which keeps a long list light.
        '[contain-intrinsic-size:auto_3rem] [content-visibility:auto]',
        'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40',
        checked ? 'bg-primary-500/10 text-text' : 'text-text-secondary pointer-fine:hover:bg-surface-hover pointer-fine:hover:text-text',
      )}
    >
      <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full t-meta font-bold text-white pointer-coarse:size-8', avatarColorClass(name))}>
        {getInitials(name)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{name}</span>
        {nameIsShared && <span className="truncate t-meta text-text-muted">{user.email}</span>}
      </span>
      {(user.role === 'MANAGER' || user.role === 'SENIOR') && (
        <span className="shrink-0 rounded-full bg-primary-500/10 px-1.5 py-0.5 font-display t-meta font-bold text-primary-700 dark:text-primary-400">
          HOD
        </span>
      )}
      <span
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors duration-150 ease-out pointer-coarse:size-5',
          checked ? 'border-primary-600 bg-primary-600 text-white' : 'border-border-hover text-transparent',
        )}
      >
        <Check size={10} strokeWidth={3} className={cn('transition-transform duration-150 ease-out', checked ? 'scale-100' : 'scale-50')} aria-hidden />
      </span>
    </button>
  );
});
UserRow.displayName = 'UserRow';

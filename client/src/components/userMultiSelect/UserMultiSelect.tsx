import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Loader2, Search } from 'lucide-react';
import { useAssignableUsersQuery } from '../../features/tickets/hook';
import { avatarColorClass } from '../../lib/avatarColors';
import { getInitials } from '../../lib/getInitials';
import { useInstantChoice } from '../slidingTabs/useInstantChoice';
import type { AssignableUser } from '../../api/users';
import { cn } from '@/lib/utils';

interface UserMultiSelectProps {
  departmentId?: string;
  storeId?: string;
  storeIds?: string[];
  selected: string[];
  onChange: (ids: string[]) => void;
  departments?: { id: string; name: string }[];
  all?: boolean;
  emptyHint?: ReactNode;
  /** Let the list grow with its content below `sm`, so it does not scroll inside a scrolling sheet. */
  growOnPhone?: boolean;
}

const userLabel = (u: AssignableUser) => `${u.firstName} ${u.lastName ?? ''}`.trim();

const NO_USERS: AssignableUser[] = [];

const UserRow = memo(({ user, checked, onToggle }: { user: AssignableUser; checked: boolean; onToggle: (id: string) => void }) => {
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
      <span className="min-w-0 flex-1 truncate">{name}</span>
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

const groupByDepartment = (users: AssignableUser[], departments: { id: string; name: string }[]) => {
  const nameById = new Map(departments.map((d) => [d.id, d.name]));
  const byDept = new Map<string, AssignableUser[]>();
  const unassigned: AssignableUser[] = [];
  for (const u of users) {
    const deptName = u.departmentId ? nameById.get(u.departmentId) : undefined;
    if (!deptName) { unassigned.push(u); continue; }
    const list = byDept.get(deptName) ?? [];
    list.push(u);
    byDept.set(deptName, list);
  }
  const sorted = [...byDept.entries()].sort(([a], [b]) => a.localeCompare(b));
  if (unassigned.length) sorted.push(['No department', unassigned]);
  return sorted;
};

export const UserMultiSelect = ({ departmentId, storeId, storeIds, selected, onChange, departments, emptyHint, all = false, growOnPhone = false }: UserMultiSelectProps) => {
  const { data: allUsers = NO_USERS, isLoading } = useAssignableUsersQuery(departmentId, storeId, storeIds);
  const [query, setQuery] = useState('');
  const showSearch = allUsers.length > 8;
  const needle = query.trim().toLowerCase();
  const users = useMemo(() => (needle ? allUsers.filter((u) => userLabel(u).toLowerCase().includes(needle)) : allUsers), [allUsers, needle]);
  const groups = useMemo(() => (departments?.length ? groupByDepartment(users, departments) : null), [users, departments]);
  // The tick shows at once; the page around the list catches up right after, so quick taps never wait for it.
  const [shown, choose] = useInstantChoice(selected, onChange);
  const picked = useMemo(() => new Set(shown), [shown]);

  // The rows keep one stable handler, so a tap redraws only the row that changed.
  const latest = useRef({ shown, choose });
  useEffect(() => {
    latest.current = { shown, choose };
  });
  const toggle = useCallback((id: string) => {
    const { shown: ids, choose: change } = latest.current;
    const next = ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];
    // Two taps can land before the next draw; the second one must build on the first.
    latest.current = { shown: next, choose: change };
    change(next);
  }, []);

  if (!all && !departmentId && !storeId && !storeIds?.length) {
    return (
      <div className="p-3 text-sm font-display text-text-muted bg-surface-hover/40 border border-border rounded-lg">
        Select a department or store first.
      </div>
    );
  }

  const renderUserRow = (u: AssignableUser) => <UserRow key={u.id} user={u} checked={picked.has(u.id)} onToggle={toggle} />;

  return (
    <div className={cn('relative flex max-h-72 flex-col overflow-hidden rounded-lg border border-border bg-surface max-sm:max-h-[min(55svh,24rem)]', growOnPhone && 'max-sm:max-h-none')}>
      {showSearch && (
        <div className="shrink-0 border-b border-border/60 p-1.5">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-light pointer-events-none" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people…"
              aria-label="Search people"
              className="field-box pl-8 pr-2"
            />
          </div>
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain custom-scrollbar p-1.5 pb-5">
      {isLoading && (
        <p className="flex items-center gap-2 t-meta font-display text-text-muted px-2 py-2">
          <Loader2 size={13} className="animate-spin" /> Loading users…
        </p>
      )}
      {!isLoading && !allUsers.length && (
        emptyHint ?? <p className="t-meta font-display text-text-muted px-2 py-2">No assignable users in this scope.</p>
      )}
      {!isLoading && !!allUsers.length && !users.length && (
        <p className="t-meta font-display text-text-muted px-2 py-2">No one matches "{query.trim()}".</p>
      )}
      {!isLoading && groups
        ? groups.map(([deptName, deptUsers]) => (
            <div key={deptName} className="flex flex-col gap-0.5">
              <p className="px-2 pt-2 pb-1 t-meta font-display font-bold tracking-wider text-text-light first:pt-1">
                {deptName}
              </p>
              {deptUsers.map(renderUserRow)}
            </div>
          ))
        : users.map(renderUserRow)}
      </div>
      {/* A fade painted on top: a mask on the scrolling list itself would be redrawn on every scroll and tap. */}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-linear-to-t from-surface to-transparent" aria-hidden />
    </div>
  );
};

import { useMemo, useState, type ReactNode } from 'react';
import { Loader2, Search } from 'lucide-react';
import { useAssignableUsersQuery } from '../../features/tickets/hook';
import type { AssignableUser } from '../../api/users';
import { cn } from '@/lib/utils';
import { groupByDepartment, sharedNameIds, userLabel } from './people';
import { UserRow } from './UserRow';
import { usePickedPeople } from './usePickedPeople';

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

const NO_USERS: AssignableUser[] = [];

export const UserMultiSelect = ({ departmentId, storeId, storeIds, selected, onChange, departments, emptyHint, all = false, growOnPhone = false }: UserMultiSelectProps) => {
  const { data: allUsers = NO_USERS, isLoading } = useAssignableUsersQuery(departmentId, storeId, storeIds);
  const [query, setQuery] = useState('');
  const showSearch = allUsers.length > 8;
  const needle = query.trim().toLowerCase();
  const users = useMemo(() => (needle ? allUsers.filter((u) => userLabel(u).toLowerCase().includes(needle)) : allUsers), [allUsers, needle]);
  const groups = useMemo(() => (departments?.length ? groupByDepartment(users, departments) : null), [users, departments]);
  const sharedNames = useMemo(() => sharedNameIds(allUsers), [allUsers]);
  const { picked, toggle } = usePickedPeople(selected, onChange);

  if (!all && !departmentId && !storeId && !storeIds?.length) {
    return (
      <div className="p-3 text-sm font-display text-text-muted bg-surface-hover/40 border border-border rounded-lg">
        Select a department or store first.
      </div>
    );
  }

  const renderUserRow = (u: AssignableUser) => <UserRow key={u.id} user={u} nameIsShared={sharedNames.has(u.id)} checked={picked.has(u.id)} onToggle={toggle} />;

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
        ? groups.map(({ id, name, users: people }) => (
            <div key={id} className="flex flex-col gap-0.5">
              <p className="px-2 pt-2 pb-1 t-meta font-display font-bold tracking-wider text-text-light first:pt-1">
                {name}
              </p>
              {people.map(renderUserRow)}
            </div>
          ))
        : users.map(renderUserRow)}
      </div>
      {/* A fade painted on top: a mask on the scrolling list itself would be redrawn on every scroll and tap. */}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-linear-to-t from-surface to-transparent" aria-hidden />
    </div>
  );
};

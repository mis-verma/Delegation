import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, Search, SearchX, Users } from 'lucide-react';
import { useAssignableUsersQuery } from '../../features/tickets/hook';
import type { AssignableUser } from '../../api/users';
import { cn } from '@/lib/utils';
import { Button } from '../button';
import { InlineError } from '../inlineError';
import { Skeleton } from '../skeleton';
import { PickerShell } from '../dateTime/PickerShell';
import { groupByDepartment, sharedNameIds, userLabel, type PeopleGroup } from './people';
import { UserRow } from './UserRow';
import { usePickedPeople } from './usePickedPeople';

interface PeoplePickerProps {
  /** Names the list, and heads the sheet on a phone. */
  title: string;
  storeIds?: string[];
  /** The people to list, when the caller already has them. Otherwise everyone the viewer can assign work to. */
  people?: AssignableUser[];
  departments: { id: string; name: string }[];
  selected: string[];
  onChange: (ids: string[]) => void;
  placeholder?: string;
  everyoneLabel?: string;
  emptyHint?: ReactNode;
  /** Switches that change who is listed, under the search box. */
  tools?: ReactNode;
}

/** Taller than a plain list: names sit two to a row, under department headings. */
const LIST_HEIGHT = 420;

const NO_USERS: AssignableUser[] = [];

const pickedText = (count: number) => `${count} ${count === 1 ? 'person' : 'people'} picked`;

interface GroupHeadProps {
  label: string;
  users: readonly AssignableUser[];
  picked: ReadonlySet<string>;
  /** Left out while searching: "all" would then mean only the names in view. */
  onSetAll?: (ids: string[], on: boolean) => void;
}

const GroupHead = ({ label, users, picked, onSetAll }: GroupHeadProps) => {
  const count = users.filter((u) => picked.has(u.id)).length;
  const all = count === users.length;
  return (
    <div className="flex min-h-9 items-center justify-between gap-2 pl-2">
      <h4 className="min-w-0 truncate text-sm font-display font-bold text-text">
        {label} <span className="t-meta font-medium tabular-nums text-text-muted">{count > 0 ? `${count} of ${users.length}` : users.length}</span>
      </h4>
      {onSetAll && (
        <Button variant="ghost" size="sm" aria-label={`${all ? 'Clear' : 'Select all'}: ${label}`} onClick={() => onSetAll(users.map((u) => u.id), !all)} className="shrink-0 pointer-coarse:h-11">
          {all ? 'Clear' : 'Select all'}
        </Button>
      )}
    </div>
  );
};

interface PeopleListProps {
  groups: PeopleGroup[];
  sharedNames: ReadonlySet<string>;
  picked: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onSetAll?: (ids: string[], on: boolean) => void;
}

/** Fills the first view of the list. */
const FIRST_ROWS = 24;

/** The rows in view are drawn as the list opens and the rest right after, so a big store opens as fast as a small one. */
const PeopleList = ({ groups, sharedNames, picked, onToggle, onSetAll }: PeopleListProps) => {
  const limit = useDeferredValue(Infinity, FIRST_ROWS);
  const sections = useMemo(() => {
    const starts = groups.map((_, i) => groups.slice(0, i).reduce((n, group) => n + group.users.length, 0));
    return groups.map(({ id, name, users }, i) => ({ id, name, users, rows: users.slice(0, Math.max(0, limit - starts[i])) })).filter((s) => s.rows.length > 0);
  }, [groups, limit]);

  return sections.map(({ id, name, users, rows }) => (
    <section key={id} aria-label={name} className="flex flex-col gap-0.5 not-first:border-t not-first:border-border/60 not-first:pt-1.5">
      <GroupHead label={name} users={users} picked={picked} onSetAll={onSetAll} />
      <div className="grid grid-cols-1 gap-0.5 @lg/people:grid-cols-2 @lg/people:gap-x-2">
        {rows.map((u) => <UserRow key={u.id} user={u} nameIsShared={sharedNames.has(u.id)} checked={picked.has(u.id)} onToggle={onToggle} />)}
      </div>
    </section>
  ));
};

/** Pick many people from one field: a list by department that opens under it, or as a sheet on a phone. */
export const PeoplePicker = ({ title, storeIds, people, departments, selected, onChange, placeholder = 'Pick people', everyoneLabel = 'Everyone', emptyHint, tools }: PeoplePickerProps) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { data: assignable = NO_USERS, isLoading, isError, refetch } = useAssignableUsersQuery(undefined, undefined, storeIds, !people);
  const everyone = people ?? assignable;
  const { picked, toggle, setPeople } = usePickedPeople(selected, onChange);

  const needle = query.trim().toLowerCase();
  const groups = useMemo(() => {
    const all = groupByDepartment(everyone, departments);
    if (!needle) return all;
    // A department's own name finds all of its people.
    return all
      .map((group) => (group.name.toLowerCase().includes(needle) ? group : { ...group, users: group.users.filter((u) => userLabel(u).toLowerCase().includes(needle)) }))
      .filter((group) => group.users.length > 0);
  }, [everyone, departments, needle]);
  const sharedNames = useMemo(() => sharedNameIds(everyone), [everyone]);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) setQuery('');
  };

  const list = () => {
    if (isLoading) return <div className="flex flex-col gap-2" aria-busy="true">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10 rounded-md" />)}</div>;
    if (isError) return <InlineError message="We couldn't load the people." onRetry={() => void refetch()} />;
    if (!everyone.length) return emptyHint ?? <p className="px-2 py-2 text-sm text-text-muted">Nobody here can be picked yet.</p>;
    if (!groups.length) {
      return (
        <p className="flex items-center gap-2 px-2 py-2 text-sm text-text-muted">
          <SearchX size={16} className="shrink-0" aria-hidden />
          No one matches "{query.trim()}"
        </p>
      );
    }
    return (
      <div className="flex flex-col gap-2">
        {!needle && groups.length > 1 && <GroupHead label={everyoneLabel} users={everyone} picked={picked} onSetAll={setPeople} />}
        <PeopleList groups={groups} sharedNames={sharedNames} picked={picked} onToggle={toggle} onSetAll={needle ? undefined : setPeople} />
      </div>
    );
  };

  return (
    <PickerShell
      bare
      list
      listHeight={LIST_HEIGHT}
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      popoverClassName="min-w-72"
      sheetFooter={<Button onClick={() => setOpen(false)} className="h-11 w-full">{picked.size ? `Done, ${pickedText(picked.size)}` : 'Done'}</Button>}
      trigger={(
        <button type="button" className="field-box group flex cursor-pointer items-center gap-2 text-left">
          <Users size={16} className="shrink-0 text-text-muted" aria-hidden />
          <span className={cn('min-w-0 flex-1 truncate', !picked.size && 'text-text-muted')}>{picked.size ? pickedText(picked.size) : placeholder}</span>
          <ChevronDown size={16} className="shrink-0 text-text-muted transition-transform duration-150 ease-out group-aria-expanded:rotate-180" aria-hidden />
        </button>
      )}
    >
      <div className="@container/people flex min-h-0 flex-1 flex-col gap-2">
        <div className="flex shrink-0 flex-col gap-2">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-light" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a name or department"
              aria-label="Search people"
              autoComplete="off"
              enterKeyHint="search"
              className="field-box pl-9"
            />
          </div>
          {tools}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain custom-scrollbar">{list()}</div>
      </div>
    </PickerShell>
  );
};

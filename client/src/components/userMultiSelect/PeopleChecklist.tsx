import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { Search, SearchX } from 'lucide-react';
import type { AssignableUser } from '../../api/users';
import { Button } from '../button';
import { InlineError } from '../inlineError';
import { RollingCount } from '../rollingCount';
import { Skeleton } from '../skeleton';
import { SlidingTabs } from '../slidingTabs';
import { groupByDepartment, groupByOccupation, personMatches, sharedNameIds, underName, type PeopleGroup } from './people';
import { UserRow } from './UserRow';

export type PeopleGrouping = 'department' | 'occupation';

const GROUPINGS: { value: PeopleGrouping; label: string }[] = [
  { value: 'department', label: 'By department' },
  { value: 'occupation', label: 'By occupation' },
];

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
        {label} <span className="t-meta font-medium tabular-nums text-text-muted">{count > 0 ? <><RollingCount value={count} /> of {users.length}</> : users.length}</span>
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
  /** What stands under each name. */
  noteOf: (user: AssignableUser) => string | null | undefined;
  sharedNames: ReadonlySet<string>;
  picked: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onSetAll?: (ids: string[], on: boolean) => void;
}

/** Fills the first view of the list. */
const FIRST_ROWS = 24;

/** The rows in view are drawn as the list opens and the rest right after, so a big store opens as fast as a small one. */
const PeopleList = ({ groups, noteOf, sharedNames, picked, onToggle, onSetAll }: PeopleListProps) => {
  const limit = useDeferredValue(Infinity, FIRST_ROWS);
  const sections = useMemo(() => {
    const starts = groups.map((_, i) => groups.slice(0, i).reduce((n, group) => n + group.users.length, 0));
    return groups.map(({ id, name, users }, i) => ({ id, name, users, rows: users.slice(0, Math.max(0, limit - starts[i])) })).filter((s) => s.rows.length > 0);
  }, [groups, limit]);

  return sections.map(({ id, name, users, rows }) => (
    <section key={id ?? 'none'} aria-label={name} className="flex flex-col gap-0.5 not-first:border-t not-first:border-border/60 not-first:pt-1.5">
      <GroupHead label={name} users={users} picked={picked} onSetAll={onSetAll} />
      <div className="grid grid-cols-1 gap-0.5 @lg/people:grid-cols-2 @lg/people:gap-x-2">
        {rows.map((u) => <UserRow key={u.id} user={u} note={noteOf(u)} nameIsShared={sharedNames.has(u.id)} checked={picked.has(u.id)} onToggle={onToggle} />)}
      </div>
    </section>
  ));
};

export interface PeopleChecklistProps {
  people: readonly AssignableUser[];
  departments: readonly { id: string; name: string }[];
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  picked: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onSetAll: (ids: string[], on: boolean) => void;
  /** Heads a row that picks everybody. Left out: no such row. */
  everyoneLabel?: string;
  emptyHint?: ReactNode;
  /** How the list opens. Occupation needs at least one person who has one. */
  groupBy?: PeopleGrouping;
  /** Switches that change who is listed, under the search box. */
  tools?: ReactNode;
  /** People kept together at the top, under a heading of their own. Keep the same object between draws. */
  pinned?: { label: string; ids: ReadonlySet<string> };
  /** Something to say under a name besides the occupation. It stands in for the department. */
  detailOf?: (user: AssignableUser) => string | undefined;
}

/** People to tick, found by name, occupation or department. Fills the height it is given and scrolls inside it. */
export const PeopleChecklist = ({ people: everyone, departments, isLoading, isError, onRetry, picked, onToggle, onSetAll, everyoneLabel, emptyHint, groupBy = 'department', tools, pinned, detailOf }: PeopleChecklistProps) => {
  const [query, setQuery] = useState('');
  const [grouping, setGrouping] = useState(groupBy);

  const hasOccupations = useMemo(() => everyone.some((u) => u.occupation), [everyone]);
  const byOccupation = hasOccupations && grouping === 'occupation';
  const departmentNames = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);
  // The heading says one of the two, so the row says the other.
  const noteOf = (u: AssignableUser) => {
    const detail = detailOf?.(u);
    if (!byOccupation || pinned?.ids.has(u.id)) return underName(u.occupation, detail);
    return detail ?? departmentNames.get(u.departmentId ?? '');
  };

  const needle = query.trim().toLowerCase();
  const groups = useMemo(() => {
    const rest = pinned ? everyone.filter((u) => !pinned.ids.has(u.id)) : everyone;
    const first = pinned ? everyone.filter((u) => pinned.ids.has(u.id)) : [];
    const all = [
      ...(first.length > 0 ? [{ id: 'pinned', name: pinned!.label, users: first }] : []),
      ...(byOccupation ? groupByOccupation(rest) : groupByDepartment(rest, departments)),
    ];
    if (!needle) return all;
    // A heading's own name finds all of its people.
    return all
      .map((group) => (group.name.toLowerCase().includes(needle) ? group : { ...group, users: group.users.filter((u) => personMatches(u, departmentNames.get(u.departmentId ?? ''), needle)) }))
      .filter((group) => group.users.length > 0);
  }, [everyone, pinned, departments, departmentNames, byOccupation, needle]);
  const sharedNames = useMemo(() => sharedNameIds(everyone), [everyone]);

  const list = () => {
    if (isLoading) return <div className="flex flex-col gap-2" aria-busy="true">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10 rounded-md" />)}</div>;
    if (isError) return <InlineError message="We couldn't load the people." onRetry={onRetry} />;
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
        {!needle && everyoneLabel && groups.length > 1 && <GroupHead label={everyoneLabel} users={everyone} picked={picked} onSetAll={onSetAll} />}
        <PeopleList groups={groups} noteOf={noteOf} sharedNames={sharedNames} picked={picked} onToggle={onToggle} onSetAll={needle ? undefined : onSetAll} />
      </div>
    );
  };

  return (
    <div className="@container/people flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-col gap-2">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-light" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={hasOccupations ? 'Name, occupation or department' : 'Name or department'}
            aria-label="Search people"
            autoComplete="off"
            enterKeyHint="search"
            className="field-box pl-9"
          />
        </div>
        {hasOccupations && <SlidingTabs label="Group people" value={byOccupation ? 'occupation' : 'department'} options={GROUPINGS} onChange={setGrouping} size="sm" fill />}
        {tools}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain custom-scrollbar">{list()}</div>
    </div>
  );
};

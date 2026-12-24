import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Button, Skeleton } from '../../../../components';
import { sharedNameIds, userLabel } from '../../../../components/userMultiSelect/people';
import { cn } from '@/lib/utils';
import { avatarColorClass } from '../../../../lib/avatarColors';
import { getInitials } from '../../../../lib/getInitials';
import { useAssignableUsersQuery, useDepartmentsQuery } from '../../hook';

interface SelectedPeopleChipsProps {
  ids: string[];
  onRemove?: (id: string) => void;
  label: string;
  groupByDepartment?: boolean;
}

interface Person {
  id: string;
  name: string;
  role?: string;
  /** Set when someone else has the same name. */
  email?: string;
}

/** A phone shows this many names, then a button for the rest. Wider screens show everyone. */
const PHONE_LIMIT = 6;

const PersonChip = memo(({ id, name, role, email, className, onRemove }: Person & { className?: string; onRemove?: (id: string) => void }) => (
  <li className={cn('view-enter inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-lg border border-border/60 bg-surface px-1.5 t-meta font-semibold text-text', onRemove && 'pointer-coarse:min-h-11', className)}>
    <span className={`flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold leading-none text-white ${avatarColorClass(name)}`} aria-hidden="true">{getInitials(name).slice(0, 1)}</span>
    <span className="min-w-0 truncate">{name}</span>
    {email && <span className="min-w-0 truncate font-medium text-text-muted">{email}</span>}
    {role === 'PC' && <span className="font-medium text-text-muted">PC</span>}
    {onRemove && (
      <button
        type="button"
        onClick={() => onRemove(id)}
        aria-label={`Remove ${name}`}
        className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-text-muted outline-none transition-colors duration-150 hover:bg-danger/10 hover:text-danger focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:size-11"
      >
        <X size={14} aria-hidden />
      </button>
    )}
  </li>
));
PersonChip.displayName = 'PersonChip';

export const SelectedPeopleChips = ({ ids, onRemove, label, groupByDepartment = false }: SelectedPeopleChipsProps) => {
  const everyone = useAssignableUsersQuery();
  const { data: departments = [] } = useDepartmentsQuery();
  const [showAll, setShowAll] = useState(false);

  const groups = useMemo(() => {
    const byId = new Map((everyone.data ?? []).map((u) => [u.id, u]));
    const deptName = new Map(departments.map((d) => [d.id, d.name]));
    const sharedNames = sharedNameIds(everyone.data ?? []);
    const map = new Map<string | null, { name: string; people: Person[] }>();
    for (const id of ids) {
      const person = byId.get(id);
      const departmentId = groupByDepartment ? person?.departmentId ?? null : null;
      const group = map.get(departmentId) ?? { name: (departmentId && deptName.get(departmentId)) || 'No department', people: [] };
      group.people.push({ id, name: person ? userLabel(person) : 'Person', role: person?.role, email: person && sharedNames.has(id) ? person.email : undefined });
      map.set(departmentId, group);
    }
    let before = 0;
    return [...map.entries()].map(([departmentId, { name, people }]) => {
      const start = before;
      before += people.length;
      return { departmentId, name, people, start };
    });
  }, [ids, everyone.data, departments, groupByDepartment]);

  const latestRemove = useRef(onRemove);
  useEffect(() => {
    latestRemove.current = onRemove;
  });
  const remove = useCallback((id: string) => latestRemove.current?.(id), []);

  if (ids.length === 0) return null;
  if (everyone.isPending) {
    return (
      <div className="flex flex-wrap gap-2" aria-busy="true">
        {ids.slice(0, 4).map((id) => <Skeleton key={id} className="h-8 w-28 rounded-lg" />)}
      </div>
    );
  }

  const beyondPhone = (position: number) => !showAll && position >= PHONE_LIMIT && 'max-sm:hidden';

  return (
    <div role="group" aria-label={label} className="flex flex-col gap-3">
      {groups.map(({ departmentId, name, people, start }) => (
        <div key={departmentId} className={cn('flex flex-col gap-1.5', beyondPhone(start))}>
          {groupByDepartment && (
            <span className="t-meta text-text-muted">
              {name} <span className="tabular-nums">({people.length})</span>
            </span>
          )}
          <ul className="flex flex-wrap gap-1.5 pointer-coarse:gap-2">
            {people.map((p, i) => (
              <PersonChip key={p.id} {...p} onRemove={onRemove && remove} className={beyondPhone(start + i) || undefined} />
            ))}
          </ul>
        </div>
      ))}
      {ids.length > PHONE_LIMIT && (
        <Button variant="ghost" size="sm" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)} className="self-start sm:hidden">
          {showAll ? 'Show fewer' : `Show all ${ids.length}`}
        </Button>
      )}
    </div>
  );
};

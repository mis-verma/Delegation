import { useMemo } from 'react';
import { X } from 'lucide-react';
import { Skeleton } from '../../../../components';
import { avatarColorClass } from '../../../../lib/avatarColors';
import { getInitials } from '../../../../lib/getInitials';
import { useAssignableUsersQuery, useDepartmentsQuery } from '../../hook';

interface SelectedPeopleChipsProps {
  ids: string[];
  onRemove?: (id: string) => void;
  label: string;
  groupByDepartment?: boolean;
}

const fullName = (u: { firstName: string; lastName: string | null }) => `${u.firstName} ${u.lastName ?? ''}`.trim();

export const SelectedPeopleChips = ({ ids, onRemove, label, groupByDepartment = false }: SelectedPeopleChipsProps) => {
  const everyone = useAssignableUsersQuery();
  const { data: departments = [] } = useDepartmentsQuery();

  const groups = useMemo(() => {
    const byId = new Map((everyone.data ?? []).map((u) => [u.id, u]));
    const deptName = new Map(departments.map((d) => [d.id, d.name]));
    const map = new Map<string, { id: string; name: string; role?: string }[]>();
    for (const id of ids) {
      const person = byId.get(id);
      const group = groupByDepartment ? (person?.departmentId ? deptName.get(person.departmentId) ?? 'Other' : 'No department') : '';
      const list = map.get(group) ?? [];
      list.push({ id, name: person ? fullName(person) : 'Person', role: person?.role });
      map.set(group, list);
    }
    return [...map.entries()];
  }, [ids, everyone.data, departments, groupByDepartment]);

  if (ids.length === 0) return null;
  if (everyone.isPending) {
    return (
      <div className="flex flex-wrap gap-2" aria-busy="true">
        {ids.slice(0, 4).map((id) => <Skeleton key={id} className="h-8 w-28 rounded-lg" />)}
      </div>
    );
  }

  return (
    <div role="group" aria-label={label} className="flex flex-col gap-3">
      {groups.map(([group, people]) => (
        <div key={group || 'all'} className="flex flex-col gap-1.5">
          {groupByDepartment && (
            <span className="t-meta text-text-muted">
              {group} <span className="tabular-nums">({people.length})</span>
            </span>
          )}
          <ul className="flex flex-wrap gap-1.5 pointer-coarse:gap-2">
            {people.map((p) => (
              <li key={p.id} className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-lg border border-border/60 bg-surface px-1.5 t-meta font-semibold text-text pointer-coarse:min-h-11">
                <span className={`flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold leading-none text-white ${avatarColorClass(p.name)}`} aria-hidden="true">{getInitials(p.name).slice(0, 1)}</span>
                <span className="min-w-0 truncate">{p.name}</span>
                {p.role === 'PC' && <span className="font-medium text-text-muted">PC</span>}
                {onRemove && (
                  <button
                    type="button"
                    onClick={() => onRemove(p.id)}
                    aria-label={`Remove ${p.name}`}
                    className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-text-muted outline-none transition-colors duration-150 hover:bg-danger/10 hover:text-danger focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:size-11"
                  >
                    <X size={14} aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
};

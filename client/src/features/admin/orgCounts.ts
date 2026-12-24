import type { AdminUser } from '../../api/admin';
import type { Department } from '../../api/departments';

export interface PeopleCount {
  active: number;
  inactive: number;
}

export const NOBODY: PeopleCount = { active: 0, inactive: 0 };

export const countPeopleBy = (users: AdminUser[], key: 'departmentId' | 'storeId'): Map<string, PeopleCount> => {
  const counts = new Map<string, PeopleCount>();
  users.forEach((u) => {
    const id = u[key];
    if (!id) return;
    const entry = counts.get(id) ?? { active: 0, inactive: 0 };
    if (u.isActive) entry.active += 1;
    else entry.inactive += 1;
    counts.set(id, entry);
  });
  return counts;
};

/** The same counts with every sub-department's people added to the department around it. */
export const withSubDepartments = (counts: Map<string, PeopleCount>, departments: readonly Pick<Department, 'id' | 'parentId'>[]): Map<string, PeopleCount> => {
  const totals = new Map(counts);
  for (const { id, parentId } of departments) {
    const own = parentId ? counts.get(id) : undefined;
    if (!parentId || !own) continue;
    const sum = totals.get(parentId) ?? NOBODY;
    totals.set(parentId, { active: sum.active + own.active, inactive: sum.inactive + own.inactive });
  }
  return totals;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const peopleText = ({ active, inactive }: PeopleCount): string => {
  if (inactive === 0) return plural(active, 'person', 'people');
  if (active === 0) return plural(inactive, 'deactivated person', 'deactivated people');
  return `${plural(active, 'person', 'people')} and ${inactive} deactivated`;
};

export const hasPeople = ({ active, inactive }: PeopleCount): boolean => active + inactive > 0;

export const isDuplicateName = (
  items: ReadonlyArray<{ id: string; name: string }> | undefined,
  name: string,
  ignoreId?: string,
): boolean => {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return false;
  return (items ?? []).some((i) => i.id !== ignoreId && i.name.trim().toLowerCase() === wanted);
};

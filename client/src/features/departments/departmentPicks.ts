import type { Department } from '../../api/departments';
import type { ListOption } from '../../components/dropdown/OptionList';
import { departmentOptions } from './departmentOptions';

type Place = { id: string; name: string };

const EVERY = 'every:';
const nameKey = (d: Pick<Department, 'shortName'>) => d.shortName.trim().toLowerCase();

/** Main departments that go by one name in two stores or more, such as the Sales of each store. */
const sharedByStores = (departments: readonly Department[]): Map<string, Department[]> => {
  const byName = new Map<string, Department[]>();
  for (const d of departments) {
    if (d.parentId || !d.storeId || !d.isActive) continue;
    const group = byName.get(nameKey(d));
    if (group) group.push(d);
    else byName.set(nameKey(d), [d]);
  }
  return new Map([...byName].filter(([, group]) => group.length > 1).sort(([a], [b]) => a.localeCompare(b)));
};

/**
 * Rows for picking whole departments: first one row per name that covers every store, then each store's own. A picked
 * department already includes its sub-departments, so those leave the list until it is taken off.
 */
export const departmentPickRows = (departments: readonly Department[], stores: readonly Place[], picked: readonly string[]): { options: ListOption[]; selected: string[] } => {
  const on = new Set(picked);
  const shared = sharedByStores(departments);
  const listed = departments.filter((d) => (d.isActive || on.has(d.id)) && !(d.parentId && on.has(d.parentId)));
  return {
    options: [
      ...[...shared].map(([key, group]) => ({ value: `${EVERY}${key}`, label: group[0].shortName, hint: `${group.length} stores`, group: 'Every store' })),
      ...departmentOptions(listed, stores),
    ],
    selected: [...picked, ...[...shared].filter(([, group]) => group.every((d) => on.has(d.id))).map(([key]) => `${EVERY}${key}`)],
  };
};

export const toggleDepartmentPick = (picked: readonly string[], value: string, departments: readonly Department[]): string[] => {
  const targets = value.startsWith(EVERY) ? (sharedByStores(departments).get(value.slice(EVERY.length)) ?? []).map((d) => d.id) : [value];
  const next = new Set(picked);
  if (targets.every((id) => next.has(id))) {
    for (const id of targets) next.delete(id);
    return [...next];
  }
  for (const id of targets) next.add(id);
  const inside = new Set(departments.filter((d) => d.parentId && next.has(d.parentId)).map((d) => d.id));
  return [...next].filter((id) => !inside.has(id));
};

/** "Sales (every store)" once each store's is picked, full names for the rest. Departments that are gone are left out. */
export const departmentPickNames = (picked: readonly string[], departments: readonly Department[]): string[] => {
  const on = new Set(picked);
  const whole = [...sharedByStores(departments).values()].filter((group) => group.every((d) => on.has(d.id)));
  const covered = new Set(whole.flat().map((d) => d.id));
  return [
    ...whole.map((group) => `${group[0].shortName} (every store)`),
    ...departments.filter((d) => on.has(d.id) && !covered.has(d.id)).map((d) => d.name),
  ];
};

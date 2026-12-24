import type { Department } from '../../api/departments';

type Place = { id: string; name: string };

/** Departments that belong to no single store. */
export const WHOLE_COMPANY = 'Whole company';

export interface StoreGroup<D, S> {
  /** The store's id, or null for departments of the whole company. */
  id: string | null;
  name: string;
  store: S | null;
  departments: D[];
}

/** Every store with its own departments under it, stores A-Z and the whole company last. Departments keep the order they came in. */
export const groupByStore = <D extends Pick<Department, 'storeId'>, S extends Place>(
  departments: readonly D[],
  stores: readonly S[],
): StoreGroup<D, S>[] => {
  const groups = new Map<string | null, StoreGroup<D, S>>(
    [...stores]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((store) => [store.id, { id: store.id, name: store.name, store, departments: [] }]),
  );
  const company: StoreGroup<D, S> = { id: null, name: WHOLE_COMPANY, store: null, departments: [] };
  for (const department of departments) (groups.get(department.storeId) ?? company).departments.push(department);
  return [...groups.values(), company];
};

export const byShortName = (a: Pick<Department, 'shortName'>, b: Pick<Department, 'shortName'>) => a.shortName.localeCompare(b.shortName);

/** Picker rows under a heading per store. The picked value reads in full, "Sales · Rohru". */
export const departmentOptions = (departments: readonly Department[], stores: readonly Place[]) =>
  groupByStore([...departments].sort(byShortName), stores).flatMap((group) =>
    group.departments.map((d) => ({ value: d.id, label: d.shortName, pickedLabel: d.name, group: group.name })));

/** A department's name beside a store: the store is left out when that same store is already shown. */
export const departmentLabelBeside = (department: Pick<Department, 'name' | 'shortName' | 'storeId'>, storeId: string | null): string =>
  department.storeId && department.storeId === storeId ? department.shortName : department.name;

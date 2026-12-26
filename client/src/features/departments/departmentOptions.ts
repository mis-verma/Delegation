import type { Department } from '../../api/departments';

type Place = { id: string; name: string };

const INSIDE = ' › ';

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

/** What a department is called inside its store: "Sales", or "Sales › Gold" for a sub-department. */
export const departmentPath = ({ name, shortName, parentId }: Pick<Department, 'name' | 'shortName' | 'parentId'>): string =>
  parentId ? `${name.slice(0, name.lastIndexOf(INSIDE))}${INSIDE}${shortName}` : shortName;

export interface DepartmentBranch<D> {
  department: D;
  subs: D[];
}

/** Main departments with their sub-departments under them, in the order they came in. A sub-department whose parent is not in the list stands on its own. */
export const nestDepartments = <D extends Pick<Department, 'id' | 'parentId'>>(departments: readonly D[]): DepartmentBranch<D>[] => {
  const branches = new Map<string, DepartmentBranch<D>>(departments.map((department) => [department.id, { department, subs: [] }]));
  return departments.flatMap((d) => {
    const parent = d.parentId ? branches.get(d.parentId) : undefined;
    if (!parent) return [branches.get(d.id)!];
    parent.subs.push(d);
    return [];
  });
};

/** Every store's departments A-Z, each followed by its own sub-departments. */
export const departmentsInOrder = <S extends Place>(departments: readonly Department[], stores: readonly S[]) =>
  groupByStore([...departments].sort(byShortName), stores).map((group) => ({
    ...group,
    departments: nestDepartments(group.departments).flatMap(({ department, subs }) => [department, ...subs]),
  }));

/** Picker rows under a heading per store. The picked value reads in full, "Sales · Rohru". */
export const departmentOptions = (departments: readonly Department[], stores: readonly Place[]) =>
  departmentsInOrder(departments, stores).flatMap((group) =>
    group.departments.map((d) => ({ value: d.id, label: departmentPath(d), pickedLabel: d.name, group: group.name })));

/** A department's name beside a store: the store is left out when that same store is already shown. */
export const departmentLabelBeside = (department: Pick<Department, 'name' | 'shortName' | 'storeId' | 'parentId'>, storeId: string | null): string =>
  department.storeId && department.storeId === storeId ? departmentPath(department) : department.name;

/** Whether a missing head is a gap to fix: not when it needs none, or when the head of the department it reports to looks after it. */
export const needsOwnHead = ({ headOptional, reportsToId }: Pick<Department, 'headOptional' | 'reportsToId'>): boolean => !headOptional && !reportsToId;

/** The departments that report to this one. */
export const reportingDepartmentIds = (departments: readonly Pick<Department, 'id' | 'reportsToId'>[], id: string | null | undefined): string[] =>
  id ? departments.filter((d) => d.reportsToId === id).map((d) => d.id) : [];

/** A department and the ones that report to it: everyone its head looks after. */
export const teamDepartmentIds = (departments: readonly Pick<Department, 'id' | 'reportsToId'>[], id: string): Set<string> =>
  new Set([id, ...reportingDepartmentIds(departments, id)]);

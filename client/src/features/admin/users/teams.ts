import type { AdminUser } from '../../../api/admin';
import type { Department } from '../../../api/departments';
import { byShortName, groupByStore, nestDepartments } from '../../departments/departmentOptions';
import { isDepartmentHead } from '../roleBadge';

export interface Team {
  department: Department;
  /** The people placed right in it, without its sub-departments'. */
  people: AdminUser[];
  heads: AdminUser[];
  subs: Team[];
  /** Everyone in it and its sub-departments. */
  headcount: number;
}

export interface StoreTeams {
  storeId: string | null;
  name: string;
  teams: Team[];
  /** People of the store who are in no department yet. */
  loose: AdminUser[];
  headcount: number;
}

const addTo = (map: Map<string, AdminUser[]>, key: string, user: AdminUser) => {
  const own = map.get(key);
  if (own) own.push(user);
  else map.set(key, [user]);
};

const total = (teams: readonly Team[]) => teams.reduce((n, t) => n + t.headcount, 0);

/** Store, department, sub-department, people: each matched by id. Places with nobody in them are left out. Heads come from everyone, so a search never makes a department look headless. */
export const buildTeams = (
  users: readonly AdminUser[],
  departments: readonly Department[],
  stores: readonly { id: string; name: string }[],
  everyone: readonly AdminUser[] = users,
): { stores: StoreTeams[]; unplaced: AdminUser[] } => {
  const departmentIds = new Set(departments.map((d) => d.id));
  const storeIds = new Set(stores.map((s) => s.id));
  const byDepartment = new Map<string, AdminUser[]>();
  const byStore = new Map<string, AdminUser[]>();
  const headsIn = new Map<string, AdminUser[]>();
  const unplaced: AdminUser[] = [];
  for (const user of everyone) if (user.departmentId && user.isActive && isDepartmentHead(user.role)) addTo(headsIn, user.departmentId, user);
  for (const user of users) {
    if (user.departmentId && departmentIds.has(user.departmentId)) addTo(byDepartment, user.departmentId, user);
    else if (user.storeId && storeIds.has(user.storeId)) addTo(byStore, user.storeId, user);
    else unplaced.push(user);
  }

  const teamOf = (department: Department, subs: readonly Department[]): Team => {
    const people = byDepartment.get(department.id) ?? [];
    const filled = subs.map((sub) => teamOf(sub, [])).filter((t) => t.headcount > 0);
    return { department, people, heads: headsIn.get(department.id) ?? [], subs: filled, headcount: people.length + total(filled) };
  };

  return {
    stores: groupByStore([...departments].sort(byShortName), stores)
      .map((group) => {
        const teams = nestDepartments(group.departments).map(({ department, subs }) => teamOf(department, subs)).filter((t) => t.headcount > 0);
        const loose = (group.id && byStore.get(group.id)) || [];
        return { storeId: group.id, name: group.name, teams, loose, headcount: total(teams) + loose.length };
      })
      .filter((store) => store.headcount > 0),
    unplaced,
  };
};

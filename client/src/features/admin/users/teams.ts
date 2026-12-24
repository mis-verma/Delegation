import type { AdminUser } from '../../../api/admin';
import type { Department } from '../../../api/departments';
import { byShortName, groupByStore } from '../../departments/departmentOptions';
import { isDepartmentHead } from '../roleBadge';

export interface Team {
  department: Department;
  people: AdminUser[];
  heads: AdminUser[];
}

export interface StoreTeams {
  storeId: string | null;
  name: string;
  teams: Team[];
  headcount: number;
}

/** People under their department, departments under their store, all matched by id. Empty departments are left out. */
export const buildTeams = (
  users: readonly AdminUser[],
  departments: readonly Department[],
  stores: readonly { id: string; name: string }[],
): { stores: StoreTeams[]; unplaced: AdminUser[] } => {
  const teams = new Map<string, Team>(departments.map((department) => [department.id, { department, people: [], heads: [] }]));
  const unplaced: AdminUser[] = [];
  for (const user of users) {
    const team = user.departmentId ? teams.get(user.departmentId) : undefined;
    if (!team) {
      unplaced.push(user);
      continue;
    }
    team.people.push(user);
    if (user.isActive && isDepartmentHead(user.role)) team.heads.push(user);
  }
  const filled = departments.filter((d) => teams.get(d.id)!.people.length > 0).sort(byShortName);
  return {
    stores: groupByStore(filled, stores)
      .filter((group) => group.departments.length > 0)
      .map((group) => {
        const own = group.departments.map((d) => teams.get(d.id)!);
        return { storeId: group.id, name: group.name, teams: own, headcount: own.reduce((n, t) => n + t.people.length, 0) };
      }),
    unplaced,
  };
};

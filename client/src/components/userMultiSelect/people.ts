import type { AssignableUser } from '../../api/users';

export const userLabel = (u: Pick<AssignableUser, 'firstName' | 'lastName'>) => `${u.firstName} ${u.lastName ?? ''}`.trim();

export interface PeopleGroup {
  id: string | null;
  name: string;
  users: AssignableUser[];
}

export const groupByDepartment = (users: readonly AssignableUser[], departments: readonly { id: string; name: string }[]): PeopleGroup[] => {
  const byId = new Map<string, PeopleGroup>(departments.map((d) => [d.id, { id: d.id, name: d.name, users: [] }]));
  const unplaced: PeopleGroup = { id: null, name: 'No department', users: [] };
  for (const u of users) ((u.departmentId && byId.get(u.departmentId)) || unplaced).users.push(u);
  return [...[...byId.values()].sort((a, b) => a.name.localeCompare(b.name)), unplaced].filter((group) => group.users.length > 0);
};

/** Ids of the people whose name someone else here has too: they need their email beside it. */
export const sharedNameIds = (users: readonly AssignableUser[]): ReadonlySet<string> => {
  const byName = new Map<string, string[]>();
  for (const u of users) {
    const name = userLabel(u).toLowerCase();
    const ids = byName.get(name);
    if (ids) ids.push(u.id);
    else byName.set(name, [u.id]);
  }
  return new Set([...byName.values()].filter((ids) => ids.length > 1).flat());
};

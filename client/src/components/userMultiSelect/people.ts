import type { AssignableUser } from '../../api/users';

export const userLabel = (u: AssignableUser) => `${u.firstName} ${u.lastName ?? ''}`.trim();

export const groupByDepartment = (users: AssignableUser[], departments: { id: string; name: string }[]) => {
  const nameById = new Map(departments.map((d) => [d.id, d.name]));
  const byDept = new Map<string, AssignableUser[]>();
  const unassigned: AssignableUser[] = [];
  for (const u of users) {
    const deptName = u.departmentId ? nameById.get(u.departmentId) : undefined;
    if (!deptName) { unassigned.push(u); continue; }
    const list = byDept.get(deptName) ?? [];
    list.push(u);
    byDept.set(deptName, list);
  }
  const sorted = [...byDept.entries()].sort(([a], [b]) => a.localeCompare(b));
  if (unassigned.length) sorted.push(['No department', unassigned]);
  return sorted;
};

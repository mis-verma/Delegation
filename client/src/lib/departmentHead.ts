import type { Role } from '../api/auth';

/** `reportingDepartmentIds` are the departments that report to theirs. */
export interface DepartmentLead {
  role: Role;
  departmentId?: string | null;
  reportingDepartmentIds?: readonly string[];
}

const HEAD_ROLES: readonly Role[] = ['MANAGER', 'SENIOR'];

export const isHeadRole = (role: Role | undefined): boolean => !!role && HEAD_ROLES.includes(role);

/** Whether this person is the head who decides for the department: their own, or one that reports to it. */
export const leadsDepartment = (person: DepartmentLead | null | undefined, departmentId: string | null | undefined): boolean =>
  !!person?.departmentId && !!departmentId && isHeadRole(person.role)
  && (person.departmentId === departmentId || !!person.reportingDepartmentIds?.includes(departmentId));

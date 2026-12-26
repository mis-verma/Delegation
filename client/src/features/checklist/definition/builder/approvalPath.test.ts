import { describe, expect, it } from 'vitest';
import type { AssignableUser, Role } from '../../../../api/users';
import { approvalPathOf, headDepartmentsOf } from './approvalPath';

const person = (id: string, role: Role, departmentId: string | null, storeId = 's1'): AssignableUser => ({ id, firstName: id, lastName: null, email: '', role, departmentId, storeId });

const USERS = [
  person('sales1', 'USER', 'sales'), person('sales2', 'USER', 'sales', 's2'), person('salesHead', 'MANAGER', 'sales'),
  person('clean1', 'USER', 'clean'), person('loose', 'USER', null), person('pc', 'PC', 'sales'), person('admin', 'ADMIN', 'sales'),
];

const pathOf = (assigneeIds: string[], over: Partial<Parameters<typeof approvalPathOf>[0]> = {}) =>
  approvalPathOf({ assigneeIds, reviewerIds: [], responseMode: 'SHARED', storeCount: 1, ...over }, USERS);

describe('approvalPathOf', () => {
  it('sends it to the head of the department of the people who fill it in', () => {
    expect(pathOf(['sales1'])).toMatchObject({ headIds: ['salesHead'], skipsHead: 'never', headlessDepartmentIds: [] });
  });

  it('skips the head when the department has none or the person has no department', () => {
    expect(pathOf(['clean1'])).toMatchObject({ headIds: [], skipsHead: 'always', headlessDepartmentIds: ['clean'] });
    expect(pathOf(['loose'])).toMatchObject({ headIds: [], skipsHead: 'always', headlessDepartmentIds: [] });
  });

  it('lets one head check a shared checklist, but each team needs its own when teams have their own', () => {
    expect(pathOf(['sales1', 'clean1'])).toMatchObject({ skipsHead: 'never', headlessDepartmentIds: [] });
    expect(pathOf(['sales1', 'clean1'], { responseMode: 'PER_DEPARTMENT' })).toMatchObject({ headIds: ['salesHead'], skipsHead: 'sometimes', headlessDepartmentIds: ['clean'] });
  });

  it('leaves out a head who fills in the same checklist, not one who fills in their own', () => {
    expect(pathOf(['sales1', 'salesHead'])).toMatchObject({ headIds: [], skipsHead: 'always' });
    expect(pathOf(['sales1', 'salesHead'], { responseMode: 'PER_USER' })).toMatchObject({ headIds: ['salesHead'], skipsHead: 'sometimes', headlessDepartmentIds: [] });
  });

  it('splits a checklist on several stores by the store people work at', () => {
    expect(pathOf(['salesHead', 'sales2'], { storeCount: 2 })).toMatchObject({ headIds: ['salesHead'], skipsHead: 'sometimes' });
  });

  it('skips the head when a PC fills it in', () => {
    expect(pathOf(['pc', 'sales1'])).toMatchObject({ headIds: [], skipsHead: 'always', headlessDepartmentIds: [], pcFillsIn: true });
  });

  it('points out approvers who fill it in themselves, except an Admin', () => {
    expect(pathOf(['sales1', 'admin'], { reviewerIds: ['sales1', 'admin', 'pc'] }).ownReviewerIds).toEqual(['sales1']);
  });

  it('sends a critical checklist of a sub-department to the head of its main department too', () => {
    const clean = (parentId: string, isCritical = true) => headDepartmentsOf([{ id: 'clean', parentId }, { id: 'sales' }, { id: 'stores' }], isCritical);
    expect(pathOf(['clean1'], { headDepartments: clean('sales') })).toMatchObject({ headIds: ['salesHead'], skipsHead: 'never', headlessDepartmentIds: [] });
    for (const headDepartments of [clean('stores'), clean('sales', false)]) {
      expect(pathOf(['clean1'], { headDepartments })).toMatchObject({ skipsHead: 'always', headlessDepartmentIds: ['clean'] });
    }
  });

  it('sends the checklists of a department to the head it reports to', () => {
    const headDepartments = headDepartmentsOf([{ id: 'clean', reportsToId: 'sales' }, { id: 'polish', parentId: 'clean' }, { id: 'sales' }], true);
    expect(pathOf(['clean1'], { headDepartments })).toMatchObject({ headIds: ['salesHead'], skipsHead: 'never', headlessDepartmentIds: [] });
    expect(headDepartments.get('polish')).toEqual(['polish', 'clean', 'sales']);
  });

  it('has nothing to skip before anyone is picked', () => {
    expect(pathOf([])).toEqual({ headIds: [], skipsHead: 'never', headlessDepartmentIds: [], pcFillsIn: false, ownReviewerIds: [] });
  });
});

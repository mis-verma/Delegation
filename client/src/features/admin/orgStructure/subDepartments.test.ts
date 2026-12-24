import { describe, expect, it } from 'vitest';
import type { AdminUser } from '../../../api/admin';
import type { Department } from '../../../api/departments';
import type { Store } from '../../../api/stores';
import { countPeopleBy, withSubDepartments } from '../orgCounts';
import { buildOrgTree, filterOrgTree, withSubs } from './orgStructureDisplay';
import { buildPeopleTree, deptKey, searchPeople, storeKey } from './peopleTree';

const rohru = { id: 's1', name: 'Rohru', code: 'RH', isActive: true } as Store;
const dept = (id: string, name: string, shortName: string, parentId: string | null = null) =>
  ({ id, name, shortName, storeId: 's1', parentId, isActive: true }) as Department;
const person = (id: string, firstName: string, departmentId: string, isActive = true) =>
  ({ id, firstName, lastName: null, email: `${id}@example.com`, role: 'USER', departmentId, storeId: 's1', isActive }) as AdminUser;

const departments = [dept('sales', 'Sales · Rohru', 'Sales'), dept('gold', 'Sales › Gold · Rohru', 'Gold', 'sales'), dept('silver', 'Sales › Silver · Rohru', 'Silver', 'sales')];
const users = [person('u1', 'Asha', 'sales'), person('u2', 'Bina', 'gold'), person('u3', 'Chand', 'gold', false)];

describe('sub-departments in the structure', () => {
  it('counts sub-departments into their department', () => {
    const totals = withSubDepartments(countPeopleBy(users, 'departmentId'), departments);
    expect(totals.get('sales')).toEqual({ active: 2, inactive: 1 });
    expect(totals.get('gold')).toEqual({ active: 1, inactive: 1 });
  });

  it('nests them in the matrix, and a search keeps the way down to a match', () => {
    const tree = buildOrgTree([rohru], departments, users, false);
    const [store] = tree.stores;
    expect([store.activeCount, store.departments.map((d) => [d.department.id, d.activeCount])]).toEqual([2, [['sales', 2]]]);
    expect(withSubs(store.departments).map((d) => d.department.id)).toEqual(['sales', 'gold', 'silver']);
    const [found] = filterOrgTree(tree, 'bina').stores;
    expect(withSubs(found.departments).map((d) => [d.department.id, d.users.length])).toEqual([['sales', 0], ['gold', 1]]);
  });

  it('nests them in the chart, and a search opens every level above a match', () => {
    const tree = buildPeopleTree([rohru], departments, users, false);
    const [sales] = tree.stores[0].departments;
    expect([sales.headcount, sales.subs.map((d) => [d.id, d.headcount])]).toEqual([2, [['gold', 1], ['silver', 0]]]);
    expect([...searchPeople(tree, 'bina').open]).toEqual([deptKey('gold'), deptKey('sales'), storeKey('s1')]);
  });
});

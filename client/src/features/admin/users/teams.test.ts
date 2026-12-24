import { describe, expect, it } from 'vitest';
import type { AdminUser } from '../../../api/admin';
import type { Department } from '../../../api/departments';
import { buildTeams } from './teams';

const stores = [{ id: 's1', name: 'Rohru' }, { id: 's2', name: 'Solan' }];
const dept = (id: string, shortName: string, storeId: string | null): Department => ({ id, shortName, name: `${shortName} ${storeId}`, storeId, isActive: true });
const person = (id: string, departmentId: string | null, role: AdminUser['role'] = 'USER'): AdminUser =>
  ({ id, firstName: 'Ravi', lastName: 'Verma', email: `${id}@x.in`, role, departmentId, storeId: null, isActive: true, avatarUrl: null, createdAt: '2026-01-01' });

describe('buildTeams', () => {
  const departments = [dept('d1', 'Sales', 's1'), dept('d2', 'Sales', 's2'), dept('d3', 'HR', null), dept('d4', 'Empty', 's1')];

  it('keeps people with the same name, and departments with the same name, apart by id', () => {
    const { stores: groups, unplaced } = buildTeams([person('u1', 'd1', 'MANAGER'), person('u2', 'd1'), person('u3', 'd2'), person('u4', 'd3'), person('u5', null)], departments, stores);
    expect(groups.map((g) => [g.name, g.headcount, g.teams.map((t) => [t.department.id, t.people.map((p) => p.id), t.heads.map((h) => h.id)])])).toEqual([
      ['Rohru', 2, [['d1', ['u1', 'u2'], ['u1']]]],
      ['Solan', 1, [['d2', ['u3'], []]]],
      ['Whole company', 1, [['d3', ['u4'], []]]],
    ]);
    expect(unplaced.map((p) => p.id)).toEqual(['u5']);
  });
});

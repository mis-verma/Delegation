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

  it('nests sub-departments, counts them into their department, and keeps store people without one under their store', () => {
    const gold = { ...dept('d5', 'Gold', 's1'), parentId: 'd1' };
    const quiet = { ...dept('d6', 'Silver', 's1'), parentId: 'd1' };
    const { stores: groups, unplaced } = buildTeams([person('u1', 'd1'), person('u2', 'd5', 'MANAGER'), { ...person('u3', null), storeId: 's1' }], [...departments, gold, quiet], stores);
    expect(unplaced).toEqual([]);
    expect(groups).toHaveLength(1);
    const [rohru] = groups;
    expect([rohru.headcount, rohru.loose.map((p) => p.id)]).toEqual([3, ['u3']]);
    expect(rohru.teams.map((t) => [t.department.id, t.headcount, t.heads.length, t.subs.map((s) => [s.department.id, s.heads.map((h) => h.id)])])).toEqual([['d1', 2, 0, [['d5', ['u2']]]]]);
  });

  it('names the head even when a search left them out', () => {
    const everyone = [person('u1', 'd1', 'MANAGER'), person('u2', 'd1')];
    const { stores: groups } = buildTeams([everyone[1]], departments, stores, everyone);
    expect(groups[0].teams[0].heads.map((p) => p.id)).toEqual(['u1']);
    expect(groups[0].teams[0].headcount).toBe(1);
  });

  it('still shows a sub-department when only it has people', () => {
    const gold = { ...dept('d5', 'Gold', 's1'), parentId: 'd4' };
    const { stores: groups } = buildTeams([person('u1', 'd5')], [...departments, gold], stores);
    expect(groups[0].teams.map((t) => [t.department.id, t.people.length, t.subs.map((s) => s.department.id)])).toEqual([['d4', 0, ['d5']]]);
  });
});

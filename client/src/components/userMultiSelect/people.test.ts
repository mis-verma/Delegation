import { describe, expect, it } from 'vitest';
import type { AssignableUser } from '../../api/users';
import { groupByDepartment, sharedNameIds } from './people';

const person = (id: string, name: string, departmentId: string | null): AssignableUser => {
  const [firstName = '', lastName = null] = name.split(' ');
  return { id, firstName, lastName, email: `${id}@x.in`, role: 'USER', departmentId };
};
const users = [person('u1', 'Ravi Verma', 'd1'), person('u2', 'ravi verma', 'd1'), person('u3', 'Ravi Verma', 'd2'), person('u4', 'Asha Negi', null)];

describe('groupByDepartment', () => {
  it('counts people by id, even when names and departments read the same', () => {
    const groups = groupByDepartment(users, [{ id: 'd1', name: 'Sales' }, { id: 'd2', name: 'Sales' }]);
    expect(groups.map((g) => [g.id, g.users.map((u) => u.id)])).toEqual([['d1', ['u1', 'u2']], ['d2', ['u3']], [null, ['u4']]]);
  });
});

describe('sharedNameIds', () => {
  it('finds everyone whose name is not theirs alone', () => {
    expect([...sharedNameIds(users)]).toEqual(['u1', 'u2', 'u3']);
  });
});

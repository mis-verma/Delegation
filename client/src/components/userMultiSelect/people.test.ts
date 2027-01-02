import { describe, expect, it } from 'vitest';
import type { AssignableUser } from '../../api/users';
import { groupByDepartment, groupByOccupation, importPersonOptions, personOptions, sharedNameIds, underName, personMatches } from './people';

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

describe('groupByOccupation', () => {
  it('puts the same work together across departments, and people without one last', () => {
    const groups = groupByOccupation(users.map((u, i) => ({ ...u, occupation: ['Security', 'GRE', 'security', null][i] })));
    expect(groups.map((g) => [g.name, g.users.map((u) => u.id)])).toEqual([['GRE', ['u2']], ['Security', ['u1', 'u3']], ['No occupation', ['u4']]]);
  });
});

describe('sharedNameIds', () => {
  it('finds everyone whose name is not theirs alone', () => {
    expect([...sharedNameIds(users)]).toEqual(['u1', 'u2', 'u3']);
  });
});

describe('personOptions', () => {
  it('puts the designation under the name, and the email only where a name is shared', () => {
    const [first, , , last] = users;
    const list = [{ ...first!, occupation: 'Security' }, users[1]!, { ...last!, occupation: 'GRE' }, person('u5', 'Mina Rao', null)];
    expect(personOptions(list).map((o) => [o.label, o.hint])).toEqual([
      ['Ravi Verma', 'Security · u1@x.in'], ['ravi verma', 'u2@x.in'], ['Asha Negi', 'GRE'], ['Mina Rao', undefined],
    ]);
  });
});

describe('importPersonOptions', () => {
  it('keeps the email with the picked name, and stands it in for a missing one', () => {
    expect(importPersonOptions([{ id: 'u1', name: 'Asha', email: 'a@x.in', occupation: 'GRE' }, { id: 'u2', name: '', email: 'b@x.in' }])).toEqual([
      { value: 'u1', label: 'Asha', hint: 'GRE · a@x.in', pickedLabel: 'Asha (a@x.in)' },
      { value: 'u2', label: 'b@x.in', hint: undefined, pickedLabel: 'b@x.in' },
    ]);
  });
});

describe('underName', () => {
  it('leaves out what is missing, and a designation the department already says', () => {
    expect(underName('Cashier', null, 'Sales · Solan')).toBe('Cashier · Sales · Solan');
    expect(underName('Accounts', 'Accounts · Solan')).toBe('Accounts · Solan');
    expect(underName(null, false, undefined)).toBeUndefined();
  });
});

describe('personMatches', () => {
  const ravi = { id: 'r', firstName: 'Ravi', lastName: 'Sharma', email: 'rs.cash@shop.in', role: 'USER', departmentId: 'd', occupation: 'Cashier' } as Parameters<typeof personMatches>[0];
  const finds = (typed: string) => personMatches(ravi, 'Accounts', typed);
  it('looks at the name, occupation, department and email name, in any order', () => {
    for (const typed of ['ravi', 'Sharma Ravi', 'cashier', 'accounts ravi', 'rs.cash']) expect(finds(typed), typed).toBe(true);
  });
  it('needs every word, and leaves out the part of the email everyone shares', () => {
    expect(finds('ravi security')).toBe(false);
    expect(finds('shop.in')).toBe(false);
  });
});

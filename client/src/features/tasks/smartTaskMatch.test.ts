import { describe, expect, it } from 'vitest';
import type { AssignableUser } from '../../api/users';
import type { Department } from '../../api/departments';
import { matchDepartments, matchPeople, mentionedPeople, personChoices } from './smartTaskMatch';

const departments: Department[] = [
  { id: 'd1', shortName: 'Sales', name: 'Sales · Rohru', storeId: 's1', isActive: true },
  { id: 'd2', shortName: 'Sales', name: 'Sales · Solan', storeId: 's2', isActive: true },
  { id: 'd3', shortName: 'HR', name: 'HR', storeId: null, isActive: true },
];
const person = (id: string, firstName: string, lastName: string, departmentId: string): AssignableUser =>
  ({ id, firstName, lastName, email: `${id}@x.in`, role: 'USER', departmentId });
const users = [person('u1', 'Ravi', 'Verma', 'd1'), person('u2', 'Ravi', 'Verma', 'd2'), person('u3', 'Ravinder', 'Negi', 'd1'), person('u4', 'Asha', 'Sharma', 'd3')];
const ids = (list: { id: string }[]) => list.map((x) => x.id);

describe('matchPeople', () => {
  it('returns everyone who shares the name instead of the first', () => {
    expect(ids(matchPeople('Ravi Verma', users, departments))).toEqual(['u1', 'u2']);
  });
  it('settles on one person once the store, department or email is named', () => {
    expect(ids(matchPeople('ravi verma solan', users, departments))).toEqual(['u2']);
    expect(ids(matchPeople('u1@x.in', users, departments))).toEqual(['u1']);
  });
  it('forgives a small spelling slip and finds no one for a stranger', () => {
    expect(ids(matchPeople('ravindar', users, departments))).toEqual(['u3']);
    expect(matchPeople('Zubin', users, departments)).toEqual([]);
  });
});

describe('mentionedPeople', () => {
  it('finds the people named in a sentence', () => {
    expect(ids(mentionedPeople('Asha ko report banana hai', users))).toEqual(['u4']);
    expect(ids(mentionedPeople('ravi ko counter saaf karna hai', users))).toEqual(['u1', 'u2']);
  });
});

describe('matchDepartments', () => {
  it('asks when two stores have the department and settles when the store is named', () => {
    expect(ids(matchDepartments('Sales department', departments))).toEqual(['d1', 'd2']);
    expect(ids(matchDepartments('sales rohru', departments))).toEqual(['d1']);
    expect(ids(matchDepartments('hr team', departments))).toEqual(['d3']);
  });
});

describe('personChoices', () => {
  it('shows what tells two people apart', () => {
    expect(personChoices(users.slice(0, 2), departments).map((c) => c.hint)).toEqual(['Sales · Rohru, u1@x.in', 'Sales · Solan, u2@x.in']);
  });
});

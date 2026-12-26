import { describe, expect, it } from 'vitest';
import type { Department } from '../../api/departments';
import { departmentPickNames, departmentPickRows, toggleDepartmentPick } from './departmentPicks';

const stores = [{ id: 'rohru', name: 'Rohru' }, { id: 'solan', name: 'Solan' }];
const dept = (id: string, shortName: string, storeId: string | null, parentId: string | null = null, isActive = true) => ({
  id, shortName, storeId, parentId, isActive,
  name: `${parentId ? 'Sales › ' : ''}${shortName}${storeId ? ` · ${stores.find((s) => s.id === storeId)?.name}` : ''}`,
}) as Department;
const departments = [
  dept('sr', 'Sales', 'rohru'), dept('ss', 'sales', 'solan'), dept('gold', 'Gold', 'rohru', 'sr'),
  dept('ar', 'Accounts', 'rohru'), dept('hr', 'HR', null), dept('old', 'Accounts', 'solan', null, false),
];
const values = (picked: string[]) => departmentPickRows(departments, stores, picked).options.map((o) => o.value);

describe('picking whole departments', () => {
  it('offers a name once for every store when two active main departments share it', () => {
    expect(values([]).filter((v) => v.startsWith('every:'))).toEqual(['every:sales']);
    expect(values([])).not.toContain('old');
  });

  it('picks and clears a department in every store at once', () => {
    const picked = toggleDepartmentPick(['ar'], 'every:sales', departments);
    expect(picked).toEqual(['ar', 'sr', 'ss']);
    expect(departmentPickRows(departments, stores, picked).selected).toContain('every:sales');
    expect(toggleDepartmentPick(picked, 'every:sales', departments)).toEqual(['ar']);
    expect(departmentPickRows(departments, stores, ['sr']).selected).toEqual(['sr']);
  });

  it('folds a sub-department into its main department', () => {
    expect(values(['gold'])).toContain('gold');
    expect(toggleDepartmentPick(['gold'], 'sr', departments)).toEqual(['sr']);
    expect(values(['sr'])).not.toContain('gold');
  });

  it('names the picks shortly and skips departments that are gone', () => {
    expect(departmentPickNames(['sr', 'ss', 'hr', 'deleted'], departments)).toEqual(['Sales (every store)', 'HR']);
    expect(departmentPickNames(['sr'], departments)).toEqual(['Sales · Rohru']);
  });
});

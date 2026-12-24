import { describe, expect, it } from 'vitest';
import type { Department } from '../../api/departments';
import { departmentLabelBeside, departmentOptions, groupByStore } from './departmentOptions';

const stores = [{ id: 's2', name: 'Solan' }, { id: 's1', name: 'Rohru' }];
const dept = (id: string, shortName: string, storeId: string | null): Department =>
  ({ id, shortName, storeId, name: storeId ? `${shortName} · ${stores.find((s) => s.id === storeId)?.name}` : shortName, isActive: true });
const departments = [dept('d1', 'Sales', 's2'), dept('d2', 'Sales', 's1'), dept('d3', 'Accounts', 's1'), dept('d4', 'HR', null)];

describe('groupByStore', () => {
  it('puts each department under its own store, by id, and the whole company last', () => {
    const groups = groupByStore(departments, stores);
    expect(groups.map((g) => [g.name, g.departments.map((d) => d.id)])).toEqual([
      ['Rohru', ['d2', 'd3']], ['Solan', ['d1']], ['Whole company', ['d4']],
    ]);
  });

  it('keeps a department whose store is not in the list', () => {
    expect(groupByStore([dept('d9', 'Sales', 'gone')], stores).at(-1)?.departments).toHaveLength(1);
  });
});

describe('departmentOptions', () => {
  it('lists short names under the store and shows the full name once picked', () => {
    expect(departmentOptions(departments, stores)).toEqual([
      { value: 'd3', label: 'Accounts', pickedLabel: 'Accounts · Rohru', group: 'Rohru' },
      { value: 'd2', label: 'Sales', pickedLabel: 'Sales · Rohru', group: 'Rohru' },
      { value: 'd1', label: 'Sales', pickedLabel: 'Sales · Solan', group: 'Solan' },
      { value: 'd4', label: 'HR', pickedLabel: 'HR', group: 'Whole company' },
    ]);
  });
});

describe('departmentLabelBeside', () => {
  it('drops the store only when the same store is shown', () => {
    expect(departmentLabelBeside(departments[1], 's1')).toBe('Sales');
    expect(departmentLabelBeside(departments[1], 's2')).toBe('Sales · Rohru');
    expect(departmentLabelBeside(departments[1], null)).toBe('Sales · Rohru');
  });
});

import { describe, expect, it } from 'vitest';
import { occupationAfterMove, occupationOptions } from './occupations';

const departments = [
  { id: 'sales', name: 'Sales · Rohru', parentId: null, occupations: [{ id: 'o1', name: 'Cashier' }] },
  { id: 'gold', name: 'Sales › Gold · Rohru', parentId: 'sales', occupations: [{ id: 'o2', name: 'Goldsmith' }] },
  { id: 'solan', name: 'Sales · Solan', parentId: null, occupations: [{ id: 'o3', name: 'cashier' }] },
];

describe('occupations', () => {
  it('offers a sub-department its own first, then those of its department', () => {
    expect(occupationOptions(departments, 'gold').map((o) => [o.value, o.group])).toEqual([['o2', 'Sales › Gold · Rohru'], ['o1', 'Sales · Rohru']]);
    expect(occupationOptions(departments, 'sales').map((o) => o.value)).toEqual(['o1']);
    expect(occupationOptions(departments, '')).toEqual([]);
  });

  it('follows a person to the same occupation in their new department, or lets it go', () => {
    expect(occupationAfterMove(departments, 'o1', 'gold')).toBe('o1');
    expect(occupationAfterMove(departments, 'o1', 'solan')).toBe('o3');
    expect(occupationAfterMove(departments, 'o2', 'solan')).toBe('');
    expect(occupationAfterMove(departments, '', 'solan')).toBe('');
  });
});

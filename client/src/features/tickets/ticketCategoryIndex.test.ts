import { describe, expect, it } from 'vitest';
import { buildCategoryIndex, departmentIdOf, hasActiveSubcategory, ticketDefaultsFor } from './ticketCategoryIndex';
import type { Category, Subcategory } from '../../api/categories';

const sub = (id: string, name: string, isActive = true) => ({ id, name, isActive }) as Subcategory;

const category = (id: string, name: string, isActive: boolean, subcategories: Subcategory[]) =>
  ({ id, name, isActive, departmentId: { id: `d-${id}`, name: `Team ${id}` }, subcategories }) as Category;

const categories = [
  category('b', 'Network', true, [sub('b1', 'Wi-Fi down'), sub('b2', 'Old line', false)]),
  category('a', 'Accounts', true, [sub('a1', 'Wrong bill')]),
  category('c', 'Retired', false, [sub('c1', 'Never offered')]),
];

describe('category index', () => {
  const index = buildCategoryIndex(categories);

  it('looks a category up by id without scanning', () => {
    expect(index.byId.get('a')?.name).toBe('Accounts');
    expect(index.byId.get('missing')).toBeUndefined();
  });

  it('offers only what someone can actually pick', () => {
    expect(index.problems.map((p) => p.subcategory.name)).toEqual(['Wrong bill', 'Wi-Fi down']);
    expect(index.problemById.get('b2')).toBeUndefined();
    expect(index.problemById.get('c1')).toBeUndefined();
  });

  it('keeps a retired category reachable for tickets already on it', () => {
    expect(index.byId.get('c')?.name).toBe('Retired');
  });

  it('survives no data at all', () => {
    expect(buildCategoryIndex(undefined).problems).toEqual([]);
    expect(buildCategoryIndex([]).byId.size).toBe(0);
  });

  it('reads the department whichever shape it arrives in', () => {
    expect(departmentIdOf({ departmentId: { id: 'd1', name: 'IT' } } as Category)).toBe('d1');
    expect(departmentIdOf({ departmentId: 'd2' } as unknown as Category)).toBe('d2');
  });

  it('knows when a subcategory must be chosen', () => {
    expect(hasActiveSubcategory(index.byId.get('b'))).toBe(true);
    expect(hasActiveSubcategory(undefined)).toBe(false);
    expect(hasActiveSubcategory(category('d', 'Plain', true, [sub('d1', 'Off', false)]))).toBe(false);
  });
});

describe('ticketDefaultsFor', () => {
  const owner = { id: 'p1', firstName: 'A', lastName: null, email: 'a' };
  const parent: Category = { id: 'c', name: 'Computer', isActive: true, departmentId: { id: 'd1', name: 'IT' }, assigneeIds: [owner], tatHours: 48, priority: 'HIGH', icon: null, subcategories: [] };
  const child: Subcategory = { id: 's', categoryId: 'c', name: 'Printer', isActive: true, priority: null, tatHours: null, assigneeId: null, departmentId: null, sortOrder: 0 };

  it('uses the category when the subcategory sets nothing', () => {
    expect(ticketDefaultsFor(parent, child)).toEqual({ departmentId: 'd1', assigneeId: 'p1', tatHours: 48, priority: 'HIGH' });
  });

  it("uses the subcategory's own person, time and priority", () => {
    expect(ticketDefaultsFor(parent, { ...child, assigneeId: 'p2', tatHours: 4, priority: 'CRITICAL' })).toEqual({ departmentId: 'd1', assigneeId: 'p2', tatHours: 4, priority: 'CRITICAL' });
  });

  it("drops the category's person when the subcategory goes to another department", () => {
    expect(ticketDefaultsFor(parent, { ...child, departmentId: 'd2' })).toMatchObject({ departmentId: 'd2', assigneeId: null });
  });
});

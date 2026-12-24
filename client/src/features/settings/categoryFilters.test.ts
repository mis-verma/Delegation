import { describe, expect, it } from 'vitest';
import type { Category, CategoryTatRow } from '../../api/categories';
import { CATEGORY_NEEDS, categorySorters, matchesCategory } from './categoryFilters';
import { hoursField, hoursText } from './categoryChoices';

const category = (id: string, over: Partial<Category> = {}): Category => ({
  id, name: id, isActive: true, departmentId: { id: 'd', name: 'Admin' }, assigneeIds: [], tatHours: null, priority: null, icon: null, subcategories: [], ...over,
});
// Only the counts these helpers read.
const row = (total: number, slaMetPct: number | null) => ({ total, slaMetPct }) as CategoryTatRow;
const usage = new Map([['busy', row(9, 90)], ['slow', row(4, 30)], ['open', row(2, null)]]);
const names = (list: Category[]) => list.map((c) => c.id);

describe('category filters', () => {
  it('flags only the categories that need a look', () => {
    const pick = (key: keyof typeof CATEGORY_NEEDS) => names(['busy', 'slow', 'open', 'idle'].map((id) => category(id)).filter((c) => CATEGORY_NEEDS[key].test(c, usage)));
    expect(pick('late')).toEqual(['slow']);
    expect(pick('idle')).toEqual(['idle']);
    expect(CATEGORY_NEEDS.head.test(category('off', { isActive: false }), usage)).toBe(false);
  });

  it('sorts unknown results and missing due times last', () => {
    const sorters = categorySorters(usage);
    expect(names([category('open'), category('busy'), category('slow')].sort(sorters.late!))).toEqual(['slow', 'busy', 'open']);
    expect(names([category('a'), category('b', { tatHours: 48 }), category('c'), category('d', { tatHours: 4 })].sort(sorters.due!))).toEqual(['d', 'b', 'a', 'c']);
  });

  it('finds a category by its subcategory, person or team', () => {
    const c = category('Fan', { assigneeIds: [{ id: 'p', firstName: 'Nitin', lastName: 'Rao', email: '' }], subcategories: [{ id: 's', categoryId: 'Fan', name: 'Ceiling', isActive: true, priority: null, tatHours: null, assigneeId: null, departmentId: null, sortOrder: 0 }] });
    expect(['ceil', 'nitin rao', 'admin', 'fan'].every((q) => matchesCategory(c, q))).toBe(true);
    expect(matchesCategory(c, 'printer')).toBe(false);
  });
});

describe('due hours', () => {
  it('reads as days or hours and refuses what the server would', () => {
    expect([24, 48, 1, 36].map(hoursText)).toEqual(['1 day', '2 days', '1 hour', '36 hours']);
    expect(['', '4', '2160'].every((v) => hoursField.safeParse(v).success)).toBe(true);
    expect(['0', '2161', '1.5', 'two'].some((v) => hoursField.safeParse(v).success)).toBe(false);
  });
});

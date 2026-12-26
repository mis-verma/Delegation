import { describe, expect, it } from 'vitest';
import { emptyItemDraft } from '../itemDraft';
import { MAIN_LIST, MEN_LIST, WOMEN_LIST, firstFilledList, listForPerson, listItems, listPatch, mergeItems, splitItems, type AuditSetup } from './auditLists';

const setup = (over: Partial<AuditSetup> = {}): AuditSetup => ({ ...emptyItemDraft(), ...over });

describe('splitItems', () => {
  it('makes an item of each part, and keeps a comma inside brackets', () => {
    expect(splitItems('ID card, name badge; Shoes (black, polished)\nTie | ')).toEqual(['ID card', 'name badge', 'Shoes (black, polished)', 'Tie']);
    expect(splitItems(' , ')).toEqual([]);
  });
});

describe('mergeItems', () => {
  it('adds only what is missing, whatever its capitals', () => {
    expect(mergeItems(['ID card', 'Tie'], ['id card', 'Shoes', 'shoes'])).toEqual(['ID card', 'Tie', 'Shoes']);
  });
});

describe('lists', () => {
  it('reads and changes one list without touching the others', () => {
    const s = setup({ accessories: ['ID card'], accessoriesByType: { blazer: ['Blazer'], saree: ['Pin'] } });
    expect(listItems(s, 'blazer')).toEqual(['Blazer']);
    expect(listPatch(s, WOMEN_LIST, ['Pin'])).toEqual({ accessoriesFemale: ['Pin'] });
    expect(listPatch(s, 'blazer', [])).toEqual({ accessoriesByType: { blazer: [], saree: ['Pin'] } });
  });

  it('opens on the first list with something in it', () => {
    expect(firstFilledList(setup({ accessoriesMale: ['Tie'] }))).toBe(MEN_LIST);
    expect(firstFilledList(setup())).toBeUndefined();
  });
});

describe('listForPerson', () => {
  const woman = { id: 'w', gender: 'FEMALE' as const, dressTypeId: 'saree' };

  it('uses the dress type first, then women or men, then everyone, skipping empty lists', () => {
    const all = setup({ accessories: ['ID card'], accessoriesFemale: ['Pin'], accessoriesByType: { saree: ['Saree'] } });
    expect(listForPerson(all, woman)).toBe('saree');
    expect(listForPerson({ ...all, accessoriesByType: { saree: [] } }, woman)).toBe(WOMEN_LIST);
    expect(listForPerson(all, { id: 'm', gender: 'MALE' })).toBe(MAIN_LIST);
    expect(listForPerson(all, { id: 'x', gender: null })).toBe(MAIN_LIST);
  });

  it('finds someone with nothing to tick', () => {
    expect(listForPerson(setup({ accessoriesFemale: ['Pin'] }), { id: 'm', gender: 'MALE' })).toBeNull();
  });
});

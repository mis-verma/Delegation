import type { ItemDraft } from '../itemDraft';

/** Everything an Audit question holds. The builder and the bulk upload edit it with the same fields. */
export type AuditSetup = Pick<
  ItemDraft,
  'auditUserIds' | 'accessories' | 'accessoriesFemale' | 'accessoriesMale' | 'accessoriesByType' | 'criticalAccessories' | 'accessoryPoints' | 'auditPhotoOnlyOnMiss'
>;

/** The lists every question has. Any other list id is a dress type's id. */
export const MAIN_LIST = 'main';
export const WOMEN_LIST = 'women';
export const MEN_LIST = 'men';

const FIXED_LISTS = {
  [MAIN_LIST]: 'accessories',
  [WOMEN_LIST]: 'accessoriesFemale',
  [MEN_LIST]: 'accessoriesMale',
} as const;

const fieldOf = (listId: string) => (Object.hasOwn(FIXED_LISTS, listId) ? FIXED_LISTS[listId as keyof typeof FIXED_LISTS] : null);

export const listIdsOf = (setup: AuditSetup): string[] => [...Object.keys(FIXED_LISTS), ...Object.keys(setup.accessoriesByType)];

export const listItems = (setup: AuditSetup, listId: string): string[] => {
  const field = fieldOf(listId);
  return field ? setup[field] : setup.accessoriesByType[listId] ?? [];
};

export const listPatch = (setup: AuditSetup, listId: string, items: string[]): Partial<AuditSetup> => {
  const field = fieldOf(listId);
  return field ? { [field]: items } : { accessoriesByType: { ...setup.accessoriesByType, [listId]: items } };
};

export const firstFilledList = (setup: AuditSetup): string | undefined => listIdsOf(setup).find((id) => listItems(setup, id).length > 0);

const ITEM_MAX = 191;

/** "ID card, name badge" is two items. A comma inside brackets stays, as in "Shoes (black, polished)". */
export const splitItems = (text: string): string[] =>
  text.split(/[,;|\n]+(?![^()]*\))/).map((part) => part.trim().slice(0, ITEM_MAX)).filter(Boolean);

/** Adds what is not there yet, whatever its capitals, and never drops an item. */
export const mergeItems = (items: readonly string[], added: readonly string[]): string[] => {
  const have = new Set(items.map((item) => item.toLowerCase()));
  return added.reduce<string[]>((all, item) => {
    const key = item.toLowerCase();
    if (have.has(key)) return all;
    have.add(key);
    return [...all, item];
  }, [...items]);
};

export interface AuditedPerson { id: string; gender?: 'FEMALE' | 'MALE' | null; dressTypeId?: string | null }

/** The list a person is checked against: their dress type's, then women's or men's, then the one for everyone. Same order as accessoriesForPerson on the server. */
export const listForPerson = (setup: AuditSetup, { gender, dressTypeId }: AuditedPerson): string | null => {
  const wanted = [dressTypeId, gender === 'FEMALE' ? WOMEN_LIST : gender === 'MALE' ? MEN_LIST : null, MAIN_LIST];
  return wanted.find((id): id is string => !!id && listItems(setup, id).length > 0) ?? null;
};

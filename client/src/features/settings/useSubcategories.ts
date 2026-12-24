import { useState } from 'react';
import type { Subcategory, SubcategoryPayload } from '../../api/categories';
import { useDeleteSubcategoryMutation, useSaveSubcategoryMutation } from './hook';

export type SubcategoryRow = Omit<Subcategory, 'categoryId' | 'sortOrder'>;
export type SubcategoryChange = SubcategoryPayload & { name: string };

export interface SubcategoryStore {
  items: readonly SubcategoryRow[];
  busy: boolean;
  /** Adds one when no id is given. Resolves to false when it could not be saved. */
  save: (change: Partial<SubcategoryChange>, id?: string) => Promise<boolean>;
  remove: (id: string) => void;
  /** True when a removed one may have tickets filed under it. */
  askBeforeRemove: boolean;
}

/** Subcategories of a category that exists: every change is saved right away. */
export const useSavedSubcategories = (categoryId: string, items: readonly SubcategoryRow[]): SubcategoryStore => {
  const saveMutation = useSaveSubcategoryMutation();
  const removeMutation = useDeleteSubcategoryMutation();
  return {
    items,
    busy: saveMutation.isPending || removeMutation.isPending,
    save: (payload, id) => saveMutation.mutateAsync({ categoryId, id, payload }).then(() => true, () => false),
    remove: (id) => removeMutation.mutate({ categoryId, id }),
    askBeforeRemove: true,
  };
};

const BLANK: Omit<SubcategoryRow, 'id' | 'name'> = { isActive: true, priority: null, tatHours: null, assigneeId: null, departmentId: null };

/** Subcategories of a category still being written: kept here and saved together with it. */
export const useDraftSubcategories = (initial: readonly SubcategoryRow[]): SubcategoryStore => {
  const [{ items }, setDrafts] = useState({ items: initial, next: 0 });
  return {
    items,
    busy: false,
    save: (change, id) => {
      setDrafts((prev) => id
        ? { ...prev, items: prev.items.map((row) => (row.id === id ? { ...row, ...change } : row)) }
        : { items: [...prev.items, { ...BLANK, name: '', ...change, id: `new-${prev.next}` }], next: prev.next + 1 });
      return Promise.resolve(true);
    },
    remove: (id) => setDrafts((prev) => ({ ...prev, items: prev.items.filter((row) => row.id !== id) })),
    askBeforeRemove: false,
  };
};

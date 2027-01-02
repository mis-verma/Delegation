import type { QueryClient } from '@tanstack/react-query';
import { COMMON_NAMES } from './knownWords';

const NAME_LISTS = [['admin-users'], ['assignable-users'], ['departments'], ['stores']];
const NAME_FIELDS = ['firstName', 'lastName', 'name'] as const;

/** People, stores and departments the app has already loaded, so their names are never marked as misspelt. */
export const namesInApp = (queryClient: QueryClient): ReadonlySet<string> => {
  const names = new Set(COMMON_NAMES);
  for (const queryKey of NAME_LISTS) {
    for (const [, data] of queryClient.getQueriesData<unknown>({ queryKey })) {
      if (!Array.isArray(data)) continue;
      for (const row of data as Partial<Record<(typeof NAME_FIELDS)[number], unknown>>[]) {
        for (const field of NAME_FIELDS) {
          const value = row?.[field];
          if (typeof value === 'string') value.toLowerCase().split(/[^a-z']+/).forEach((part) => part.length > 1 && names.add(part));
        }
      }
    }
  }
  return names;
};

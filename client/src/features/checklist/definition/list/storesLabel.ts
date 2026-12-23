import { plural } from '../../checklistDisplay';

const MAX_NAMED = 2;

/** One or two stores by name, more than that as a count. */
export const storesLabel = (ids: readonly string[], names: ReadonlyMap<string, string>): string => {
  if (ids.length === 0) return 'No store yet';
  const known = ids.flatMap((id) => names.get(id) ?? []);
  return ids.length <= MAX_NAMED && known.length === ids.length ? known.join(' and ') : plural(ids.length, 'store');
};

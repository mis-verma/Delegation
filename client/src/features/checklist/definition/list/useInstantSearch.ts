import { useMemo } from 'react';
import type { ChecklistDefinition, ChecklistDefinitionsSummaryParams, DefinitionSort } from '../../../../api/checklistDefinitions';
import { DEFINITIONS_PAGE_SIZE, useChecklistSearchPool } from '../../hook';
import type { StatusFilter } from './listOptions';
import { buildDefinitionIndex, matchDefinitions, normalizeTerm } from './searchDefinitions';

interface InstantSearchOptions {
  search: string;
  status: StatusFilter;
  sort: DefinitionSort;
  /** The filters in use, without the search text. */
  scope: Omit<ChecklistDefinitionsSummaryParams, 'search'>;
  storeNames: ReadonlyMap<string, string>;
  peopleNames: ReadonlyMap<string, string>;
}

export interface InstantResult {
  rows: ChecklistDefinition[];
  total: number;
  counts: Record<StatusFilter, number>;
}

/**
 * Finds checklists on this device while the server is still answering, so the list follows every key.
 * `result` is null when not every checklist is here yet: then only the server can say what matches.
 */
export const useInstantSearch = ({ search, status, sort, scope, storeNames, peopleNames }: InstantSearchOptions) => {
  const term = normalizeTerm(search);
  const { pool, warmUp } = useChecklistSearchPool({ ...scope, ...(sort === 'name' ? {} : { sort }) }, term !== '');
  const index = useMemo(() => (pool ? buildDefinitionIndex(pool, storeNames, peopleNames) : null), [pool, storeNames, peopleNames]);
  const result = useMemo<InstantResult | null>(() => {
    if (!index) return null;
    const { rows, counts } = matchDefinitions(index, term, status);
    return { rows: rows.slice(0, DEFINITIONS_PAGE_SIZE), total: rows.length, counts };
  }, [index, term, status]);
  return { result, warmUp };
};

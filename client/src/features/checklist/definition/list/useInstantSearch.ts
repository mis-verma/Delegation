import { useMemo } from 'react';
import type { ChecklistDefinitionsSummaryParams, ChecklistRecurrence, DefinitionSort } from '../../../../api/checklistDefinitions';
import { DEFINITIONS_PAGE_SIZE, useChecklistSearchPool } from '../../hook';
import type { StatusFilter } from './listOptions';
import { buildDefinitionIndex, matchDefinitions, normalizeTerm, type DefinitionMatches } from './searchDefinitions';

interface InstantSearchOptions {
  search: string;
  status: StatusFilter;
  recurrence: ChecklistRecurrence | 'all';
  sort: DefinitionSort;
  /** The filters in use, without the search text and the repeat. */
  scope: Omit<ChecklistDefinitionsSummaryParams, 'search' | 'recurrence'>;
  storeNames: ReadonlyMap<string, string>;
  peopleNames: ReadonlyMap<string, string>;
}

export interface InstantResult extends DefinitionMatches {
  total: number;
}

/**
 * Finds checklists on this device while the server is still answering, so the list follows every key.
 * `result` is null when not every checklist is here yet: then only the server can say what matches.
 */
export const useInstantSearch = ({ search, status, recurrence, sort, scope, storeNames, peopleNames }: InstantSearchOptions) => {
  const term = normalizeTerm(search);
  const { pool, warmUp } = useChecklistSearchPool({ ...scope, ...(sort === 'name' ? {} : { sort }) }, term !== '');
  const index = useMemo(() => (pool ? buildDefinitionIndex(pool, storeNames, peopleNames) : null), [pool, storeNames, peopleNames]);
  const result = useMemo<InstantResult | null>(() => {
    if (!index) return null;
    const found = matchDefinitions(index, term, status, recurrence);
    return { ...found, rows: found.rows.slice(0, DEFINITIONS_PAGE_SIZE), total: found.rows.length };
  }, [index, term, status, recurrence]);
  return { result, warmUp };
};

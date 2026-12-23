import type { ChecklistDefinition } from '../../../../api/checklistDefinitions';
import { definitionState } from '../definitionState';
import type { StatusFilter } from './listOptions';

export interface SearchEntry {
  definition: ChecklistDefinition;
  text: string;
}

const STATUS_OF = { live: 'active', draft: 'draft', paused: 'paused' } as const;

export const normalizeTerm = (search: string): string => search.trim().toLowerCase();

/** The words a checklist is found by: its name, its stores and its people. The server looks in the same three places. */
export const buildDefinitionIndex = (
  definitions: readonly ChecklistDefinition[],
  storeNames: ReadonlyMap<string, string>,
  peopleNames: ReadonlyMap<string, string>,
): SearchEntry[] =>
  definitions.map((definition) => ({
    definition,
    text: [
      definition.name,
      ...definition.storeIds.map((id) => storeNames.get(id) ?? ''),
      ...definition.assigneeIds.map((id) => peopleNames.get(id) ?? ''),
    ].join('\n').toLowerCase(),
  }));

export interface DefinitionMatches {
  /** Matches in the chosen status. */
  rows: ChecklistDefinition[];
  /** Matches in every status, for the figures on top. */
  counts: Record<StatusFilter, number>;
}

export const matchDefinitions = (index: readonly SearchEntry[], term: string, status: StatusFilter): DefinitionMatches => {
  const rows: ChecklistDefinition[] = [];
  const counts: Record<StatusFilter, number> = { all: 0, active: 0, draft: 0, paused: 0 };
  for (const { definition, text } of index) {
    if (!text.includes(term)) continue;
    const own = STATUS_OF[definitionState(definition)];
    counts.all += 1;
    counts[own] += 1;
    if (status === 'all' || status === own) rows.push(definition);
  }
  return { rows, counts };
};

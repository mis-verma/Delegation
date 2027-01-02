import type { ChecklistDefinition, ChecklistRecurrence } from '../../../../api/checklistDefinitions';
import { definitionState } from '../definitionState';
import { isPointsScored } from '../../pointsScore';
import type { RepeatCounts, StatusFilter } from './listOptions';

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
  /** Matches in the chosen status and repeat. */
  rows: ChecklistDefinition[];
  /** Matches in every status, for the chosen repeat. */
  counts: Record<StatusFilter, number>;
  /** Matches in every repeat, for the chosen status. */
  repeats: RepeatCounts;
}

export const matchDefinitions = (index: readonly SearchEntry[], term: string, status: StatusFilter, recurrence: ChecklistRecurrence | 'all' = 'all'): DefinitionMatches => {
  const rows: ChecklistDefinition[] = [];
  const counts: Record<StatusFilter, number> = { all: 0, active: 0, draft: 0, paused: 0, audit: 0 };
  const repeats: RepeatCounts = {};
  for (const { definition, text } of index) {
    if (!text.includes(term)) continue;
    const own = STATUS_OF[definitionState(definition)];
    const isAudit = isPointsScored(definition);
    const inStatus = status === 'all' || status === own || (status === 'audit' && isAudit);
    if (inStatus) repeats[definition.recurrence] = (repeats[definition.recurrence] ?? 0) + 1;
    if (recurrence !== 'all' && definition.recurrence !== recurrence) continue;
    counts.all += 1;
    counts[own] += 1;
    if (isAudit) counts.audit += 1;
    if (inStatus) rows.push(definition);
  }
  return { rows, counts, repeats };
};

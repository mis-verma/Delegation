import type { ChecklistRecurrence, DefinitionSort } from '../../../../api/checklistDefinitions';

export type StatusFilter = 'all' | 'active' | 'draft' | 'paused';
export const STATUS_KEYS: readonly StatusFilter[] = ['all', 'active', 'draft', 'paused'];

export const STATUS_QUERY: Record<StatusFilter, { isActive?: boolean; draft?: boolean }> = {
  all: {},
  active: { isActive: true },
  draft: { isActive: false, draft: true },
  paused: { isActive: false, draft: false },
};

export const SORT_OPTIONS: readonly { value: DefinitionSort; label: string }[] = [
  { value: 'name', label: 'A to Z' },
  { value: 'name-desc', label: 'Z to A' },
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];
export const SORT_KEYS = SORT_OPTIONS.map((o) => o.value);

export type Period = 'all' | 'week' | 'month' | 'year';
export const PERIOD_OPTIONS: readonly { value: Period; label: string }[] = [
  { value: 'all', label: 'Any time' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
];
export const PERIOD_KEYS = PERIOD_OPTIONS.map((o) => o.value);

const PERIOD_START: Record<Period, ((now: Date) => Date) | null> = {
  all: null,
  week: (now) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)),
  month: (now) => new Date(now.getFullYear(), now.getMonth(), 1),
  year: (now) => new Date(now.getFullYear(), 0, 1),
};
export const periodStartIso = (period: Period) => PERIOD_START[period]?.(new Date()).toISOString();

/** Everything the filter sheet can change, as it is kept in the page address. */
export interface ListFilters {
  recurrence: ChecklistRecurrence | 'all';
  store: string;
  department: string;
  user: string;
  period: Period;
  sort: DefinitionSort;
  group: boolean;
}
export type FilterKey = keyof ListFilters;

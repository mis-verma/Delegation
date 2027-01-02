import type { ChecklistDefinitionCounts, ChecklistDefinitionsSummary, ChecklistRecurrence, DefinitionSort } from '../../../../api/checklistDefinitions';

export type StatusFilter = 'all' | 'active' | 'draft' | 'paused' | 'audit';
export const STATUS_KEYS: readonly StatusFilter[] = ['all', 'active', 'draft', 'paused', 'audit'];

export const STATUS_QUERY: Record<StatusFilter, { isActive?: boolean; draft?: boolean; audit?: boolean }> = {
  all: {},
  active: { isActive: true },
  draft: { isActive: false, draft: true },
  paused: { isActive: false, draft: false },
  audit: { audit: true },
};

/** The repeats with a button of their own over the list. The rest are in the filter popup. */
export const REPEAT_KEYS = ['DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY'] as const satisfies readonly ChecklistRecurrence[];
export type RepeatKey = (typeof REPEAT_KEYS)[number];
export const isRepeatKey = (recurrence: string): recurrence is RepeatKey => (REPEAT_KEYS as readonly string[]).includes(recurrence);

export type RepeatCounts = Partial<Record<ChecklistRecurrence, number>>;

const countOf = (counts: ChecklistDefinitionCounts | undefined, status: StatusFilter) => counts?.[status === 'all' ? 'total' : status] ?? 0;

/** The figures on both rows of buttons. Each row counts within what the other one has chosen. */
export const figuresOf = (summary: ChecklistDefinitionsSummary | undefined, status: StatusFilter, recurrence: ChecklistRecurrence | 'all') => {
  const chosen = recurrence === 'all' ? summary : summary?.repeats[recurrence];
  return {
    counts: Object.fromEntries(STATUS_KEYS.map((key) => [key, countOf(chosen, key)])) as Record<StatusFilter, number>,
    repeats: Object.fromEntries(REPEAT_KEYS.map((key) => [key, countOf(summary?.repeats[key], status)])) as RepeatCounts,
  };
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

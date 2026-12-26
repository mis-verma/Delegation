import type { ChecklistRecurrence } from '../../api/checklistDefinitions';

export type PickerKind = 'weekdays' | 'monthDays';

export interface RecurrenceSchema {
  label: string;
  description: string;
  /** Days before the due date it opens, when nobody set it. Keep in step with server/src/modules/checklistDefinitions/dayWindow.ts. */
  leadDays: number;
  /** Days after the due date it can still be filled, when nobody set it. */
  graceDays: number;
  trailDays: number;
  picker?: PickerKind;
  /** Can be open any day until it is submitted. The next one then opens this day. */
  nextOpens?: string;
}

const TRAIL_DAYS = 3;

export const RECURRENCE_REGISTRY: Record<ChecklistRecurrence, RecurrenceSchema> = {
  DAILY: { label: 'Daily', description: 'Every day, or only the weekdays you pick', leadDays: 0, graceDays: 0, trailDays: 0 },
  TWICE_WEEKLY: { label: 'Twice a week', description: 'Two weekdays every week, like Mon and Thu', leadDays: 3, graceDays: 0, trailDays: TRAIL_DAYS, picker: 'weekdays' },
  WEEKLY: { label: 'Weekly', description: 'Same weekday every week', leadDays: 3, graceDays: 3, trailDays: TRAIL_DAYS, nextOpens: 'the following Monday' },
  TWICE_MONTHLY: { label: 'Twice a month', description: 'Two dates every month, like the 1st and 15th', leadDays: 3, graceDays: 0, trailDays: TRAIL_DAYS, picker: 'monthDays' },
  MONTHLY: { label: 'Monthly', description: 'Same date every month', leadDays: 5, graceDays: 5, trailDays: TRAIL_DAYS, nextOpens: 'on the 1st' },
  QUARTERLY: { label: 'Quarterly', description: 'Every 3 months', leadDays: 5, graceDays: 5, trailDays: TRAIL_DAYS },
  YEARLY: { label: 'Yearly', description: 'Once a year', leadDays: 5, graceDays: 5, trailDays: TRAIL_DAYS },
  ONE_TIME: { label: 'One-time', description: 'A single run', leadDays: 0, graceDays: 0, trailDays: 0 },
};

export const RECURRENCE_ORDER = Object.keys(RECURRENCE_REGISTRY) as ChecklistRecurrence[];

export const PICKER_SIZE = 2;

export const RECURRENCE_LABEL = Object.fromEntries(
  RECURRENCE_ORDER.map((key) => [key, RECURRENCE_REGISTRY[key].label]),
) as Record<ChecklistRecurrence, string>;

export const canStayOpen = (recurrence: ChecklistRecurrence): boolean => !!RECURRENCE_REGISTRY[recurrence].nextOpens;

/** Open any day of its week or month and until it is submitted. Only weekly and monthly checklists can be. */
export const staysOpenFor = (recurrence: ChecklistRecurrence, staysOpen: boolean | null | undefined): boolean =>
  !!staysOpen && canStayOpen(recurrence);

/** A monthly audit has no fixed date, so it starts out open until done. A weekly one keeps its day. */
export const auditStaysOpen = (recurrence: ChecklistRecurrence | ''): boolean => recurrence === 'MONTHLY';

export type DayWindow = { earlyDays: number; lateDays: number };

export const defaultDayWindow = (recurrence: ChecklistRecurrence): DayWindow =>
  ({ earlyDays: RECURRENCE_REGISTRY[recurrence].leadDays, lateDays: RECURRENCE_REGISTRY[recurrence].graceDays });

const DAY_MS = 86_400_000;

export const isDatedRecurrence = (recurrence: ChecklistRecurrence | undefined): recurrence is ChecklistRecurrence =>
  !!recurrence && RECURRENCE_REGISTRY[recurrence].leadDays > 0;

export const runEarlyDays = (run: { recurrence?: ChecklistRecurrence; earlyDays?: number }): number =>
  isDatedRecurrence(run.recurrence) ? run.earlyDays ?? RECURRENCE_REGISTRY[run.recurrence].leadDays : 0;

export const leadMs = (run: { recurrence?: ChecklistRecurrence; earlyDays?: number }): number => runEarlyDays(run) * DAY_MS;

export const trailMs = (recurrence: ChecklistRecurrence): number => RECURRENCE_REGISTRY[recurrence].trailDays * DAY_MS;

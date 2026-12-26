import type { ChecklistCadence } from '../../../api/checklistInstances';
import { RECURRENCE_REGISTRY } from '../recurrenceRegistry';

export type WindowUnit = 'day' | 'week' | 'month' | 'quarter' | 'year';
export interface DayRange { from: string; to: string }

export const WINDOW_LABEL: Record<WindowUnit, string> = {
  day: 'Today', week: 'This week', month: 'This month', quarter: 'This quarter', year: 'This year',
};

/** What each tab of the team list can look at: its own period first, then a longer look back. */
export const TEAM_WINDOWS: Record<ChecklistCadence | 'ALL', readonly WindowUnit[]> = {
  ALL: ['day', 'month'],
  DAILY: ['day', 'month'],
  WEEKLY: ['week', 'month'],
  MONTHLY: ['month', 'year'],
  QUARTERLY: ['quarter', 'year'],
  YEARLY: ['year'],
};

/** The period the figures of My Checklists count. */
export const OWN_WINDOW: Record<ChecklistCadence | 'ALL', WindowUnit> = {
  ALL: 'month', DAILY: 'month', WEEKLY: 'month', MONTHLY: 'month', QUARTERLY: 'quarter', YEARLY: 'year',
};

/** Weekly and longer: due on one day, but open for days around it. */
export const isDatedCadence = (cadence: ChecklistCadence | undefined): cadence is Exclude<ChecklistCadence, 'DAILY'> => !!cadence && cadence !== 'DAILY';

/** Runs are only made once they open, so looking this far ahead adds exactly the ones that can be filled already. */
const OPEN_EARLY_DAYS = 31;

const dayKey = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);

const unitRange = (unit: WindowUnit, today: string): DayRange => {
  const date = new Date(`${today}T00:00:00.000Z`);
  const [year, month, day] = [date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()];
  switch (unit) {
    case 'day': return { from: today, to: today };
    case 'week': {
      const monday = day - ((date.getUTCDay() + 6) % 7);
      return { from: dayKey(year, month, monday), to: dayKey(year, month, monday + 6) };
    }
    case 'month': return { from: dayKey(year, month, 1), to: dayKey(year, month + 1, 0) };
    case 'quarter': {
      const first = month - (month % 3);
      return { from: dayKey(year, first, 1), to: dayKey(year, first + 3, 0) };
    }
    case 'year': return { from: dayKey(year, 0, 1), to: dayKey(year, 11, 31) };
  }
};

/**
 * The due days a tab covers, up to today. A weekly or longer checklist is also open before and after its due day, so
 * its tab reaches past both ends: nothing that can be filled right now is left out.
 */
export const cadenceRange = (cadence: ChecklistCadence | undefined, unit: WindowUnit, today: string): DayRange => {
  const { from, to } = unitRange(unit, today);
  if (!isDatedCadence(cadence)) return { from, to: today };
  const [year, month, day] = today.split('-').map(Number);
  const stillLate = dayKey(year, month - 1, day - RECURRENCE_REGISTRY[cadence].graceDays);
  const openEarly = dayKey(year, month - 1, day + OPEN_EARLY_DAYS);
  return { from: from < stillLate ? from : stillLate, to: to > openEarly ? to : openEarly };
};

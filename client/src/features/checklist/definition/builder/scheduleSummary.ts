import type { ChecklistRecurrence } from '../../../../api/checklistDefinitions';
import { ordinalDay } from '../../../../components/monthDayPicker';
import { RECURRENCE_REGISTRY, staysOpenFor } from '../../recurrenceRegistry';
import { formatDayMonthYear } from '../../../../lib/dateFormat';
import { dueWindowSentence, staysOpenSentence } from './dueWindow';

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const parseDay = (value: string): Date | null => (value ? new Date(`${value}T00:00:00`) : null);

const ordinal = ordinalDay;

const shortDate = (d: Date) => `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;

export const clockLabel = (value: string): string => {
  const [h, m] = value.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

const CYCLE_START: Partial<Record<ChecklistRecurrence, string>> = { WEEKLY: 'every Monday', MONTHLY: 'on the 1st' };

export const startDateHint = (recurrence: ChecklistRecurrence, startDate: string, staysOpen = false): string => {
  const date = parseDay(startDate);
  if (!date) return '';
  if (staysOpenFor(recurrence, staysOpen)) return `Opens that day, then ${CYCLE_START[recurrence]}`;
  const weekday = WEEKDAY_NAMES[date.getDay()];
  if (recurrence === 'WEEKLY') return `Repeats every ${weekday}`;
  if (recurrence === 'TWICE_WEEKLY' || recurrence === 'TWICE_MONTHLY' || recurrence === 'MONTHLY') return `Starts ${weekday}`;
  if (recurrence === 'QUARTERLY') return `${weekday}. Repeats on the ${ordinal(date.getDate())}`;
  return weekday;
};

export const pickedLabel = (recurrence: ChecklistRecurrence, picked: readonly number[]): string =>
  [...picked].sort((a, b) => a - b).map((n) => (recurrence === 'TWICE_WEEKLY' ? WEEKDAY_NAMES[n] : ordinal(n))).join(' and ');

export const repeatSentence = (recurrence: ChecklistRecurrence, startDate: string, daysLabel: string, picked: readonly number[] = [], staysOpen = false): string => {
  if (recurrence === 'DAILY') return daysLabel === 'Every day' ? 'Every day' : `Runs ${daysLabel}`;
  const date = parseDay(startDate);
  if (!date) return recurrence === 'ONE_TIME' ? 'Pick the due date.' : 'Pick a start date to see when it runs.';
  const weekday = WEEKDAY_NAMES[date.getDay()];
  const from = `starting ${formatDayMonthYear(date)}`;
  if (staysOpenFor(recurrence, staysOpen)) return `Once every ${recurrence === 'WEEKLY' ? 'week' : 'month'}, on any day, ${from}`;
  switch (recurrence) {
    case 'TWICE_WEEKLY':
      return picked.length === 2 ? `Every ${pickedLabel(recurrence, picked)}, ${from}` : 'Pick the two days of the week it runs.';
    case 'TWICE_MONTHLY':
      return picked.length === 2 ? `On the ${pickedLabel(recurrence, picked)} of every month, ${from}${picked.some((n) => n > 28) ? '. Shorter months use their last day' : ''}` : 'Pick the two dates of the month it runs.';
    case 'WEEKLY':
      return `Every ${weekday}, ${from}`;
    case 'MONTHLY':
      return picked.length
        ? `On the ${ordinal(picked[0])} of every month, ${from}${picked[0] > 28 ? '. Shorter months use their last day' : ''}`
        : `On the last day of every month, ${from}`;
    case 'QUARTERLY':
      return `Every 3 months on the ${ordinal(date.getDate())}, ${from}`;
    case 'YEARLY':
      return `Every year on ${shortDate(date)}, ${from}`;
    default:
      return `Once, on ${weekday} ${shortDate(date)} ${date.getFullYear()}`;
  }
};

export const windowSentence = (opensTime: string, cutoffTime: string, overnight: boolean): string => {
  if (!opensTime && !cutoffTime) return 'Open all day';
  if (opensTime && !cutoffTime) return `Opens at ${clockLabel(opensTime)}`;
  if (!opensTime) return `Closes at ${clockLabel(cutoffTime)}`;
  return `Open ${clockLabel(opensTime)} to ${clockLabel(cutoffTime)}${overnight ? ', closes the next morning' : ''}`;
};

export const dayWindowSentence = (recurrence: ChecklistRecurrence, earlyDays: number, lateDays: number, staysOpen = false): string | null => {
  if (staysOpenFor(recurrence, staysOpen)) return `${staysOpenSentence(recurrence)}. Past the end of the ${recurrence === 'WEEKLY' ? 'week' : 'month'} it counts as late.`;
  return RECURRENCE_REGISTRY[recurrence].leadDays === 0 ? null : dueWindowSentence(earlyDays, lateDays);
};

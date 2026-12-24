import { formatClock12, formatDayMonthYear } from '../../lib/dateFormat';


export const WEEKDAY_LABELS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
export const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export const isSameDay = (a: Date | null | undefined, b: Date | null | undefined) =>
  !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export const shiftMonth = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);

export const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export const buildMonthGrid = (monthDate: Date) => {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const startOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rows = Math.ceil((startOffset + daysInMonth) / 7);
  return Array.from({ length: rows * 7 }, (_, i) => new Date(year, month, 1 - startOffset + i));
};

export { formatDayMonthYear as formatDay, formatClock12 as formatClock };

export const fullDayLabel = (d: Date) =>
  d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export const withClock = (day: Date, hour: number, minute: number) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);

export const roundUpToQuarter = (d: Date) => {
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), Math.ceil(d.getMinutes() / 15) * 15);
  return next;
};

const isEndOfDay = (d: Date) => (d.getHours() === 0 && d.getMinutes() === 0) || (d.getHours() === 23 && d.getMinutes() === 59);

/** A due time as people say it: midnight and 11:59 PM both mean the end of that day. */
export const dueClock = (d: Date) => (isEndOfDay(d) ? 'End of day' : formatClock12(d));

/** How far a day is from today: "today", "tomorrow", "in 3 days", "2 days ago". */
export const dayDistance = (day: Date, today: Date): string => {
  const days = Math.round((startOfDay(day).getTime() - startOfDay(today).getTime()) / 86_400_000);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
};

export const DEFAULT_START_HOUR = 9;
export const DEFAULT_DUE_HOUR = 18;

/** Screens that get a sheet instead of a popover: phones, and phones held sideways. */
export const PICKER_SHEET_QUERY = '(max-width: 639px), (max-height: 500px) and (pointer: coarse)';

/** Date and time side by side on a phone held sideways: equal columns, so days and time buttons both stay wide enough to tap. */
export const SIDEWAYS_COLUMNS = 'sm:w-[min(41rem,calc(100vw-3.5rem))] sm:grid-cols-2 sm:gap-4';

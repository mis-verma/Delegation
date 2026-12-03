export const MAX_EVENT_DAYS = 366;

const DAY_MS = 86_400_000;
const KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A YYYY-MM-DD key as UTC midnight, or null for anything that is not a real calendar day. No local time zone is involved. */
const parseKey = (key: string): number | null => {
  const m = KEY.exec(key);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const back = new Date(ms);
  return back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d ? ms : null;
};

export interface MonthRuns {
  /** First day of the month as YYYY-MM, used as a stable React key. */
  key: string;
  label: string;
  days: number[];
}

export type RangeStatus = 'ok' | 'empty' | 'invalid' | 'backwards' | 'too-long' | 'no-run-days';

export interface RangeSummary {
  status: RangeStatus;
  /** Calendar days from start to end inclusive. */
  span: number;
  /** Days that fall on a picked weekday, grouped by month. */
  months: MonthRuns[];
  runDays: number;
}

const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' });

const none = (status: RangeStatus, span = 0): RangeSummary => ({ status, span, months: [], runDays: 0 });

/**
 * The run days of an exhibition. One pass over at most MAX_EVENT_DAYS days, so the cost is O(n) in the
 * length of the range and never unbounded, whatever dates the user types.
 */
export const summariseRange = (start: string, end: string, weekdays: readonly number[]): RangeSummary => {
  if (!start || !end) return none('empty');
  const from = parseKey(start);
  const to = parseKey(end);
  if (from === null || to === null) return none('invalid');
  if (to < from) return none('backwards');
  const span = Math.round((to - from) / DAY_MS) + 1;
  if (span > MAX_EVENT_DAYS) return none('too-long', span);

  const picked = new Set(weekdays);
  const months: MonthRuns[] = [];
  let runDays = 0;
  for (let i = 0; i < span; i++) {
    const day = new Date(from + i * DAY_MS);
    if (!picked.has(day.getUTCDay())) continue;
    const key = `${day.getUTCFullYear()}-${String(day.getUTCMonth() + 1).padStart(2, '0')}`;
    let bucket = months[months.length - 1];
    if (!bucket || bucket.key !== key) {
      bucket = { key, label: monthLabel.format(day), days: [] };
      months.push(bucket);
    }
    bucket.days.push(day.getUTCDate());
    runDays++;
  }
  return { status: runDays === 0 ? 'no-run-days' : 'ok', span, months, runDays };
};

export const rangeProblem = (summary: RangeSummary): string | null => {
  switch (summary.status) {
    case 'backwards': return 'The last day can’t be before the start date.';
    case 'invalid': return 'Pick real dates for the start and the last day.';
    case 'too-long': return `An exhibition can run at most ${MAX_EVENT_DAYS} days.`;
    case 'no-run-days': return 'None of the days you picked fall between the start and the last day.';
    default: return null;
  }
};

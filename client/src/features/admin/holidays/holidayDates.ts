const DAY_MS = 86_400_000;

export const FULL_DAY = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const SHORT_DAY = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
export const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' });
export const MONTH_SHORT = new Intl.DateTimeFormat(undefined, { month: 'short', timeZone: 'UTC' });

export const asUtc = (date: string) => new Date(`${date}T00:00:00Z`);
const utcKey = (d: Date) => d.toISOString().slice(0, 10);
const dayNumber = (date: string) => asUtc(date).getTime() / DAY_MS;
export const daysUntil = (date: string, today: string) => Math.round(dayNumber(date) - dayNumber(today));

export const toDateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const fromDateKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const WHEN_BY_DIFF: Record<number, string> = { 0: 'Today', 1: 'Tomorrow' };

export const whenLabel = (diff: number) => (diff < 0 ? null : WHEN_BY_DIFF[diff] ?? `In ${diff} days`);

export const countdownLabel = (diff: number) => WHEN_BY_DIFF[diff] ?? `${diff} days`;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const MAX_RANGE_DAYS = 60;

export const datesBetween = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let d = dayNumber(from); d <= dayNumber(to) && out.length < MAX_RANGE_DAYS; d++) out.push(utcKey(new Date(d * DAY_MS)));
  return out;
};

/** What saving would take away, or null when nothing goes. */
export const holidayClearsText = ({ untouchedRuns, startedRuns }: { untouchedRuns: number; startedRuns: number }): string | null => {
  if (!untouchedRuns) return null;
  const kept = startedRuns > 0 ? ` ${startedRuns} already started ${startedRuns === 1 ? 'is' : 'are'} kept.` : '';
  return `This clears ${plural(untouchedRuns, 'checklist', 'checklists')} nobody started.${kept}`;
};

/** The next Sunday, today included, or every Sunday left this month. */
export const sundaysFrom = (today: string, untilMonthEnd: boolean): string[] => {
  const start = asUtc(today);
  const first = new Date(start);
  first.setUTCDate(start.getUTCDate() + ((7 - start.getUTCDay()) % 7));
  if (!untilMonthEnd) return [utcKey(first)];
  const out: string[] = [];
  for (const d = new Date(first); d.getUTCMonth() === start.getUTCMonth(); d.setUTCDate(d.getUTCDate() + 7)) out.push(utcKey(d));
  return out;
};

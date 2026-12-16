export const DAY_MS = 86_400_000;

export const FULL_DAY = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const SHORT_DAY = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
export const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' });
export const MONTH_SHORT = new Intl.DateTimeFormat(undefined, { month: 'short', timeZone: 'UTC' });
export const MONTH_LONG = new Intl.DateTimeFormat(undefined, { month: 'long', timeZone: 'UTC' });

export const FIELD_LABEL = 't-meta font-display font-medium text-text-secondary';
export const INPUT_LABEL = 't-meta font-display font-medium tracking-normal text-text-secondary px-0';
export const ROW_CLASS = 'flex items-center gap-3 p-3 border-b border-border/60 last:border-0 transition-colors duration-150 hover:bg-surface-hover sm:p-4';
export const DELETE_BUTTON_CLASS = 'size-11 shrink-0 px-0 text-text-light hover:bg-danger/10 hover:text-danger sm:size-8';

export const asUtc = (date: string) => new Date(`${date}T00:00:00Z`);
export const utcKey = (d: Date) => d.toISOString().slice(0, 10);
export const dayNumber = (date: string) => asUtc(date).getTime() / DAY_MS;
export const daysUntil = (date: string, today: string) => Math.round(dayNumber(date) - dayNumber(today));

export const toDateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const fromDateKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const WHEN_BY_DIFF: Record<number, string> = { 0: 'Today', 1: 'Tomorrow' };

export const whenLabel = (diff: number) => (diff < 0 ? null : WHEN_BY_DIFF[diff] ?? `In ${diff} days`);

export const countdownLabel = (diff: number) => WHEN_BY_DIFF[diff] ?? `${diff} days`;

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

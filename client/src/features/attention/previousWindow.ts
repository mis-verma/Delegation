import { windowFor, type ScorePeriod } from '../dashboard/scorePeriods';

const DAY_MS = 86_400_000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** The period before this one, cut to the same number of days while this one is still running, so the two compare fairly. */
export const previousWindow = (period: ScorePeriod, offset: number, today: string): { from: string; to: string } => {
  const current = windowFor(period, offset, today);
  const previous = windowFor(period, offset - 1, today);
  if (current.to <= today) return { from: previous.from, to: previous.to };
  const elapsed = at(today) - at(current.from);
  const cut = new Date(Math.min(at(previous.from) + elapsed, at(previous.to)));
  return { from: previous.from, to: new Date(cut.getTime() - (cut.getTime() % DAY_MS)).toISOString().slice(0, 10) };
};

/** "+4% vs last month", or null when either side has nothing to compare. */
export const changeText = (now: number | null | undefined, before: number | null | undefined, word: string): string | null => {
  if (now == null || before == null) return null;
  const diff = Math.round(now) - Math.round(before);
  return diff === 0 ? `Same as last ${word}` : `${diff > 0 ? '+' : '−'}${Math.abs(diff)}% vs last ${word}`;
};

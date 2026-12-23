import type { DayCell, HeatmapRow } from '../../api/exceptions';

export type TodayGroup = 'filled' | 'started' | 'notStarted' | 'missed' | 'opensLater';

/** Where one person stands today. Null when nothing is due from them. */
export const todayGroupOf = (cell: DayCell | undefined): TodayGroup | null => {
  if (!cell || cell.total === 0) return null;
  if (cell.done >= cell.total) return 'filled';
  if (cell.missed > 0) return 'missed';
  if (cell.started || cell.done > 0) return 'started';
  return (cell.upcoming ?? 0) >= cell.total ? 'opensLater' : 'notStarted';
};

/** Still has something to fill that is open now. */
export const isWaitingToday = (cell: DayCell | undefined): boolean => {
  const group = todayGroupOf(cell);
  return group === 'started' || group === 'notStarted' || group === 'missed';
};

export const todayCellOf = (person: Pick<HeatmapRow, 'cells'>, today: string): DayCell | undefined => person.cells.find((c) => c.date === today);

export type TodaySummary = Record<TodayGroup, number> & { people: number; waitingIds: string[] };

export const summarizeToday = (people: readonly HeatmapRow[], today: string): TodaySummary => {
  const out: TodaySummary = { filled: 0, started: 0, notStarted: 0, missed: 0, opensLater: 0, people: 0, waitingIds: [] };
  for (const p of people) {
    const cell = todayCellOf(p, today);
    const group = todayGroupOf(cell);
    if (!group) continue;
    out.people += 1;
    out[group] += 1;
    if (isWaitingToday(cell)) out.waitingIds.push(p.userId);
  }
  return out;
};

/** The share of due checklists filled on each day by the people shown. Null while anyone can still fill that day: counting only those who are done would read 100%. */
export const fillByDay = (people: readonly HeatmapRow[]): Map<string, number | null> => {
  const tally = new Map<string, { due: number; missed: number; open: boolean }>();
  for (const p of people) {
    for (const c of p.cells) {
      const t = tally.get(c.date) ?? { due: 0, missed: 0, open: false };
      tally.set(c.date, t);
      if (c.state === 'open') t.open = true;
      t.due += c.total;
      t.missed += c.missed;
    }
  }
  return new Map([...tally].map(([date, t]) => [date, t.due > 0 && !t.open ? ((t.due - t.missed) / t.due) * 100 : null]));
};

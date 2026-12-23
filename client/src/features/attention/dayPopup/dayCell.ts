/** Marks a grid cell the popup can open from. Pressing another one while it is open moves the popup there. */
export const DAY_CELL_ATTR = 'data-day-cell';

/** Finds a cell in the grid and scrolls it into view when it is outside. The grid's scroll padding keeps it clear of the pinned columns. */
export const findDayCell = (root: HTMLElement | null, key: string): HTMLElement | null => {
  const el = root?.querySelector<HTMLElement>(`[${DAY_CELL_ATTR}="${CSS.escape(key)}"]`) ?? null;
  el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return el;
};

/** The nearest day before (-1) or after (1) this one that has something to show. */
export const stepDay = <T extends { date: string }>(cells: readonly T[], date: string, step: -1 | 1, hasRuns: (cell: T) => boolean): string | undefined => {
  let i = cells.findIndex((c) => c.date === date);
  if (i < 0) return undefined;
  for (i += step; i >= 0 && i < cells.length; i += step) if (hasRuns(cells[i])) return cells[i].date;
  return undefined;
};

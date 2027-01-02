import type { DayReport, DayReportRun } from '../../../api/checklistInstances';

/** Where the PDF of one checklist or audit at a store opens. Without a day it shows the latest one with a response. */
export const dayReportPath = ({ definitionId, storeId }: { definitionId: string; storeId: string }, day?: string) => {
  const query = new URLSearchParams({ store: storeId, ...(day && { from: day, to: day }) });
  return `/checklists/day-report/${definitionId}?${query}`;
};

/** The responses under the day they belong to, in the order they came. */
export const groupByDay = (runs: readonly DayReportRun[]): { day: string; runs: DayReportRun[] }[] => {
  const groups = new Map<string, DayReportRun[]>();
  for (const run of runs) {
    const list = groups.get(run.day);
    if (list) list.push(run);
    else groups.set(run.day, [run]);
  }
  return [...groups].map(([day, list]) => ({ day, runs: list }));
};

/** The nearest days with a response before and after the ones shown. */
export const daysAround = ({ days, from, to }: Pick<DayReport, 'days' | 'from' | 'to'>): { earlier?: string; later?: string } => {
  if (!from || !to) return {};
  return { earlier: days.find(({ day }) => day < from)?.day, later: days.findLast(({ day }) => day > to)?.day };
};

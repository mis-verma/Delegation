import { orgDayKey } from '../checklist/orgTime';
import { DAY_MS, groupOf, type ChecklistRow, type QueueGroup } from './verificationModel';

export interface ChecklistSection {
  key: string;
  label: string;
  detail: string;
  rows: ChecklistRow[];
  cleanIds: string[];
  issues: Record<Exclude<QueueGroup, 'ready'>, number>;
}

const WEEKDAY_FMT = new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' });
const DAY_FMT = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const DAY_YEAR_FMT = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const NEAR_DAYS: Record<number, string> = { 0: 'Today', 1: 'Yesterday' };

export const dayHeading = (dayKey: string, today: string): Pick<ChecklistSection, 'label' | 'detail'> => {
  const day = new Date(`${dayKey}T00:00:00.000Z`);
  const daysAgo = Math.round((Date.parse(`${today}T00:00:00.000Z`) - day.getTime()) / DAY_MS);
  const sameYear = dayKey.slice(0, 4) === today.slice(0, 4);
  return {
    label: NEAR_DAYS[daysAgo] ?? WEEKDAY_FMT.format(day),
    detail: (sameYear ? DAY_FMT : DAY_YEAR_FMT).format(day),
  };
};

export const isMultiDay = (instance: { periodStart: string; periodEnd: string }): boolean =>
  Date.parse(instance.periodEnd) - Date.parse(instance.periodStart) > DAY_MS;

export const reviewDayOf = (instance: { periodStart: string; periodEnd: string; submittedAt?: string | null }): string =>
  isMultiDay(instance) && instance.submittedAt ? orgDayKey(Date.parse(instance.submittedAt)) : instance.periodStart.slice(0, 10);

type SectionHead = Pick<ChecklistSection, 'key' | 'label' | 'detail'>;

const sectionsBy = (rows: readonly ChecklistRow[], headOf: (row: ChecklistRow) => SectionHead): ChecklistSection[] => {
  const sections = new Map<string, ChecklistSection>();
  for (const row of rows) {
    const head = headOf(row);
    const section = sections.get(head.key) ?? { ...head, rows: [], cleanIds: [], issues: { critical: 0, attention: 0 } };
    sections.set(head.key, section);
    section.rows.push(row);
    if (row.risk.clean) section.cleanIds.push(row.id);
    const group = groupOf(row);
    if (group !== 'ready') section.issues[group] += 1;
  }
  return [...sections.values()];
};

export const buildSections = (rows: readonly ChecklistRow[], today: string): ChecklistSection[] =>
  sectionsBy(rows, ({ dayKey }) => ({ key: dayKey, ...dayHeading(dayKey, today) }));

/** One section per department and store, kept in the queue's own order so the riskiest lead. */
export const buildDepartmentSections = (rows: readonly ChecklistRow[]): ChecklistSection[] =>
  sectionsBy(rows, ({ deptIds, deptName, storeName, instance }) => ({ key: `${deptIds.join(',')}|${instance.storeId}`, label: deptName, detail: storeName ?? '' }));

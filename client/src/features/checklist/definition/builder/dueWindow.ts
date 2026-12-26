import type { ChecklistRecurrence } from '../../../../api/checklistDefinitions';
import { RECURRENCE_REGISTRY } from '../../recurrenceRegistry';
import { ordinalDay } from '../../../../components/monthDayPicker';

export const MAX_EARLY_LATE_DAYS = 30;

export const DEFAULT_HEAD_GRACE_DAYS = 5;

export const clampDays = (value: string | number): number =>
  Math.min(MAX_EARLY_LATE_DAYS, Math.max(0, Math.trunc(Number(value) || 0)));

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

const EARLY_TEXT: readonly { applies: (n: number) => boolean; text: (n: number) => string }[] = [
  { applies: (n) => n === 0, text: () => 'Staff see each run on its due date' },
  { applies: () => true, text: (n) => `Staff see each run ${days(n)} before its due date and can fill it from then` },
];

const LATE_TEXT: readonly { applies: (n: number) => boolean; text: (n: number) => string }[] = [
  { applies: (n) => n === 0, text: () => 'It closes at the end of the due date.' },
  { applies: () => true, text: (n) => `If it isn't done by then, they can still finish it for ${days(n)} after, and it counts as filled late.` },
];

const pick = (rules: typeof EARLY_TEXT, n: number) => rules.find((r) => r.applies(n))!.text(n);

export const earlySentence = (earlyDays: number): string => pick(EARLY_TEXT, earlyDays);

export const dueWindowSentence = (earlyDays: number, lateDays: number): string => `${earlySentence(earlyDays)}. ${pick(LATE_TEXT, lateDays)}`;

export const staysOpenSentence = (recurrence: ChecklistRecurrence): string =>
  `Open any day until it is submitted. The next one opens ${RECURRENCE_REGISTRY[recurrence].nextOpens}`;

/** Under the switch, in the builder and in bulk create. */
export const staysOpenHint = (recurrence: ChecklistRecurrence, on: boolean): string =>
  on ? `${staysOpenSentence(recurrence)}.` : 'Turn on when there is no fixed day.';

export const criticalSentence = (headGraceDays: number): string =>
  headGraceDays > 0
    ? `Critical: if the team misses it, their department head can complete it for ${days(headGraceDays)} after it closes`
    : 'Critical: the department head can complete it once it is past due, until it closes';

export const monthlyDueLabel = (picked: readonly number[]): string =>
  picked.length ? `The ${ordinalDay(picked[0])}` : 'Last day';

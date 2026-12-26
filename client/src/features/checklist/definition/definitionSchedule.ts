import type { ChecklistDefinition } from '../../../api/checklistDefinitions';
import { formatWeekdays } from '../../../components/weekdayPicker';
import { formatDate, orgDayKey, orgWeekday, plural } from '../checklistDisplay';
import { isDatedRecurrence, runEarlyDays, staysOpenFor } from '../recurrenceRegistry';
import { DEFAULT_HEAD_GRACE_DAYS, earlySentence, monthlyDueLabel } from './builder/dueWindow';
import { EXHIBITION_RESET_COPY } from './builder/exhibitionReset';
import { clockLabel } from './builder/scheduleSummary';
import { isTimedRecurrence } from './builder/scheduleWindow';
import { scheduleLabel } from './scheduleLabel';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type Fact = { label: string; value: string };

// Exhibition runs ignore opening hours, and weekly or longer ones count in days, so neither has times to show.
const timeFacts = (d: ChecklistDefinition): Fact[] => {
  if (!isTimedRecurrence(d.recurrence) || d.exhibitionRanges?.length) return [];
  if (!d.opensTime && !d.cutoffTime) return [{ label: 'Open', value: 'All day' }];
  return [
    { label: 'Opens', value: d.opensTime ? clockLabel(d.opensTime) : '' },
    { label: 'Closes', value: d.cutoffTime ? clockLabel(d.cutoffTime) : '' },
    { label: 'Late until', value: d.lateUntilTime ? clockLabel(d.lateUntilTime) : '' },
  ];
};

const staysOpen = (d: ChecklistDefinition) => staysOpenFor(d.recurrence, d.staysOpen);
const cycleOf = (d: ChecklistDefinition) => (d.recurrence === 'WEEKLY' ? 'week' : 'month');

const dayFacts = (d: ChecklistDefinition): Fact[] => {
  if (staysOpen(d)) return [{ label: 'Due', value: `Any day of the ${cycleOf(d)}` }, { label: 'Stays open', value: 'Until it is submitted' }];
  return isDatedRecurrence(d.recurrence)
    ? [
        { label: 'Due', value: d.recurrence === 'MONTHLY' ? `${monthlyDueLabel(d.occurrenceDays ?? [])} of the month` : '' },
        { label: 'Shows early', value: plural(runEarlyDays(d), 'day') },
        { label: 'Can finish late', value: plural(d.lateDays ?? 0, 'day') },
        { label: 'Critical', value: d.isCritical ? `Head can complete it for ${plural(d.headGraceDays ?? DEFAULT_HEAD_GRACE_DAYS, 'day')} after` : '' },
      ]
    : [];
};

/** When a checklist runs, as label and value pairs. Facts that don't apply are left out. */
export const scheduleFacts = (d: ChecklistDefinition): Fact[] =>
  [
    { label: 'Repeats', value: d.exhibitionRanges?.length ? EXHIBITION_RESET_COPY[d.exhibitionReset ?? 'EXHIBITION'].repeats : scheduleLabel(d) },
    { label: d.recurrence === 'ONE_TIME' ? 'Due' : 'Starts', value: formatDate(d.startDate) },
    ...timeFacts(d),
    ...dayFacts(d),
  ].filter((fact) => fact.value);

type Today = { key: string; weekday: number };

const startText = (d: ChecklistDefinition): string => {
  if (d.recurrence === 'ONE_TIME') return `It is due on ${formatDate(d.startDate)}. Staff see it that day.`;
  const starts = `It starts on ${formatDate(d.startDate)}.`;
  return isDatedRecurrence(d.recurrence) && !staysOpen(d) ? `${starts} ${earlySentence(runEarlyDays(d))}.` : starts;
};

// First match wins.
const NO_RUN_RULES: readonly { when: (d: ChecklistDefinition, today: Today) => boolean; text: (d: ChecklistDefinition, today: Today) => string }[] = [
  { when: (d) => !d.isActive && !d.assigneeIds.length, text: () => 'This is a draft. Add people and it goes live.' },
  { when: (d) => !d.isActive, text: () => 'It is paused. Switch it on at the top to start again.' },
  { when: (d) => !d.assigneeIds.length, text: () => 'Nobody is added yet. Edit it and pick who fills it in.' },
  { when: (d, today) => orgDayKey(Date.parse(d.startDate)) > today.key, text: startText },
  { when: staysOpen, text: (d) => `This ${cycleOf(d)}'s run shows within the hour.` },
  { when: (d) => isDatedRecurrence(d.recurrence), text: (d) => `${earlySentence(runEarlyDays(d))}.` },
  { when: (d, today) => !!d.endDate && d.endDate.slice(0, 10) < today.key, text: (d) => `It ended on ${formatDate(d.endDate!)}.` },
  {
    when: (d, today) => !!d.exhibitionRanges?.length && !d.exhibitionRanges.some((r) => r.start <= today.key && today.key <= r.end),
    text: () => 'No exhibition is on today. A run shows when one starts.',
  },
  {
    when: (d, today) => d.recurrence === 'DAILY' && !!d.activeWeekdays && !d.activeWeekdays.includes(today.weekday),
    text: (d, today) => `${DAY_NAMES[today.weekday]} is off for this checklist. It runs ${formatWeekdays(d.activeWeekdays)}.`,
  },
  { when: () => true, text: () => "Today's run shows within the hour, unless everyone on it has the day off." },
];

/** Why a checklist has no runs yet, in one or two plain sentences. */
export const noRunReason = (d: ChecklistDefinition, now: number = Date.now()): string => {
  const today = { key: orgDayKey(now), weekday: orgWeekday(now) };
  return NO_RUN_RULES.find((rule) => rule.when(d, today))!.text(d, today);
};

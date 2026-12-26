import { ordinalDay } from '../../../components/monthDayPicker/ordinalDay';
import { formatWeekdays, weekdayShortName } from '../../../components/weekdayPicker';
import type { ChecklistDefinition } from '../../../api/checklistDefinitions';
import { isPointsScored } from '../pointsScore';
import { RECURRENCE_REGISTRY, type PickerKind } from '../recurrenceRegistry';

const PICKED_FORMAT: Record<PickerKind, (n: number) => string> = {
  weekdays: weekdayShortName,
  monthDays: ordinalDay,
};

type Schedule = Pick<ChecklistDefinition, 'recurrence' | 'activeWeekdays' | 'occurrenceDays' | 'scoringMode'> & { endDate?: string | null };

const kindLabelOf = (d: Schedule): string => {
  const { label } = RECURRENCE_REGISTRY[d.recurrence];
  return isPointsScored(d) ? `${label} audit` : label;
};

const detailOf = (d: Schedule): string | null => {
  const { picker } = RECURRENCE_REGISTRY[d.recurrence];
  if (picker) return [...(d.occurrenceDays ?? [])].sort((a, b) => a - b).map(PICKED_FORMAT[picker]).join(' and ') || null;
  return d.recurrence === 'DAILY' ? formatWeekdays(d.activeWeekdays) : null;
};

export const scheduleDetail = detailOf;

const endNote = (d: Schedule): string | null => {
  if (d.recurrence !== 'DAILY' || !d.endDate) return null;
  const day = new Date(d.endDate);
  return Number.isNaN(day.getTime()) ? null : `until ${day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`;
};

export const scheduleLabel = (d: Schedule): string => [kindLabelOf(d), detailOf(d), endNote(d)].filter(Boolean).join(' · ');

const FULL_WEEKDAY: Record<number, string> = { 0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday' };
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const longWeekdays = (days: number[] | null | undefined): string | null => {
  if (!days?.length) return null;
  if (days.length === 7) return 'Every day';
  const ordered = WEEK_ORDER.filter((d) => days.includes(d));
  const slots = ordered.map((d) => WEEK_ORDER.indexOf(d));
  const contiguous = slots.every((slot, i) => i === 0 || slot === slots[i - 1] + 1);
  if (contiguous && ordered.length > 2) return `${FULL_WEEKDAY[ordered[0]]} to ${FULL_WEEKDAY[ordered[ordered.length - 1]]}`;
  return ordered.map((d) => FULL_WEEKDAY[d]).join(', ');
};

export const longScheduleLabel = (d: Schedule): string => {
  const { picker } = RECURRENCE_REGISTRY[d.recurrence];
  const detail = picker ? detailOf(d) : d.recurrence === 'DAILY' ? longWeekdays(d.activeWeekdays) : null;
  return [kindLabelOf(d), detail, endNote(d)].filter(Boolean).join(' · ');
};

const SHORT_WEEKDAY: Record<number, string> = { 0: 'Su', 1: 'M', 2: 'Tu', 3: 'W', 4: 'Th', 5: 'F', 6: 'S' };

const shortWeekdays = (days: readonly number[] | null | undefined): string | null => {
  if (!days?.length || days.length === 7) return null;
  const slots = WEEK_ORDER.flatMap((d, slot) => (days.includes(d) ? [slot] : []));
  const names = slots.map((slot) => SHORT_WEEKDAY[WEEK_ORDER[slot]]);
  const contiguous = slots.every((slot, i) => i === 0 || slot === slots[i - 1] + 1);
  return contiguous && names.length > 2 ? `${names[0]}-${names[names.length - 1]}` : names.join(', ');
};

/** The shortest way to say when it runs, for cards: "Daily M-S", "Twice a week M, Th". */
export const compactScheduleLabel = (d: Schedule): string => {
  const { picker } = RECURRENCE_REGISTRY[d.recurrence];
  const picked = [...(d.occurrenceDays ?? [])].sort((a, b) => a - b);
  const detail = picker === 'monthDays' ? picked.map(ordinalDay).join(', ')
    : picker === 'weekdays' ? shortWeekdays(picked)
      : d.recurrence === 'DAILY' ? shortWeekdays(d.activeWeekdays) : null;
  return [kindLabelOf(d), detail, endNote(d)].filter(Boolean).join(' ');
};

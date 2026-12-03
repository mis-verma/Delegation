import { formatWeekdays, ordinalDay, weekdayShortName } from '../../../components';
import type { ChecklistDefinition } from '../../../api/checklistDefinitions';
import { RECURRENCE_REGISTRY, type PickerKind } from '../recurrenceRegistry';

const PICKED_FORMAT: Record<PickerKind, (n: number) => string> = {
  weekdays: weekdayShortName,
  monthDays: ordinalDay,
};

type Schedule = Pick<ChecklistDefinition, 'recurrence' | 'activeWeekdays' | 'occurrenceDays'> & { endDate?: string | null };

const detailOf = (d: Schedule): string | null => {
  const { picker } = RECURRENCE_REGISTRY[d.recurrence];
  if (picker) return [...(d.occurrenceDays ?? [])].sort((a, b) => a - b).map(PICKED_FORMAT[picker]).join(' & ') || null;
  return d.recurrence === 'DAILY' ? formatWeekdays(d.activeWeekdays) : null;
};

export const scheduleDetail = detailOf;

const endNote = (d: Schedule): string | null => {
  if (d.recurrence !== 'DAILY' || !d.endDate) return null;
  const day = new Date(d.endDate);
  return Number.isNaN(day.getTime()) ? null : `until ${day.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })}`;
};

export const scheduleLabel = (d: Schedule): string => [RECURRENCE_REGISTRY[d.recurrence].label, detailOf(d), endNote(d)].filter(Boolean).join(' · ');

const FULL_WEEKDAY: Record<number, string> = { 0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday' };
// Monday first, the order a working week reads in, so a run of days reads as "Monday to Saturday".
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

/** The schedule in full words: "Daily · Monday to Saturday". Used where there is room for it. */
export const longScheduleLabel = (d: Schedule): string => {
  const { label, picker } = RECURRENCE_REGISTRY[d.recurrence];
  const detail = picker ? detailOf(d) : d.recurrence === 'DAILY' ? longWeekdays(d.activeWeekdays) : null;
  return [label, detail, endNote(d)].filter(Boolean).join(' · ');
};

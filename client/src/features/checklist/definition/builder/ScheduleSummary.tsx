import { CalendarRange, Clock, Hourglass, Plane, Repeat, ShieldAlert, Store } from 'lucide-react';
import { formatWeekdays } from '../../../../components';
import type { ChecklistExhibitionReset, ChecklistRecurrence } from '../../../../api/checklistDefinitions';
import { formatDate, plural } from '../../checklistDisplay';
import { staysOpenFor } from '../../recurrenceRegistry';
import { criticalSentence } from './dueWindow';
import { rosterSentence, type ExhibitionDraft } from './exhibitionRange';
import { EXHIBITION_RESET_COPY } from './exhibitionReset';
import { SummaryLine } from './SummaryList';
import { canOfferLateWindow, isOvernightWindow, isTimedRecurrence } from './scheduleWindow';
import { clockLabel, dayWindowSentence, repeatSentence, windowSentence } from './scheduleSummary';

export interface ScheduleSummaryProps {
  storeIds: string[];
  /** Names the stores instead of only counting them. */
  storeNames?: string[];
  recurrence: ChecklistRecurrence;
  startDate: string;
  endDate: string;
  activeWeekdays: number[];
  occurrenceDays: number[];
  exhibitions: ExhibitionDraft[];
  exhibitionReset: ChecklistExhibitionReset;
  opensTime: string;
  cutoffTime: string;
  lateUntilTime: string;
  earlyDays: number;
  lateDays: number;
  staysOpen: boolean;
  isCritical: boolean;
  headGraceDays: number;
  includeOnLeave: boolean;
}

const dateLabel = (value: string) => formatDate(`${value}T00:00:00Z`);

/** The schedule in plain words. The Schedule and Review steps share it, so they always agree. */
export const ScheduleSummary = ({
  storeIds, storeNames, recurrence, startDate, endDate, activeWeekdays, occurrenceDays, exhibitions, exhibitionReset,
  opensTime, cutoffTime, lateUntilTime, earlyDays, lateDays, staysOpen, isCritical, headGraceDays, includeOnLeave,
}: ScheduleSummaryProps) => {
  const isDaily = recurrence === 'DAILY';
  const hasRoster = isDaily && exhibitions.length > 0;
  const showsLate = !hasRoster && !!lateUntilTime && canOfferLateWindow(recurrence, opensTime, cutoffTime);
  const dayWindow = dayWindowSentence(recurrence, earlyDays, lateDays, staysOpen);
  const openText = [
    hasRoster && EXHIBITION_RESET_COPY[exhibitionReset].window,
    isTimedRecurrence(recurrence) && windowSentence(opensTime, cutoffTime, isOvernightWindow(opensTime, cutoffTime)),
  ].find(Boolean);
  const storesText = [
    storeIds.length === 0 && 'No store picked yet',
    storeNames?.join(', '),
    `${plural(storeIds.length, 'store')}${storeIds.length > 1 ? ', each with its own checklist' : ''}`,
  ].find(Boolean);

  return (
    <ul className="flex flex-col gap-2">
      <SummaryLine icon={Repeat}>
        <span className="font-semibold text-text">
          {hasRoster ? EXHIBITION_RESET_COPY[exhibitionReset].repeats : repeatSentence(recurrence, startDate, formatWeekdays(activeWeekdays), occurrenceDays, staysOpen)}
        </span>
      </SummaryLine>
      {hasRoster && <SummaryLine icon={CalendarRange}>{rosterSentence(exhibitions, activeWeekdays)}</SummaryLine>}
      {isDaily && !hasRoster && startDate && (
        <SummaryLine icon={CalendarRange}>{endDate ? `${dateLabel(startDate)} to ${dateLabel(endDate)}` : `From ${dateLabel(startDate)}, until you pause it`}</SummaryLine>
      )}
      {openText && <SummaryLine icon={Clock}>{openText}</SummaryLine>}
      {showsLate && <SummaryLine icon={Hourglass}>Late until {clockLabel(lateUntilTime)}</SummaryLine>}
      {dayWindow && <SummaryLine icon={Hourglass}>{dayWindow}</SummaryLine>}
      {dayWindow && isCritical && !staysOpenFor(recurrence, staysOpen) && <SummaryLine icon={ShieldAlert}>{criticalSentence(headGraceDays)}</SummaryLine>}
      <SummaryLine icon={Store}>{storesText}</SummaryLine>
      {isDaily && includeOnLeave && <SummaryLine icon={Plane}>People on leave or travel fill it too</SummaryLine>}
    </ul>
  );
};

import { useId } from 'react';
import { TimePicker } from '../../../../components';
import { cn } from '@/lib/utils';
import { canOfferLateWindow, isOvernightWindow } from '../builder/scheduleWindow';
import { ScheduleNote } from '../builder/ScheduleNote';
import { clockLabel } from '../builder/scheduleSummary';
import { patchTimes, timesProblem, type ScheduleTimes } from './createImportModel';

interface TimeFieldsProps {
  times: ScheduleTimes;
  onChange: (times: ScheduleTimes) => void;
  /** Said in an empty Opens or Closes box. */
  emptyOpens?: string;
  emptyCloses?: string;
  disabled?: boolean;
}

/** Opens, Closes and, when the closing time allows one, Late until. One set of rules for a single checklist and for the whole batch. */
export const TimeFields = ({ times, onChange, emptyOpens = 'Start of day', emptyCloses = 'End of day', disabled }: TimeFieldsProps) => {
  const id = useId();
  const offerLate = canOfferLateWindow('DAILY', times.opensTime, times.cutoffTime);
  const problem = timesProblem(times);
  const fields = [
    { key: 'opensTime', label: 'Opens', empty: emptyOpens, show: true },
    { key: 'cutoffTime', label: 'Closes', empty: emptyCloses, show: true },
    { key: 'lateUntilTime', label: 'Late until', empty: 'No late window', show: offerLate },
  ] as const;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {fields.filter((f) => f.show).map((f) => (
          <div key={f.key} role="group" aria-labelledby={`${id}-${f.key}`} className={cn('flex flex-col gap-1.5', f.key === 'lateUntilTime' && 'col-span-2 sm:col-span-1')}>
            <span id={`${id}-${f.key}`} className="t-label">{f.label}</span>
            <TimePicker label={f.label} value={times[f.key]} onChange={(value) => onChange(patchTimes(times, { [f.key]: value }))} placeholder={f.empty} disabled={disabled} />
          </div>
        ))}
      </div>
      {problem && <ScheduleNote tone="danger">{problem}</ScheduleNote>}
      {!problem && isOvernightWindow(times.opensTime, times.cutoffTime) && <ScheduleNote>Closes at {clockLabel(times.cutoffTime)} the next morning.</ScheduleNote>}
    </div>
  );
};

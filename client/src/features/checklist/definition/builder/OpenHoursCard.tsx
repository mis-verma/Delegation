import { Clock, Moon, Sun, Sunrise, Sunset, type LucideIcon } from 'lucide-react';
import { DatePicker, Input, TimePicker, ToggleChip } from '../../../../components';
import { cn } from '@/lib/utils';
import { isTimedRecurrence, canOfferLateWindow, hasScheduleTimeMismatch, isOvernightWindow, lateWindowProblem } from './scheduleWindow';
import type { ChecklistRecurrence } from '../../../../api/checklistDefinitions';
import { BuilderField, BuilderSection } from './BuilderSection';
import { MAX_EARLY_LATE_DAYS, clampDays } from './dueWindow';
import { ScheduleNote } from './ScheduleNote';
import { clockLabel, startDateHint } from './scheduleSummary';
import { parseDateStr, toDateStr } from './scheduleDates';
import { WindowTimeline } from './WindowTimeline';

const QUICK_WINDOWS: { label: string; opens: string; closes: string; late: string; icon: LucideIcon }[] = [
  { label: 'All day', opens: '', closes: '', late: '', icon: Sun },
  { label: 'Morning', opens: '09:00', closes: '13:00', late: '', icon: Sunrise },
  { label: 'Store hours', opens: '09:30', closes: '18:30', late: '21:00', icon: Clock },
  { label: 'Evening', opens: '18:00', closes: '23:59', late: '', icon: Sunset },
  { label: 'Overnight', opens: '22:00', closes: '06:00', late: '', icon: Moon },
];

const startOfToday = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

interface OpenHoursCardProps {
  recurrence: ChecklistRecurrence;
  startDate: string;
  onStartDateChange: (value: string) => void;
  opensTime: string;
  onOpensTimeChange: (value: string) => void;
  cutoffTime: string;
  onCutoffTimeChange: (value: string) => void;
  lateUntilTime: string;
  onLateUntilTimeChange: (value: string) => void;
  earlyDays: number;
  onEarlyDaysChange: (value: number) => void;
  lateDays: number;
  onLateDaysChange: (value: number) => void;
  tone: string;
}

export const OpenHoursCard = ({
  recurrence, startDate, onStartDateChange, opensTime, onOpensTimeChange, cutoffTime, onCutoffTimeChange,
  lateUntilTime, onLateUntilTimeChange, earlyDays, onEarlyDaysChange, lateDays, onLateDaysChange, tone,
}: OpenHoursCardProps) => {
  const isOneTime = recurrence === 'ONE_TIME';
  const timed = isTimedRecurrence(recurrence);
  const offerLate = canOfferLateWindow(recurrence, opensTime, cutoffTime);
  const sameTime = hasScheduleTimeMismatch(opensTime, cutoffTime);
  const lateProblem = lateWindowProblem(recurrence, opensTime, cutoffTime, lateUntilTime);
  const problem = sameTime ? 'Opening and closing can’t be the same time.' : lateProblem;

  const lateNote = [
    offerLate && !!lateUntilTime && !lateProblem && `Filled after ${clockLabel(cutoffTime)}, it counts as late.`,
    offerLate && !lateUntilTime && 'Set “Late until” to let staff fill it after closing. It then counts as late.',
    isOvernightWindow(opensTime, cutoffTime) && `Closes at ${clockLabel(cutoffTime)} the next morning.`,
  ].find(Boolean);

  const dateField = (
    <BuilderField label={isOneTime ? 'Due date' : 'Start date'} hint={startDateHint(recurrence, startDate) || (isOneTime ? 'Pick the day it is due' : 'Pick the first day')}>
      <DatePicker
        value={parseDateStr(startDate)}
        onChange={(d) => onStartDateChange(d ? toDateStr(d) : '')}
        minDate={isOneTime ? startOfToday() : undefined}
        placeholder={isOneTime ? 'Pick the due date' : 'Pick a start date'}
        className="w-full"
        triggerClassName="w-full"
      />
    </BuilderField>
  );

  if (!timed) {
    return (
      <BuilderSection title="When it starts" icon={Clock} tone={tone}>
        <div className="grid grid-cols-2 items-start gap-3 @2xl/step:grid-cols-3">
          <div className="col-span-full @2xl/step:col-span-1">{dateField}</div>
          <Input
            id="schedule-early-days"
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_EARLY_LATE_DAYS}
            label="Days early"
            value={earlyDays}
            onChange={(e) => onEarlyDaysChange(clampDays(e.target.value))}
          />
          <Input
            id="schedule-late-days"
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_EARLY_LATE_DAYS}
            label="Days late"
            value={lateDays}
            onChange={(e) => onLateDaysChange(clampDays(e.target.value))}
          />
        </div>
      </BuilderSection>
    );
  }

  return (
    <BuilderSection title={isOneTime ? 'When it is due' : 'Start and open hours'} icon={Clock} tone={tone}>
      <div role="group" aria-label="Quick time windows" className="flex flex-wrap gap-2">
        {QUICK_WINDOWS.map((w) => {
          const wantedLate = recurrence === 'DAILY' ? w.late : '';
          const on = opensTime === w.opens && cutoffTime === w.closes && (lateUntilTime === wantedLate || (wantedLate === '' && !offerLate));
          return (
            <ToggleChip
              key={w.label}
              on={on}
              onClick={() => { onOpensTimeChange(w.opens); onCutoffTimeChange(w.closes); onLateUntilTimeChange(wantedLate); }}
            >
              <w.icon size={14} aria-hidden="true" />
              {w.label}
            </ToggleChip>
          );
        })}
      </div>

      <div className="grid grid-cols-1 items-start gap-3 @lg/step:grid-cols-2">
        {dateField}
        <div className={cn('grid grid-cols-2 gap-3 @max-xs/step:grid-cols-1', offerLate && '@lg/step:col-span-2 @lg/step:grid-cols-3')}>
          <BuilderField label="Opens">
            <TimePicker popover label="Opens" value={opensTime} onChange={onOpensTimeChange} placeholder="Any time" />
          </BuilderField>
          <BuilderField label="Closes">
            <TimePicker popover label="Closes" value={cutoffTime} onChange={onCutoffTimeChange} placeholder="Any time" />
          </BuilderField>
          {offerLate && (
            <div className="col-span-full @lg/step:col-span-1">
              <BuilderField label="Late until">
                <TimePicker popover label="Late until" value={lateUntilTime} onChange={onLateUntilTimeChange} placeholder="Not allowed" />
              </BuilderField>
            </div>
          )}
        </div>
      </div>

      {problem && <ScheduleNote tone="danger">{problem}</ScheduleNote>}
      {!sameTime && (
        <div className="hidden @lg/step:block">
          <WindowTimeline opensTime={opensTime} cutoffTime={cutoffTime} lateUntilTime={offerLate ? lateUntilTime : ''} />
        </div>
      )}
      {!problem && lateNote && <ScheduleNote>{lateNote}</ScheduleNote>}
    </BuilderSection>
  );
};

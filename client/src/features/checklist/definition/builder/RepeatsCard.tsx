import { Repeat } from 'lucide-react';
import { MonthDayPicker, SmoothShow, ToggleChip, WeekdayPicker } from '../../../../components';
import { RECURRENCE_ICON } from '../../recurrenceIcons';
import { PICKER_SIZE, RECURRENCE_ORDER, RECURRENCE_REGISTRY, canStayOpen } from '../../recurrenceRegistry';
import type { ChecklistRecurrence } from '../../../../api/checklistDefinitions';
import { BuilderField, BuilderSection } from './BuilderSection';
import { ChoiceTiles } from './ChoiceTile';
import { ScheduleNote } from './ScheduleNote';
import { pickLatest } from './pickLatest';
import { SettingSwitch } from './SettingRow';
import { useAuditBuilder } from './embeddedBuilder';
import { staysOpenHint, staysOpenLabel } from './dueWindow';


const OPTIONS = RECURRENCE_ORDER.map((value) => ({ value, label: RECURRENCE_REGISTRY[value].label, icon: RECURRENCE_ICON[value] }));

const WEEKDAY_PRESETS: { label: string; days: number[] }[] = [
  { label: 'Mon to Fri', days: [1, 2, 3, 4, 5] },
  { label: 'Mon to Sat', days: [1, 2, 3, 4, 5, 6] },
  { label: 'Fri to Mon', days: [5, 6, 0, 1] },
  { label: 'Every day', days: [0, 1, 2, 3, 4, 5, 6] },
];

const sameDays = (a: number[], b: number[]) => a.length === b.length && b.every((d) => a.includes(d));

interface RepeatsCardProps {
  recurrence: ChecklistRecurrence;
  onRecurrenceChange: (value: ChecklistRecurrence) => void;
  activeWeekdays: number[];
  onActiveWeekdaysChange: (days: number[]) => void;
  occurrenceDays: number[];
  onOccurrenceDaysChange: (days: number[]) => void;
  staysOpen: boolean;
  onStaysOpenChange: (value: boolean) => void;
  tone: string;
}

export const RepeatsCard = ({
  recurrence, onRecurrenceChange, activeWeekdays, onActiveWeekdaysChange, occurrenceDays, onOccurrenceDaysChange, staysOpen, onStaysOpenChange, tone,
}: RepeatsCardProps) => {
  const isAudit = useAuditBuilder();
  const { picker } = RECURRENCE_REGISTRY[recurrence];
  const left = PICKER_SIZE - occurrenceDays.length;
  const pickMore = left > 0 && `Pick ${left === PICKER_SIZE ? 'two' : 'one more'}`;

  return (
    <BuilderSection title="How often" icon={Repeat} tone={tone}>
      <ChoiceTiles label="How often it repeats" options={OPTIONS} value={recurrence} tone={tone} onChange={onRecurrenceChange} className="grid-cols-2 @max-xs/step:grid-cols-1 @2xl/step:grid-cols-4" />

      <SmoothShow show={recurrence === 'DAILY'} className="-mt-4">
        <div className="pt-4">
          <BuilderField label="Days it runs" hint="Each person’s weekly day off is skipped too.">
            <div className="flex flex-col gap-2">
              {/* The seven days below do the same job in one row, so a phone skips the shortcuts. */}
              <div role="group" aria-label="Quick day sets" className="hidden flex-wrap gap-2 @lg/step:flex">
                {WEEKDAY_PRESETS.map((preset) => (
                  <ToggleChip key={preset.label} on={sameDays(activeWeekdays, preset.days)} onClick={() => onActiveWeekdaysChange(preset.days)}>
                    {preset.label}
                  </ToggleChip>
                ))}
              </div>
              <WeekdayPicker value={activeWeekdays} onChange={onActiveWeekdaysChange} minSelected={1} aria-label="Days this checklist runs" />
            </div>
          </BuilderField>
        </div>
      </SmoothShow>

      <SmoothShow show={picker === 'weekdays'} className="-mt-4">
        <div className="pt-4">
          <BuilderField label="Which two days">
            {/* The picker itself allows more, so a third tap swaps out the oldest day instead of doing nothing. */}
            <WeekdayPicker value={occurrenceDays} onChange={(days) => onOccurrenceDaysChange(pickLatest(occurrenceDays, days, PICKER_SIZE))} aria-label="The two weekdays this checklist runs" />
            {pickMore && <ScheduleNote>{pickMore}.</ScheduleNote>}
          </BuilderField>
        </div>
      </SmoothShow>

      <SmoothShow show={picker === 'monthDays'} className="-mt-4">
        <div className="pt-4">
          <BuilderField label="Which two dates">
            <MonthDayPicker value={occurrenceDays} onChange={onOccurrenceDaysChange} maxSelected={PICKER_SIZE} aria-label="The two dates of the month this checklist runs" />
            {pickMore && <ScheduleNote>{pickMore}.</ScheduleNote>}
          </BuilderField>
        </div>
      </SmoothShow>

      <SmoothShow show={canStayOpen(recurrence)} className="-mt-4 flex flex-col">
        <div className="-mb-3 mt-1">
          <SettingSwitch
            id="schedule-stays-open"
            label={staysOpenLabel(isAudit)}
            hint={staysOpenHint(recurrence, staysOpen, isAudit)}
            checked={staysOpen}
            onChange={onStaysOpenChange}
          />
        </div>
      </SmoothShow>

      <SmoothShow show={recurrence === 'MONTHLY' && !staysOpen} className="-mt-4">
        <div className="pt-4">
          <BuilderField label="Due every month on">
            <div className="flex flex-col items-start gap-2">
              <ToggleChip on={occurrenceDays.length === 0} onClick={() => onOccurrenceDaysChange([])}>Last day of the month</ToggleChip>
              <MonthDayPicker value={occurrenceDays} onChange={onOccurrenceDaysChange} maxSelected={1} aria-label="The date it is due every month" />
            </div>
          </BuilderField>
        </div>
      </SmoothShow>
      {(picker === 'monthDays' || (recurrence === 'MONTHLY' && !staysOpen)) && occurrenceDays.some((d) => d > 28) && <ScheduleNote>Shorter months use their last day.</ScheduleNote>}
    </BuilderSection>
  );
};

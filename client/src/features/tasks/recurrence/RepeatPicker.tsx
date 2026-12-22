import { DatePicker, MonthDayPicker, Segmented, Switch, ToggleChip, WeekdayPicker } from '../../../components';
import { RepeatDates } from './RepeatDates';
import { RepeatPreview } from './RepeatPreview';
import { RepeatScope } from './RepeatScope';
import { dateKeyOf, dateOfKey, type OrdinalChoice, type RepeatDraft, type RepeatPattern, type RepeatResult } from './repeatDraft';

/** The top-level choice. Monthly splits again into by-date and by-weekday, so every label fits a 320px phone. */
type Cadence = 'WEEKLY' | 'MONTHLY' | 'SPECIFIC_DATES';

const CADENCE_OPTIONS = [
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'SPECIFIC_DATES', label: 'Pick dates' },
] as const;

const MONTHLY_OPTIONS = [
  { value: 'MONTHLY_DAYS', label: 'On a date' },
  { value: 'MONTHLY_WEEKDAY', label: 'On a weekday' },
] as const;

const cadenceOf = (pattern: RepeatPattern): Cadence =>
  pattern === 'WEEKLY' || pattern === 'SPECIFIC_DATES' ? pattern : 'MONTHLY';

const ORDINAL_OPTIONS = [
  { value: '1', label: '1st' },
  { value: '2', label: '2nd' },
  { value: '3', label: '3rd' },
  { value: '4', label: '4th' },
  { value: '-1', label: 'Last' },
] as const;

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** The weekday picker counts Sunday as 0; the rule uses ISO 7. */
const toPickerDay = (iso: number): number => iso % 7;
const fromPickerDay = (day: number): number => (day === 0 ? 7 : day);

const CALENDAR_PATTERNS: readonly RepeatPattern[] = ['WEEKLY', 'MONTHLY_DAYS', 'MONTHLY_WEEKDAY'];

type DateFieldProps = { label: string; value: string; onChange: (key: string) => void; minDate?: Date };

const DateField = ({ label, value, onChange, minDate }: DateFieldProps) => (
  <div className="flex min-w-0 flex-col gap-1.5">
    <span className="t-label">{label}</span>
    <DatePicker
      value={value ? dateOfKey(value) : null}
      onChange={(date) => onChange(date ? dateKeyOf(date) : '')}
      minDate={minDate}
      hideQuickPicks
      placeholder="Choose a day"
    />
  </div>
);

type RepeatPickerProps = {
  enabled: boolean;
  onEnabledChange: (on: boolean) => void;
  draft: RepeatDraft;
  onDraftChange: (next: RepeatDraft) => void;
  /** Memoised by the caller from the draft; the preview is keyed on it. */
  result: RepeatResult;
  /** The due moment chosen for the delegation. Its time of day applies to every occurrence. */
  dueDate?: string;
  disabled?: boolean;
};

export const RepeatPicker = ({ enabled, onEnabledChange, draft, onDraftChange, result, dueDate, disabled }: RepeatPickerProps) => {
  const update = (patch: Partial<RepeatDraft>) => onDraftChange({ ...draft, ...patch });
  const rule = 'rule' in result ? result.rule : null;
  const error = 'error' in result ? result.error : null;
  const todayKey = dateKeyOf(new Date());
  const isCalendar = CALENDAR_PATTERNS.includes(draft.pattern);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="task-repeat-switch" className="t-card font-display font-semibold text-text">
          Repeat this delegation
        </label>
        <Switch id="task-repeat-switch" checked={enabled} onChange={onEnabledChange} disabled={disabled} />
      </div>

      {enabled && (
        <div className="flex flex-col gap-4 border-t border-border/60 pt-4">
          <Segmented<Cadence>
            label="How often"
            value={cadenceOf(draft.pattern)}
            onChange={(cadence) =>
              update({ pattern: cadence === 'MONTHLY' ? (draft.pattern === 'MONTHLY_WEEKDAY' ? 'MONTHLY_WEEKDAY' : 'MONTHLY_DAYS') : cadence })
            }
            options={CADENCE_OPTIONS}
          />

          {cadenceOf(draft.pattern) === 'MONTHLY' && (
            <Segmented<RepeatPattern>
              label="Monthly on"
              value={draft.pattern}
              onChange={(pattern) => update({ pattern })}
              options={MONTHLY_OPTIONS}
            />
          )}

          {draft.pattern === 'WEEKLY' && (
            <WeekdayPicker
              aria-label="Days of the week"
              value={draft.weekdays.map(toPickerDay)}
              onChange={(days) => update({ weekdays: days.map(fromPickerDay) })}
              minSelected={1}
              disabled={disabled}
            />
          )}

          {draft.pattern === 'MONTHLY_DAYS' && (
            <div className="flex flex-col gap-3">
              <MonthDayPicker
                aria-label="Days of the month"
                value={draft.monthDays}
                onChange={(monthDays) => update({ monthDays })}
                maxSelected={31}
                disabled={disabled}
              />
              <ToggleChip on={draft.lastDay} disabled={disabled} onClick={() => update({ lastDay: !draft.lastDay })} className="self-start">
                Last day of the month
              </ToggleChip>
            </div>
          )}

          {draft.pattern === 'MONTHLY_WEEKDAY' && (
            <div className="flex flex-col gap-3">
              <Segmented<string>
                label="Which one in the month"
                value={String(draft.ordinal)}
                onChange={(value) => update({ ordinal: Number(value) as OrdinalChoice })}
                options={ORDINAL_OPTIONS}
              />
              <div role="group" aria-label="Day of the week" className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                {WEEKDAY_LABELS.map((label, index) => (
                  <ToggleChip
                    key={label}
                    on={draft.weekday === index + 1}
                    disabled={disabled}
                    onClick={() => update({ weekday: index + 1 })}
                    className="justify-center px-0"
                  >
                    {label}
                  </ToggleChip>
                ))}
              </div>
            </div>
          )}

          {draft.pattern === 'SPECIFIC_DATES' && (
            <RepeatDates dates={draft.dates} onChange={(dates) => update({ dates })} minDate={dateOfKey(todayKey)} disabled={disabled} />
          )}

          {isCalendar && (
            <>
              <RepeatScope draft={draft} onChange={update} disabled={disabled} />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <DateField label="First day" value={draft.startDate} onChange={(startDate) => update({ startDate })} minDate={dateOfKey(todayKey)} />
                <DateField
                  label="Last day"
                  value={draft.endDate}
                  onChange={(endDate) => update({ endDate })}
                  minDate={draft.startDate ? dateOfKey(draft.startDate) : undefined}
                />
              </div>
            </>
          )}

          {error && (
            <p role="alert" className="t-meta font-display text-danger">
              {error}
            </p>
          )}
          {rule && <RepeatPreview rule={rule} dueDate={dueDate} />}
        </div>
      )}
    </div>
  );
};

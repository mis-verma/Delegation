import { useState } from 'react';
import { Input } from '../../../../components';
import { MAX_EARLY_LATE_DAYS, clampDays } from './dueWindow';

interface DayCountInputProps {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export const DayCountInput = ({ id, label, value, onChange, disabled }: DayCountInputProps) => {
  // The box may stay empty while someone types; it goes back to the saved number when they leave it.
  const [cleared, setCleared] = useState(false);
  return (
    <Input
      id={id}
      label={label}
      type="number"
      inputMode="numeric"
      min={0}
      max={MAX_EARLY_LATE_DAYS}
      className="tabular-nums"
      suffix={<span className="t-meta text-text-muted">days</span>}
      disabled={disabled}
      // A string on purpose: given a number, React sees "05" as equal to 5 and leaves the extra zero in the box.
      value={cleared ? '' : String(value)}
      onChange={(e) => { setCleared(e.target.value === ''); onChange(clampDays(e.target.value)); }}
      onBlur={() => setCleared(false)}
    />
  );
};

interface DayWindowFieldsProps {
  idPrefix: string;
  earlyDays: number;
  onEarlyDaysChange: (value: number) => void;
  lateDays: number;
  onLateDaysChange: (value: number) => void;
  disabled?: boolean;
}

/** The two day counts of a weekly or longer checklist. The builder and bulk create share them. */
export const DayWindowFields = ({ idPrefix, earlyDays, onEarlyDaysChange, lateDays, onLateDaysChange, disabled }: DayWindowFieldsProps) => (
  <>
    <DayCountInput id={`${idPrefix}-early`} label="Shows early" value={earlyDays} onChange={onEarlyDaysChange} disabled={disabled} />
    <DayCountInput id={`${idPrefix}-late`} label="Can finish late" value={lateDays} onChange={onLateDaysChange} disabled={disabled} />
  </>
);

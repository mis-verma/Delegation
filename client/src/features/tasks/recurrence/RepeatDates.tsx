import { X } from 'lucide-react';
import { DatePicker, ToggleChip } from '../../../components';
import { dateKeyOf, formatDayKey } from './repeatDraft';

type RepeatDatesProps = {
  dates: string[];
  onChange: (dates: string[]) => void;
  minDate: Date;
  disabled?: boolean;
};

/** Exact days picked one by one. Each chip removes its day when tapped. */
export const RepeatDates = ({ dates, onChange, minDate, disabled }: RepeatDatesProps) => {
  const add = (date: Date | null) => {
    if (!date) return;
    const key = dateKeyOf(date);
    if (dates.includes(key)) return;
    onChange([...dates, key].sort());
  };

  return (
    <div className="flex flex-col gap-3">
      <DatePicker
        value={null}
        onChange={add}
        minDate={minDate}
        hideQuickPicks
        placeholder="Add a date"
        disabled={disabled}
      />
      {dates.length > 0 ? (
        <ul aria-label="Chosen dates" className="flex flex-wrap gap-1.5">
          {dates.map((key) => (
            <li key={key}>
              <ToggleChip on disabled={disabled} onClick={() => onChange(dates.filter((item) => item !== key))}>
                {formatDayKey(key)}
                <X size={14} aria-hidden />
                <span className="sr-only">, remove</span>
              </ToggleChip>
            </li>
          ))}
        </ul>
      ) : (
        <p className="t-meta font-display text-text-muted">No dates yet. Add the days this should fall on.</p>
      )}
    </div>
  );
};

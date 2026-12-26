import { useMemo } from 'react';
import { Repeat } from 'lucide-react';
import { ToggleChip, type DateRangeValue } from '../../../components';

const dayAt = (addDays: number) => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + addDays);
};

const OPTIONS = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: 'In 3 days', days: 3 },
  { label: 'Next week', days: 7 },
];

interface TaskQuickDueProps {
  value: DateRangeValue;
  onChange: (v: DateRangeValue) => void;
  /** The Repeat chip sits in the same row, so repeating is one tap away from the due day. */
  repeat?: { on: boolean; onToggle: () => void };
}

export const TaskQuickDue = ({ value, onChange, repeat }: TaskQuickDueProps) => {
  const options = useMemo(() => OPTIONS.map((o) => ({ label: o.label, date: dayAt(o.days) })), []);

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick due days">
      {options.map(({ label, date }) => (
        <ToggleChip
          key={label}
          on={!!value.to && value.to.toDateString() === date.toDateString()}
          onClick={() => onChange({ from: value.from && value.from > date ? null : value.from, to: date })}
        >
          {label}
        </ToggleChip>
      ))}
      {repeat && (
        <ToggleChip on={repeat.on} onClick={repeat.onToggle}>
          <Repeat className="size-4" aria-hidden />
          Repeat
        </ToggleChip>
      )}
    </div>
  );
};

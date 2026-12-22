import { useMemo } from 'react';
import { Repeat } from 'lucide-react';
import type { DateRangeValue } from '../../../components';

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
  const chipClass = (selected: boolean) =>
    `h-8 pointer-coarse:h-11 px-3 rounded-full border text-sm transition-colors duration-150 ease-out cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent] inline-flex items-center gap-1.5 ${
      selected
        ? 'border-border-hover bg-surface-hover text-text font-bold'
        : 'border-border/60 bg-surface text-text-secondary font-semibold hover:border-border-hover'
    }`;

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick due days">
      {options.map(({ label, date }) => {
        const selected = !!value.to && value.to.toDateString() === date.toDateString();
        return (
          <button
            key={label}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange({ from: value.from && value.from > date ? null : value.from, to: date })}
            className={`h-8 pointer-coarse:h-11 px-3 rounded-full border text-sm transition-colors duration-150 ease-out cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent] ${
              selected
                ? 'border-border-hover bg-surface-hover text-text font-bold'
                : 'border-border/60 bg-surface text-text-secondary font-semibold hover:border-border-hover'
            }`}
          >
            {label}
          </button>
        );
      })}
      {repeat && (
        <button type="button" aria-pressed={repeat.on} onClick={repeat.onToggle} className={chipClass(repeat.on)}>
          <Repeat size={14} aria-hidden />
          Repeat
        </button>
      )}
    </div>
  );
};

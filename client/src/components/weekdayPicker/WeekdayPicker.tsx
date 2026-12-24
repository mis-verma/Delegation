import { cn } from '@/lib/utils';

const DAYS = [
  { value: 1, short: 'Mon', letter: 'Mo' },
  { value: 2, short: 'Tue', letter: 'Tu' },
  { value: 3, short: 'Wed', letter: 'We' },
  { value: 4, short: 'Thu', letter: 'Th' },
  { value: 5, short: 'Fri', letter: 'Fr' },
  { value: 6, short: 'Sat', letter: 'Sa' },
  { value: 0, short: 'Sun', letter: 'Su' },
] as const;

const DAY_NAME: Record<number, string> = { 0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday' };

// eslint-disable-next-line react-refresh/only-export-components
export const weekdayShortName = (day: number) => DAYS.find((d) => d.value === day)?.short ?? '';

// eslint-disable-next-line react-refresh/only-export-components
export const formatWeekdays = (days: number[] | null | undefined): string => {
  if (!days || days.length === 7) return 'Every day';
  if (!days.length) return 'No days';
  const ordered = DAYS.filter((d) => days.includes(d.value));
  const idx = ordered.map((d) => DAYS.findIndex((x) => x.value === d.value));
  const contiguous = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  if (contiguous && ordered.length > 2) return `${ordered[0].short} – ${ordered[ordered.length - 1].short}`;
  return ordered.map((d) => d.short).join(', ');
};

const PICKED_TONE = {
  on: 'border-transparent bg-primary-700 text-white dark:bg-primary-500',
  off: 'border-transparent bg-warning text-white dark:text-on-vivid',
} as const;

interface WeekdayPickerProps {
  value: number[];
  onChange: (days: number[]) => void;
  tone?: 'on' | 'off';
  minSelected?: number;
  maxSelected?: number;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

export const WeekdayPicker = ({
  value,
  onChange,
  tone = 'on',
  minSelected = 0,
  maxSelected = 7,
  disabled,
  className,
  'aria-label': ariaLabel,
}: WeekdayPickerProps) => {
  const toggle = (day: number) => {
    const on = value.includes(day);
    if (on && value.length <= minSelected) return;
    if (!on && value.length >= maxSelected) return;
    onChange(on ? value.filter((d) => d !== day) : [...value, day].sort());
  };

  const picker = (
    <div role="group" aria-label={ariaLabel} className={cn('grid w-full max-w-md grid-cols-7 gap-1.5', className)}>
      {DAYS.map((d) => {
        const selected = value.includes(d.value);
        return (
          <button
            key={d.value}
            type="button"
            aria-pressed={selected}
            aria-label={DAY_NAME[d.value]}
            title={DAY_NAME[d.value]}
            disabled={disabled}
            onClick={() => toggle(d.value)}
            className={cn(
              'flex min-h-11 min-w-0 items-center justify-center rounded-lg border t-meta font-display font-semibold transition-[color,background-color,border-color,scale] duration-150 ease-out cursor-pointer select-none sm:min-h-10',
              'outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50',
              selected ? PICKED_TONE[tone] : 'border-border bg-surface text-text-secondary hover:border-border-hover hover:text-text',
            )}
          >
            <span className="sm:hidden">{d.letter}</span>
            <span className="hidden sm:inline">{d.short}</span>
          </button>
        );
      })}
    </div>
  );

  if (tone !== 'off') return picker;
  // Days off: say which days are picked, and that more than one can be, so a tapped day never reads as a single choice.
  return (
    <div className="flex w-full max-w-md flex-col gap-1.5">
      {picker}
      <p className="t-meta font-display text-text-muted" aria-live="polite">
        {value.length ? <>Off on <span className="font-semibold text-text">{formatWeekdays(value)}</span>. Tap a day to add or remove it.</> : 'Tap each day off. You can pick more than one.'}
      </p>
    </div>
  );
};

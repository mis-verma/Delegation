import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatClock } from './calendarCore';

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const FIVE_MINUTES = 5 * 60_000;

const KEY =
  'flex h-11 short:h-10 items-center justify-center rounded-lg text-sm font-medium tabular-nums cursor-pointer outline-none transition-[color,background-color,scale] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-40 [-webkit-tap-highlight-color:transparent]';
const KEY_ON = 'bg-primary-800 text-white dark:bg-primary-600';
const KEY_OFF = 'bg-surface-hover/70 text-text active:bg-surface-active active:scale-[0.97]';

interface TimePadProps {
  value: Date | null;
  onChange: (next: Date) => void;
  minAt?: Date | null;
  /** The day a time belongs to while nothing is picked yet. */
  fallbackDay?: Date;
}

/** Tap-only time entry for small screens: every hour and five-minute step is one tap, with no dial to drag. */
export const TimePad = ({ value, onChange, minAt, fallbackDay }: TimePadProps) => {
  const at = (hour: number, minute: number) => {
    const next = new Date(value ?? fallbackDay ?? new Date());
    next.setHours(hour, minute, 0, 0);
    return next;
  };
  const tooEarly = (d: Date) => !!minAt && d.getTime() < minAt.getTime();
  const pick = (next: Date) => {
    // The hour still has time left but the kept minutes have passed: move to the next free five minutes.
    onChange(minAt && tooEarly(next) ? new Date(Math.ceil(minAt.getTime() / FIVE_MINUTES) * FIVE_MINUTES) : next);
  };

  const hour = value?.getHours() ?? 9;
  const minute = value?.getMinutes() ?? 0;
  const half = hour >= 12 ? 12 : 0;

  return (
    <div className="flex w-full flex-col gap-3" role="group" aria-label="Choose a time">
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="AM or PM">
        {([['AM', 0], ['PM', 12]] as const).map(([name, offset]) => (
          <button
            key={name}
            type="button"
            disabled={tooEarly(at(offset + 11, 59))}
            aria-pressed={!!value && half === offset}
            onClick={() => pick(at((hour % 12) + offset, minute))}
            className={cn(KEY, value && half === offset ? KEY_ON : KEY_OFF)}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="t-label">Hour</span>
        <div className="grid grid-cols-6 gap-1.5">
          {HOURS.map((h) => {
            const h24 = (h % 12) + half;
            const on = !!value && hour === h24;
            return (
              <button key={h} type="button" disabled={tooEarly(at(h24, 59))} aria-pressed={on} aria-label={`${h} o'clock`} onClick={() => pick(at(h24, minute))} className={cn(KEY, on ? KEY_ON : KEY_OFF)}>
                {h}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="t-label">Minutes</span>
          <div className="flex items-center gap-1.5">
            <button type="button" disabled={tooEarly(at(hour, minute - 1))} onClick={() => pick(at(hour, minute - 1))} aria-label="One minute earlier" className={cn(KEY, KEY_OFF, 'relative h-8 short:h-8 w-11 after:absolute after:-inset-y-1.5 after:inset-x-0')}>
              <Minus size={16} aria-hidden />
            </button>
            <span className="min-w-16 text-center text-sm font-semibold tabular-nums text-text" aria-live="polite">{value ? formatClock(value) : '--'}</span>
            <button type="button" onClick={() => pick(at(hour, minute + 1))} aria-label="One minute later" className={cn(KEY, KEY_OFF, 'relative h-8 short:h-8 w-11 after:absolute after:-inset-y-1.5 after:inset-x-0')}>
              <Plus size={16} aria-hidden />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {MINUTES.map((m) => {
            const on = !!value && minute === m;
            return (
              <button key={m} type="button" disabled={tooEarly(at(hour, m))} aria-pressed={on} aria-label={`${m} minutes`} onClick={() => pick(at(hour, m))} className={cn(KEY, on ? KEY_ON : KEY_OFF)}>
                {String(m).padStart(2, '0')}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

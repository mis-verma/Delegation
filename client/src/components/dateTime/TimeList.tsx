import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatClock, withClock } from './calendarCore';
import { parseTimeText } from './timeText';

const STEP_MINUTES = 30;
const DAY_MINUTES = 24 * 60;
const LAST_MINUTE = DAY_MINUTES - 1;

const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

export interface TimeListProps {
  value: Date | null;
  onChange: (next: Date) => void;
  /** Times before this moment are left out. */
  minAt?: Date | null;
  /** The day a time belongs to while nothing is picked yet. */
  fallbackDay?: Date;
  className?: string;
}

/** Every half hour in one scrolling list, with a box above it for any other minute. */
export const TimeList = ({ value, onChange, minAt, fallbackDay, className }: TimeListProps) => {
  const errorId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const day = value ?? fallbackDay ?? new Date();
  const at = (total: number) => withClock(day, Math.floor(total / 60), total % 60);
  const current = value ? minutesOf(value) : null;
  const dayKey = day.toDateString();
  const earliest = minAt?.getTime() ?? null;

  const times = useMemo(() => {
    const steps = Array.from({ length: DAY_MINUTES / STEP_MINUTES }, (_, i) => i * STEP_MINUTES);
    const all = new Set([...steps, LAST_MINUTE, ...(current === null ? [] : [current])]);
    const base = new Date(dayKey);
    return [...all]
      .sort((a, b) => a - b)
      .filter((total) => earliest === null || total === current || withClock(base, Math.floor(total / 60), total % 60).getTime() >= earliest);
  }, [current, dayKey, earliest]);

  // Opens on the picked time (or the working day), then glides whenever the time changes.
  const settled = useRef(false);
  useLayoutEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(current === null ? '[data-minutes="540"]' : `[data-minutes="${current}"]`);
    if (!list || !row) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollTo({ top: row.offsetTop - (list.clientHeight - row.offsetHeight) / 2, behavior: settled.current && !calm ? 'smooth' : 'instant' });
    settled.current = true;
  }, [current, dayKey]);

  const pick = (total: number) => {
    setTyped(null);
    setError(null);
    if (total !== current) onChange(at(total));
  };

  const commitTyped = () => {
    if (typed === null) return;
    if (!typed.trim()) { setTyped(null); setError(null); return; }
    const time = parseTimeText(typed);
    if (!time) { setError('Try 6:45 PM'); return; }
    const total = time.hour * 60 + time.minute;
    if (earliest !== null && at(total).getTime() < earliest) { setError('Already passed'); return; }
    pick(total);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); commitTyped(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const from = current ?? 9 * 60;
    const next = e.key === 'ArrowDown' ? times.find((t) => t > from) : times.findLast((t) => t < from);
    if (next !== undefined) pick(next);
  };

  return (
    <div className={cn('flex min-h-0 flex-col gap-2', className)}>
      <div className="relative">
        <Clock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          aria-label="Type a time"
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          placeholder="Type a time"
          value={typed ?? (value ? formatClock(value) : '')}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => { setTyped(e.target.value); setError(null); }}
          onBlur={commitTyped}
          onKeyDown={onKeyDown}
          className={cn('field-box pl-9 pr-2 tabular-nums', error && 'border-danger')}
        />
      </div>
      {error && <p id={errorId} role="alert" className="t-meta font-medium text-danger">{error}</p>}
      {/* The list takes whatever height the calendar beside it has, so it never stretches the popup. */}
      <div className="relative min-h-44 flex-1">
        <div ref={listRef} role="listbox" aria-label="Times" className="absolute inset-0 flex flex-col gap-0.5 overflow-y-auto overscroll-contain custom-scrollbar">
          {times.map((total) => {
            const on = total === current;
            return (
              <button
                key={total}
                type="button"
                role="option"
                aria-selected={on}
                data-minutes={total}
                tabIndex={on ? 0 : -1}
                onClick={() => pick(total)}
                className={cn(
                  'flex h-9 shrink-0 items-center justify-center rounded-lg text-sm font-display font-medium tabular-nums cursor-pointer outline-none transition-colors duration-150 pointer-coarse:h-11 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/50 [-webkit-tap-highlight-color:transparent]',
                  on ? 'bg-primary-800 font-semibold text-white dark:bg-primary-600' : 'text-text-secondary hover:bg-surface-hover hover:text-text',
                )}
              >
                {formatClock(at(total))}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

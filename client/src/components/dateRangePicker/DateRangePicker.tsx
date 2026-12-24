import { useEffect, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CalendarGrid, type DayState } from '../dateTime/CalendarGrid';
import { PickerShell } from '../dateTime/PickerShell';
import { MONTH_LABELS, addDays, formatDay, isSameDay, startOfDay } from '../dateTime/calendarCore';

export interface DateRangeValue {
  from: Date | null;
  to: Date | null;
}

interface DateRangePickerProps {
  value: DateRangeValue;
  onChange: (range: DateRangeValue) => void;
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  disabled?: boolean;
  placeholderIsValue?: boolean;
  hidePresets?: boolean;
  /** The earliest day that can be picked. Set it when planning ahead: the quick choices then look ahead instead of back. */
  minDate?: Date;
  /** The longest range, in days counting both ends, that can be picked. */
  maxSpanDays?: number;
}

interface Preset {
  label: string;
  from: Date;
  to: Date;
}

/** Long enough to see the finished range before the popup closes. */
const CLOSE_DELAY_MS = 260;

const compactSpan = (from: Date, to: Date): string => {
  const dm = (d: Date) => `${d.getDate()} ${MONTH_LABELS[d.getMonth()].slice(0, 3)}`;
  if (isSameDay(from, to)) return dm(to);
  const sameYear = from.getFullYear() === to.getFullYear();
  if (sameYear && from.getMonth() === to.getMonth()) return `${from.getDate()} to ${dm(to)}`;
  if (sameYear) return `${dm(from)} to ${dm(to)}`;
  return `${dm(from)} ${from.getFullYear()} to ${dm(to)} ${to.getFullYear()}`;
};

const rangeLabel = ({ from, to }: DateRangeValue): string | null => {
  if (from && to) return compactSpan(from, to);
  const only = from ?? to;
  return only ? formatDay(only) : null;
};

const daysIn = (preset: Preset) => Math.round((preset.to.getTime() - preset.from.getTime()) / 86_400_000) + 1;

const presetsFor = (today: Date, ahead: boolean): Preset[] => ahead
  ? [
      { label: 'Today', from: today, to: today },
      { label: 'Tomorrow', from: addDays(today, 1), to: addDays(today, 1) },
      { label: 'Next 7 days', from: today, to: addDays(today, 6) },
      { label: 'This month', from: today, to: new Date(today.getFullYear(), today.getMonth() + 1, 0) },
    ]
  : [
      { label: 'Today', from: today, to: today },
      { label: 'Yesterday', from: addDays(today, -1), to: addDays(today, -1) },
      { label: 'Last 7 days', from: addDays(today, -6), to: today },
      { label: 'Last 30 days', from: addDays(today, -29), to: today },
      { label: 'Last month', from: new Date(today.getFullYear(), today.getMonth() - 1, 1), to: new Date(today.getFullYear(), today.getMonth(), 0) },
      { label: 'This quarter', from: new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1), to: today },
    ];

export function DateRangePicker({
  value,
  onChange,
  placeholder = 'Select date range',
  className,
  triggerClassName,
  disabled = false,
  placeholderIsValue = false,
  hidePresets = false,
  minDate,
  maxSpanDays,
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRangeValue>(value);
  const [viewMonth, setViewMonth] = useState(() => startOfDay(value.from ?? value.to ?? new Date()));
  const [hoverDate, setHoverDate] = useState<Date | null>(null);
  const [today, setToday] = useState(() => startOfDay(new Date()));

  const closeTimer = useRef<number | undefined>(undefined);
  const cancelClose = () => window.clearTimeout(closeTimer.current);
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const changeOpen = (next: boolean) => {
    if (disabled) return;
    cancelClose();
    if (next) {
      setDraft(value);
      setViewMonth(startOfDay(value.from ?? value.to ?? new Date()));
      setHoverDate(null);
      setToday(startOfDay(new Date()));
    }
    setOpen(next);
  };

  const finish = (range: DateRangeValue) => {
    setDraft(range);
    onChange(range);
    cancelClose();
    closeTimer.current = window.setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
  };

  const pickingEnd = !!draft.from && !draft.to;

  const selectDay = (day: Date) => {
    if (!draft.from || draft.to) {
      cancelClose();
      setDraft({ from: startOfDay(day), to: null });
      return;
    }
    const first = startOfDay(draft.from);
    finish(day < first ? { from: startOfDay(day), to: first } : { from: first, to: startOfDay(day) });
  };

  const previewTo = pickingEnd ? hoverDate : draft.to;
  const getDayState = (day: Date): DayState => {
    const anchor = pickingEnd && maxSpanDays && draft.from ? startOfDay(draft.from) : null;
    const tooFar = !!anchor && !!maxSpanDays && (day > addDays(anchor, maxSpanDays - 1) || day < addDays(anchor, 1 - maxSpanDays));
    const isFrom = isSameDay(day, draft.from);
    const isTo = isSameDay(day, draft.to);
    const solid = isFrom || isTo;
    const hasSpan = !!draft.from && !!previewTo && !isSameDay(draft.from, previewTo);
    let inRange = false;
    if (draft.from && previewTo && !solid) {
      const [low, high] = draft.from <= previewTo ? [draft.from, previewTo] : [previewTo, draft.from];
      inRange = day >= startOfDay(low) && day <= startOfDay(high);
    }
    return {
      disabled: (!!minDate && day < startOfDay(minDate)) || tooFar,
      solid,
      inRange,
      roundLeft: !inRange && !(solid && hasSpan && isTo && !isFrom),
      roundRight: !inRange && !(solid && hasSpan && isFrom && !isTo),
    };
  };

  const presets = presetsFor(today, !!minDate).filter((preset) => !maxSpanDays || daysIn(preset) <= maxSpanDays);
  const label = rangeLabel(value);
  const hint = pickingEnd
    ? maxSpanDays ? `Now pick the last day, up to ${maxSpanDays} days` : 'Now pick the last day'
    : draft.from ? 'Range set' : 'Pick the first day';
  const slots = [
    { label: 'Start', date: draft.from, active: !pickingEnd },
    { label: 'End', date: draft.to, active: pickingEnd },
  ];

  return (
    <PickerShell
      open={open}
      onOpenChange={changeOpen}
      wrapperClassName={className}
      title="Pick dates"
      trigger={
        <button
          type="button"
          disabled={disabled}
          className={cn('field-box flex items-center gap-2 text-left cursor-pointer', label && !disabled && 'pr-10 pointer-coarse:pr-12', triggerClassName)}
        >
          <CalendarIcon size={16} className="shrink-0 text-text-muted" aria-hidden />
          <span className={cn('min-w-0 line-clamp-2 leading-snug', label || placeholderIsValue ? 'text-text' : 'text-text-light font-normal')}>{label ?? placeholder}</span>
        </button>
      }
      triggerAside={label && !disabled && (
        <button
          type="button"
          aria-label="Clear date range"
          className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-text-muted transition-colors duration-150 cursor-pointer outline-none hover:bg-surface-hover hover:text-danger focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:after:absolute pointer-coarse:after:-inset-2"
          onClick={(e) => {
            e.stopPropagation();
            setDraft({ from: null, to: null });
            onChange({ from: null, to: null });
          }}
        >
          <X size={16} />
        </button>
      )}
    >
      <div className="flex w-full min-w-0 flex-col gap-3 sm:w-[19.5rem]">
        {!hidePresets && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick choices">
            {presets.map((preset) => {
              const active = isSameDay(preset.from, value.from) && isSameDay(preset.to, value.to);
              return (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { finish({ from: preset.from, to: preset.to }); setViewMonth(preset.to); }}
                  className={cn(
                    'h-8 flex-auto whitespace-nowrap rounded-lg border px-2 t-meta font-display font-semibold cursor-pointer outline-none transition-[color,background-color,border-color,scale] duration-150 ease-out active:scale-[0.97] pointer-coarse:h-11 focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent]',
                    active ? 'border-transparent bg-primary-800 text-white dark:bg-primary-600' : 'border-border bg-surface text-text-secondary hover:border-border-hover hover:text-text',
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {slots.map((slot, i) => (
            <div key={slot.label} className="contents">
              {i === 1 && <ChevronRight size={16} className="text-text-light" aria-hidden />}
              <div className={cn('flex flex-col gap-0.5 rounded-lg border px-3 py-1.5 transition-colors duration-150', slot.active ? 'border-primary-500/60 bg-primary-500/10' : 'border-border bg-surface')}>
                <span className="t-meta font-display font-medium leading-none text-text-muted">{slot.label}</span>
                <span className={cn('text-sm font-display font-medium leading-tight', slot.date ? 'text-text' : 'text-text-light')}>{slot.date ? formatDay(slot.date) : 'Not set'}</span>
              </div>
            </div>
          ))}
        </div>

        <CalendarGrid month={viewMonth} onMonthChange={setViewMonth} getDayState={getDayState} onSelect={selectDay} onHover={setHoverDate} today={today} minDate={minDate} />
        <p className="t-meta font-display text-text-muted" role="status">{hint}</p>
      </div>
    </PickerShell>
  );
}

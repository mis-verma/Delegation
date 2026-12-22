import { useEffect, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronRight, Clock, X } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Button } from '../button';
import { CalendarGrid, type DayState } from '../dateTime/CalendarGrid';
import { PickerShell } from '../dateTime/PickerShell';
import { ClockPicker } from '../dateTime/ClockPicker';
import {
  DEFAULT_DUE_HOUR, DEFAULT_START_HOUR, addDays, formatClock, formatDay, isSameDay, roundUpToQuarter, startOfDay, withClock, PICKER_SHEET_QUERY, SIDEWAYS_COLUMNS,
} from '../dateTime/calendarCore';
import { useMediaQuery } from '../../lib/useMediaQuery';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface DateRangeValue {
  from: Date | null;
  to: Date | null;
}

interface DateRangePickerProps {
  value: DateRangeValue;
  onChange: (range: DateRangeValue) => void;
  showTime?: boolean;
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  disabled?: boolean;
  placeholderIsValue?: boolean;
  endTimeOnly?: boolean;
  dueOnly?: boolean;
  hidePresets?: boolean;
  /** Quick choices that look back (Yesterday, Last 7 days, Last month) for reports and clean-ups, not ahead. */
  pastPresets?: boolean;
  minDate?: Date;
  /** The longest range, in days counting both ends, that can be picked. */
  maxSpanDays?: number;
  tiles?: boolean;
  invalid?: boolean;
}

const isEndOfDay = (d: Date) => (d.getHours() === 0 && d.getMinutes() === 0) || (d.getHours() === 23 && d.getMinutes() === 59);
const endClock = (d: Date) => (isEndOfDay(d) ? 'End of day' : formatClock(d));

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const compactSpan = (from: Date, to: Date): string => {
  const dm = (d: Date) => `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`;
  if (isSameDay(from, to)) return dm(to);
  const sameYear = from.getFullYear() === to.getFullYear();
  if (sameYear && from.getMonth() === to.getMonth()) return `${from.getDate()} to ${dm(to)}`;
  if (sameYear) return `${dm(from)} to ${dm(to)}`;
  return `${dm(from)} ${from.getFullYear()} to ${dm(to)} ${to.getFullYear()}`;
};

const laterOf =(a: Date | null | undefined, b: Date | null | undefined) => {
  if (a && b) return a.getTime() >= b.getTime() ? a : b;
  return a ?? b ?? null;
};

export function DateRangePicker({
  value,
  onChange,
  showTime = false,
  placeholder = 'Select date range',
  className = '',
  triggerClassName = '',
  disabled = false,
  placeholderIsValue = false,
  endTimeOnly = false,
  dueOnly = false,
  hidePresets = false,
  pastPresets = false,
  minDate,
  maxSpanDays,
  tiles = false,
  invalid = false,
}: DateRangePickerProps) {
  const isPhone = useMediaQuery('(max-width: 639px)');
  const sheet = useMediaQuery(PICKER_SHEET_QUERY);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRangeValue>(value);
  const [viewMonth, setViewMonth] = useState(() => startOfDay(value.from ?? value.to ?? new Date()));
  const [hoverDate, setHoverDate] = useState<Date | null>(null);
  const [today, setToday] = useState(() => startOfDay(new Date()));
  const [tab, setTab] = useState<'date' | 'time'>('date');
  const slotMode = tiles && showTime && !dueOnly && !endTimeOnly;
  const [clockFor, setClockFor] = useState<'from' | 'to'>(endTimeOnly || dueOnly ? 'to' : 'from');
  const [active, setActive] = useState<'from' | 'to'>(value.from ? 'to' : 'from');
  const closeTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
  }, []);

  const cancelClose = () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const closeSoon = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => { closeTimer.current = null; setOpen(false); }, 260);
  };

  const handleOpenChange = (next: boolean) => {
    if (disabled) return;
    if (next) {
      cancelClose();
      setDraft(value);
      setViewMonth(startOfDay(value.from ?? value.to ?? new Date()));
      setHoverDate(null);
      setToday(startOfDay(new Date()));
      setTab('date');
      setClockFor(endTimeOnly || dueOnly ? 'to' : slotMode ? (value.from ? 'to' : 'from') : 'from');
      setActive(value.from ? 'to' : 'from');
    }
    setOpen(next);
  };

  const stamp = (day: Date, which: 'from' | 'to', base: Date | null): Date => {
    if (!showTime || (endTimeOnly && which === 'from')) return startOfDay(day);
    let next = base
      ? withClock(day, base.getHours(), base.getMinutes())
      : withClock(day, which === 'from' ? DEFAULT_START_HOUR : DEFAULT_DUE_HOUR, 0);
    if (minDate && next.getTime() < minDate.getTime()) next = roundUpToQuarter(minDate);
    return next;
  };

  const isComplete = (range: DateRangeValue) => (dueOnly || slotMode ? !!range.to : !!range.from && !!range.to);

  const commit = (next: DateRangeValue) => {
    setDraft(next);
    if (isComplete(next)) onChange(next);
  };

  const afterComplete = () => {
    if (showTime) { if (isPhone) setTab('time'); } else closeSoon();
  };

  const handleDayClick = (day: Date) => {
    if (slotMode) {
      if (active === 'from') {
        const from = stamp(day, 'from', draft.from);
        const to = draft.to && draft.to < from ? from : draft.to;
        commit({ from, to });
        setActive('to');
        setClockFor('from');
        return;
      }
      const to = stamp(day, 'to', draft.to);
      const from = draft.from && to < draft.from ? to : draft.from;
      commit({ from, to });
      setClockFor('to');
      afterComplete();
      return;
    }
    if (dueOnly) {
      commit({ from: draft.from, to: stamp(day, 'to', draft.to) });
      afterComplete();
      return;
    }

    const complete = !!draft.from && !!draft.to;
    if (!draft.from || complete) {
      cancelClose();
      commit({ from: stamp(day, 'from', draft.from), to: null });
      return;
    }

    const fromDay = startOfDay(draft.from);
    const picked = day < fromDay
      ? { from: stamp(day, 'from', draft.from), to: stamp(fromDay, 'to', null) }
      : { from: draft.from, to: stamp(day, 'to', draft.to) };
    if (picked.to && picked.from && picked.to < picked.from) picked.to = picked.from;
    commit(picked);
    afterComplete();
  };

  const pickingEnd = !dueOnly && !slotMode && !!draft.from && !draft.to;
  const previewTo = pickingEnd ? hoverDate : draft.to;

  const getDayState = (day: Date): DayState => {
    const spanFrom = pickingEnd && maxSpanDays && draft.from ? startOfDay(draft.from) : null;
    const outOfSpan = !!spanFrom && !!maxSpanDays && (day > addDays(spanFrom, maxSpanDays - 1) || day < addDays(spanFrom, 1 - maxSpanDays));
    const disabledDay = (!!minDate && day < startOfDay(minDate)) || outOfSpan;
    const isFrom = isSameDay(day, draft.from);
    const isTo = isSameDay(day, draft.to);
    if (dueOnly) return { disabled: disabledDay, solid: isTo };

    const hasSpan = !!draft.from && !!previewTo && !isSameDay(draft.from, previewTo);
    const solid = isFrom || isTo;
    let inRange = false;
    if (draft.from && previewTo) {
      const [lo, hi] = draft.from <= previewTo ? [draft.from, previewTo] : [previewTo, draft.from];
      inRange = day >= startOfDay(lo) && day <= startOfDay(hi);
    }
    return {
      disabled: disabledDay,
      solid,
      inRange: inRange && !solid,
      roundLeft: inRange && !solid ? false : !(solid && hasSpan && isTo && !isFrom),
      roundRight: inRange && !solid ? false : !(solid && hasSpan && isFrom && !isTo),
    };
  };

  const setTime = (which: 'from' | 'to', next: Date) => {
    const range = { ...draft, [which]: next };
    if (which === 'from' && range.to && range.to < next) range.to = next;
    if (which === 'to' && range.from && next < range.from) range.from = next;
    commit(range);
  };

  const presets: Array<{ label: string; from: Date; to: Date }> = dueOnly
    ? [
        { label: 'Today', from: today, to: today },
        { label: 'Tomorrow', from: addDays(today, 1), to: addDays(today, 1) },
        { label: 'In 3 days', from: addDays(today, 3), to: addDays(today, 3) },
        { label: 'Next week', from: addDays(today, 7), to: addDays(today, 7) },
      ]
    : pastPresets
    ? [
        { label: 'Yesterday', from: addDays(today, -1), to: addDays(today, -1) },
        { label: 'Last 7 days', from: addDays(today, -6), to: today },
        { label: 'Last 30 days', from: addDays(today, -29), to: today },
        { label: 'Last month', from: new Date(today.getFullYear(), today.getMonth() - 1, 1), to: new Date(today.getFullYear(), today.getMonth(), 0) },
        { label: 'This quarter', from: new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1), to: today },
      ]
    : [
        { label: 'Today', from: today, to: today },
        { label: 'Tomorrow', from: addDays(today, 1), to: addDays(today, 1) },
        { label: 'Next 7 days', from: today, to: addDays(today, 6) },
        { label: 'This month', from: today, to: new Date(today.getFullYear(), today.getMonth() + 1, 0) },
      ];
  const fittingPresets = maxSpanDays
    ? presets.filter((preset) => Math.round((startOfDay(preset.to).getTime() - startOfDay(preset.from).getTime()) / 86_400_000) < maxSpanDays)
    : presets;

  const applyPreset = (preset: { from: Date; to: Date }) => {
    cancelClose();
    const to = stamp(preset.to, 'to', draft.to);
    commit({ from: dueOnly ? draft.from : stamp(preset.from, 'from', draft.from), to });
    setViewMonth(startOfDay(preset.to));
    afterComplete();
  };

  const hasValue = !!value.from || !!value.to;
  const clock = (d: Date) => (showTime ? `, ${dueOnly ? endClock(d) : formatClock(d)}` : '');
  const shortSpan = !showTime && !dueOnly && value.from && value.to ? compactSpan(value.from, value.to) : null;
  const label = shortSpan ?? (hasValue
    ? [
        value.from && !dueOnly ? formatDay(value.from) + (endTimeOnly ? '' : clock(value.from)) : null,
        value.to ? formatDay(value.to) + clock(value.to) : null,
      ].filter(Boolean).join(' to ')
    : placeholder);

  const tileSlots = [{ key: 'from' as const, label: 'Start', date: value.from }, { key: 'to' as const, label: 'End', date: value.to }];
  const tileTriggerButton = (
    <button
      type="button"
      disabled={disabled}
      aria-label={hasValue ? `Dates: ${label}` : placeholder}
      className={cn(
        'field-box grid items-stretch gap-3 text-left cursor-pointer',
        'grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]',
        invalid && !open && 'border-danger',
        hasValue && !disabled && 'pr-10 pointer-coarse:pr-12',
        triggerClassName,
      )}
    >
      {tileSlots.map((slot) => (
        <span key={slot.key} className="contents">
          <span className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-text-muted" aria-hidden="true">
              {slot.key === 'from' ? <CalendarIcon size={16} /> : <Clock size={16} />}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="t-meta font-display font-medium text-text-muted leading-tight">{slot.label}</span>
              <span className={cn('truncate text-sm font-display leading-tight', slot.date ? 'font-medium text-text' : 'font-normal text-text-light')}>
                {slot.date ? formatDay(slot.date) : slot.key === 'from' ? 'Optional' : 'Not set'}
              </span>
              {showTime && slot.date && !(endTimeOnly && slot.key === 'from') && (
                <span className="t-meta font-display font-normal tabular-nums text-text-secondary leading-tight">{slot.key === 'to' ? endClock(slot.date) : formatClock(slot.date)}</span>
              )}
            </span>
          </span>
        </span>
      ))}
    </button>
  );

  const complete = isComplete(draft);
  const toMinAt = !endTimeOnly && !dueOnly && draft.from && draft.to && isSameDay(draft.from, draft.to)
    ? laterOf(minDate, draft.from)
    : (minDate ?? null);

  const hint = dueOnly
    ? (draft.to ? 'Due day set' : 'Pick the due day')
    : slotMode
      ? (active === 'from' ? 'Tap a day to set the start. The start is optional.' : 'Tap a day to set the end.')
      : pickingEnd ? (maxSpanDays ? `Now pick the last day, up to ${maxSpanDays} days` : 'Now pick the last day') : complete ? 'Range set' : 'Pick the first day';

  const slots = [
    { key: 'from', label: 'Start', date: draft.from, active: slotMode ? active === 'from' : !pickingEnd },
    { key: 'to', label: 'End', date: draft.to, active: slotMode ? active === 'to' : pickingEnd },
  ] as const;

  const dateColumn = (
    <div className={cn('flex flex-col gap-3 w-full min-w-0', !(sheet && showTime) && 'sm:w-[19.5rem]')}>
      {!hidePresets && <div className={dueOnly ? 'grid grid-cols-4 gap-1.5' : 'flex flex-wrap gap-1.5'} role="group" aria-label="Quick choices">
        {fittingPresets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => applyPreset(preset)}
            className={cn('h-8 pointer-coarse:h-11 px-3 whitespace-nowrap rounded-full border border-border/70 bg-surface-hover/60 text-sm font-medium text-text-secondary hover:border-primary-500/40 hover:bg-primary-500/10 hover:text-primary-700 dark:hover:text-primary-300 transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent]', dueOnly && 'px-0')}
          >
            {preset.label}
          </button>
        ))}
      </div>}

      {!dueOnly && <div className={cn('grid items-center gap-2', slotMode ? 'grid-cols-2' : 'grid-cols-[1fr_auto_1fr]')}>
        {slots.map((slot, i) => {
          const body = (
            <>
              <span className="t-meta font-display font-medium text-text-muted leading-none">{slot.label}</span>
              <span className={cn('text-sm font-display font-normal leading-tight', slot.date ? 'text-text' : 'text-text-light')}>
                {slot.date ? formatDay(slot.date) : slotMode && slot.key === 'from' ? 'Optional' : 'Not set'}
              </span>
              {showTime && slot.date && !(endTimeOnly && slot.key === 'from') && (
                <span className="t-meta font-display font-normal tabular-nums text-text-muted leading-tight">{slot.key === 'to' ? endClock(slot.date) : formatClock(slot.date)}</span>
              )}
            </>
          );
          const box = cn(
            'flex flex-col gap-0.5 px-3 py-1.5 rounded-xl border text-left',
            slot.active ? 'border-primary-500/60 bg-primary-500/10' : 'border-border/60 bg-surface-hover/40',
          );
          return (
            <div key={slot.key} className="contents">
              {i === 1 && !slotMode && <ChevronRight size={16} className="text-text-light" aria-hidden="true" />}
              {slotMode ? (
                <button
                  type="button"
                  aria-pressed={slot.active}
                  onClick={() => {
                    cancelClose();
                    setActive(slot.key);
                    setClockFor(slot.key === 'from' && !draft.from ? 'to' : slot.key);
                    const at = slot.key === 'from' ? draft.from : draft.to;
                    if (at) setViewMonth(startOfDay(at));
                    setTab('date');
                  }}
                  className={cn(box, 'min-h-14 w-full cursor-pointer transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent]')}
                >
                  {body}
                </button>
              ) : (
                <div className={box}>{body}</div>
              )}
            </div>
          );
        })}
      </div>}

      <CalendarGrid
        month={viewMonth}
        onMonthChange={setViewMonth}
        getDayState={getDayState}
        onSelect={handleDayClick}
        onHover={setHoverDate}
        today={today}
        minDate={minDate}
      />

      {/* On a phone sheet with time, the footer button already names the next step, so this row only stays for the clear-start button. */}
      <div className={cn('flex items-center justify-between gap-2 min-h-8', showTime && sheet && !(slotMode && active === 'from') && 'sr-only')}>
        <p className={cn('t-meta font-display text-text-muted', showTime && sheet && 'sr-only')} role="status">{hint}</p>
        {slotMode && active === 'from' && draft.from && (
          <button
            type="button"
            onClick={() => commit({ from: null, to: draft.to })}
            className="shrink-0 inline-flex items-center h-8 pointer-coarse:h-11 px-2 rounded-md t-meta font-display font-medium text-primary-700 dark:text-primary-300 hover:bg-primary-500/10 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
          >
            Remove start
          </button>
        )}
      </div>
    </div>
  );

  const bothTimes = !endTimeOnly && !dueOnly;
  const clockKey = slotMode ? active : clockFor;
  const activeClock: 'from' | 'to' = bothTimes ? (clockKey === 'from' && !draft.from ? 'to' : clockKey) : 'to';
  const timeColumn = showTime && (
    <div className={cn('flex flex-col gap-3 w-full min-w-0 sm:border-l sm:border-border/60 sm:pl-4', !sheet && 'sm:w-60')}>
      {bothTimes && (
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-hover/80" role="group" aria-label="Which time to set">
          {([
            { key: 'from', label: 'Start', date: draft.from },
            { key: 'to', label: 'End', date: draft.to },
          ] as const).map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={activeClock === t.key}
              disabled={!t.date}
              onClick={() => (slotMode ? setActive(t.key) : setClockFor(t.key))}
              className={cn(
                'flex flex-col items-start gap-0.5 min-h-12 px-3 py-1.5 rounded-lg text-left transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-50',
                activeClock === t.key ? 'bg-surface border border-primary-500/30' : 'border border-transparent',
              )}
            >
              <span className="t-meta font-display font-medium text-text-muted leading-none">{t.label} time</span>
              <span className={cn('text-sm font-display font-normal leading-tight tabular-nums', activeClock === t.key ? 'text-text' : 'text-text-secondary')}>
                {t.date ? formatClock(t.date) : t.key === 'from' ? 'Optional' : 'Not set'}
              </span>
            </button>
          ))}
        </div>
      )}

      <ClockPicker
        key={activeClock}
        label={bothTimes ? undefined : 'Due time'}
        value={draft[activeClock]}
        onChange={(d) => setTime(activeClock, d)}
        minAt={activeClock === 'from' ? minDate : toMinAt}
        onTouch={cancelClose}
      />

      {!sheet && (
        <Button variant="primary" size="sm" onClick={() => setOpen(false)} disabled={!complete} className="mt-auto">
          Done
        </Button>
      )}
    </div>
  );

  const phoneTabs = showTime && (
    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-hover/80 sm:hidden">
      {([
        { key: 'date', label: 'Date', text: draft[slotMode ? active : 'to'] ? formatDay(draft[slotMode ? active : 'to']!) : 'Not set' },
        { key: 'time', label: 'Time', text: slotMode ? (draft[active] ? (active === 'from' ? formatClock(draft.from!) : endClock(draft.to!)) : 'Not set') : draft.to ? endClock(draft.to) : 'Not set' },
      ] as const).map((t) => (
        <button
          key={t.key}
          type="button"
          disabled={t.key === 'time' && (slotMode ? !draft[active] : !complete)}
          aria-pressed={tab === t.key}
          onClick={() => setTab(t.key)}
          className={cn(
            'flex flex-col items-start gap-0.5 min-h-12 px-3 py-1.5 rounded-lg text-left transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-50',
            tab === t.key ? 'bg-surface border border-primary-500/30' : 'border border-transparent',
          )}
        >
          <span className="t-meta font-display font-medium text-text-muted leading-none">{t.label}</span>
          <span className={cn('text-sm font-display font-normal leading-tight tabular-nums', tab === t.key ? 'text-text' : 'text-text-secondary')}>{t.text}</span>
        </button>
      ))}
    </div>
  );

  return (
    <PickerShell
      open={open}
      onOpenChange={handleOpenChange}
      wrapperClassName={className}
      title={dueOnly ? (showTime ? 'Due day and time' : 'Due date') : 'Pick dates'}
      popoverClassName={showTime ? undefined : 'p-3'}
      sheetFooter={showTime && (
        <Button variant="primary" onClick={() => setOpen(false)} disabled={!complete} className="w-full h-11 font-display">
          {complete ? (dueOnly && draft.to ? `Set ${formatDay(draft.to)}, ${endClock(draft.to)}` : 'Done') : dueOnly ? 'Pick the due day' : slotMode ? 'Pick the end day' : pickingEnd ? 'Now pick the last day' : 'Pick the first day'}
        </Button>
      )}
      trigger={tiles && !dueOnly ? tileTriggerButton : (
        <button
          type="button"
          disabled={disabled}
          className={cn(
            'field-box flex items-center gap-2 text-left cursor-pointer',
            invalid && !open && 'border-danger',
            hasValue && !disabled && 'pr-10 pointer-coarse:pr-12',
            triggerClassName,
          )}
        >
          <CalendarIcon size={16} className="shrink-0 text-text-muted" aria-hidden />
          <span className={cn('min-w-0 line-clamp-2 leading-snug', (hasValue || placeholderIsValue) ? 'text-text' : 'text-text-light font-normal')}>
            {label}
          </span>
        </button>
      )}
      triggerAside={hasValue && !disabled && (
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
      {phoneTabs}
      {/* On a phone both panels share one cell, so the sheet keeps its height when the tab changes. */}
      <div className={cn('grid sm:gap-4', showTime && (sheet ? SIDEWAYS_COLUMNS : 'sm:grid-cols-[19.5rem_15rem]'))}>
        <div className={cn('min-w-0 max-sm:[grid-area:1/1]', showTime && tab === 'time' && 'max-sm:invisible')}>{dateColumn}</div>
        {timeColumn && <div className={cn('min-w-0 max-sm:[grid-area:1/1]', tab === 'date' && 'max-sm:invisible')}>{timeColumn}</div>}
      </div>
    </PickerShell>
  );
}

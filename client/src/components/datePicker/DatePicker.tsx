import { useState } from 'react';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Button } from '../button';
import { CalendarGrid, type DayState } from '../dateTime/CalendarGrid';
import { PickerShell } from '../dateTime/PickerShell';
import { ClockPicker } from '../dateTime/ClockPicker';
import {
  DEFAULT_START_HOUR, addDays, formatClock, formatDay, isSameDay, roundUpToQuarter, startOfDay, withClock, PICKER_SHEET_QUERY, SIDEWAYS_COLUMNS,
} from '../dateTime/calendarCore';
import { useMediaQuery } from '../../lib/useMediaQuery';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface DatePickerProps {
  value: Date | null;
  onChange: (date: Date | null) => void;
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  disabled?: boolean;
  showTime?: boolean;
  minDate?: Date;
  defaultHour?: number;
  hideQuickPicks?: boolean;
}

const QUICK_PICKS: { label: string; resolve: (today: Date) => Date }[] = [
  { label: 'Today', resolve: (today) => today },
  { label: 'Tomorrow', resolve: (today) => addDays(today, 1) },
  { label: 'Next week', resolve: (today) => addDays(today, 7) },
  { label: 'Next month', resolve: (today) => new Date(today.getFullYear(), today.getMonth() + 1, today.getDate()) },
];

export function DatePicker({
  value,
  onChange,
  placeholder = 'Select a date',
  className = '',
  triggerClassName = '',
  disabled = false,
  showTime = false,
  minDate,
  defaultHour,
  hideQuickPicks = false,
}: DatePickerProps) {
  const isPhone = useMediaQuery('(max-width: 639px)');
  const sheet = useMediaQuery(PICKER_SHEET_QUERY);

  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => startOfDay(value ?? new Date()));
  const [panel, setPanel] = useState<'date' | 'time'>('date');
  const [today, setToday] = useState(() => startOfDay(new Date()));

  const handleOpenChange = (next: boolean) => {
    if (disabled) return;
    if (next) {
      setViewMonth(startOfDay(value ?? new Date()));
      setPanel('date');
      setToday(startOfDay(new Date()));
    }
    setOpen(next);
  };

  const clockFor = (day: Date): Date => {
    if (!showTime) return startOfDay(day);
    let next: Date;
    if (value) next = withClock(day, value.getHours(), value.getMinutes());
    else if (defaultHour !== undefined) next = withClock(day, defaultHour, 0);
    else next = isSameDay(day, today) ? roundUpToQuarter(new Date()) : withClock(day, DEFAULT_START_HOUR, 0);
    if (minDate && next.getTime() < minDate.getTime()) next = roundUpToQuarter(minDate);
    return next;
  };

  const selectDay = (day: Date) => {
    onChange(clockFor(day));
    if (!showTime) setOpen(false);
    else if (isPhone) setPanel('time');
  };

  const changeTime = (next: Date) => onChange(next);

  const getDayState = (day: Date): DayState => ({
    disabled: !!minDate && day < startOfDay(minDate),
    solid: isSameDay(day, value),
  });

  const dateColumn = (
    <div className={cn('flex flex-col gap-3 w-full min-w-0', !(sheet && showTime) && 'sm:w-[17.5rem]')}>
      {!hideQuickPicks && (
      <div className="flex gap-1" role="group" aria-label="Quick choices">
        {QUICK_PICKS.map((pick) => {
          const target = startOfDay(pick.resolve(today));
          const isActive = isSameDay(value, target);
          const tooEarly = !!minDate && target < startOfDay(minDate);
          return (
            <button
              key={pick.label}
              type="button"
              disabled={tooEarly}
              aria-pressed={isActive}
              onClick={() => { selectDay(target); setViewMonth(target); }}
              className={cn(
                'h-9 pointer-coarse:h-11 flex-auto px-1 rounded-lg t-meta font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-40 [-webkit-tap-highlight-color:transparent]',
                isActive ? 'bg-primary-800 text-white dark:bg-primary-600' : 'bg-surface-hover/80 text-text-secondary hover:bg-primary-500/10 hover:text-primary-700 dark:hover:text-primary-300',
              )}
            >
              {pick.label}
            </button>
          );
        })}
      </div>
      )}

      <CalendarGrid month={viewMonth} onMonthChange={setViewMonth} getDayState={getDayState} onSelect={selectDay} today={today} minDate={minDate} />
    </div>
  );

  const clock = showTime && (
    <ClockPicker value={value} onChange={changeTime} minAt={minDate ?? null} label={isPhone ? undefined : 'Time'} />
  );

  const desktopClock = showTime && !isPhone && (
    <div className={cn('flex flex-col gap-3 border-l border-border', sheet ? 'min-w-0 pl-4' : 'w-60 shrink-0 pl-5')}>
      {clock}
      {!sheet && <button
        type="button"
        disabled={!value}
        onClick={() => setOpen(false)}
        className="w-full h-9 pointer-coarse:h-11 rounded-lg bg-primary-800 dark:bg-primary-600 hover:brightness-110 text-white text-sm font-display font-semibold tabular-nums transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {value ? `Set ${formatDay(value)}, ${formatClock(value)}` : 'Set date and time'}
      </button>}
    </div>
  );

  const phoneTabs = showTime && (
    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-hover/80 sm:hidden">
      {([
        { key: 'date', label: 'Date', text: value ? formatDay(value) : 'Not set' },
        { key: 'time', label: 'Time', text: value ? formatClock(value) : 'Not set' },
      ] as const).map((tab) => (
        <button
          key={tab.key}
          type="button"
          disabled={tab.key === 'time' && !value}
          aria-pressed={panel === tab.key}
          onClick={() => setPanel(tab.key)}
          className={cn(
            'flex flex-col items-start gap-0.5 min-h-12 px-3 py-1.5 rounded-lg text-left transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-50',
            panel === tab.key ? 'bg-surface border border-border' : 'border border-transparent',
          )}
        >
          <span className="t-meta font-display font-semibold text-text-muted leading-none">{tab.label}</span>
          <span className={cn('text-sm font-display font-semibold leading-tight tabular-nums', panel === tab.key ? 'text-text' : 'text-text-secondary')}>{tab.text}</span>
        </button>
      ))}
    </div>
  );

  return (
    <PickerShell
      open={open}
      onOpenChange={handleOpenChange}
      title={showTime ? 'Date and time' : 'Pick a date'}
      sheetFooter={showTime && (
        <Button variant="primary" onClick={() => setOpen(false)} disabled={!value} className="w-full h-11 font-display">
          {value ? `Set ${formatDay(value)}, ${formatClock(value)}` : 'Set date and time'}
        </Button>
      )}
      trigger={
        <button
          type="button"
          disabled={disabled}
          className={cn(
            'field-box flex items-center gap-2 text-left cursor-pointer',
            value && 'pr-9 pointer-coarse:pr-11',
            className,
            triggerClassName,
          )}
        >
          <CalendarIcon size={16} className="shrink-0 text-text-muted" aria-hidden />
          <span className={cn('min-w-0 line-clamp-2 leading-snug', value ? 'text-text' : 'text-text-light font-normal')}>
            {value ? formatDay(value) + (showTime ? `, ${formatClock(value)}` : '') : placeholder}
          </span>
        </button>
      }
      triggerAside={value && !disabled && (
        <button
          type="button"
          aria-label="Clear date"
          className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-text-muted transition-colors duration-150 cursor-pointer outline-none hover:bg-surface-hover hover:text-danger focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:after:absolute pointer-coarse:after:-inset-2"
          onClick={(e) => {
            e.stopPropagation();
            onChange(null);
          }}
        >
          <X size={16} />
        </button>
      )}
    >
      {phoneTabs}
      {/* On a phone both panels share one cell, so the sheet keeps its height when the tab changes. */}
      <div className={cn('grid', sheet && showTime ? SIDEWAYS_COLUMNS : 'sm:flex sm:gap-5')}>
        <div className={cn('min-w-0 max-sm:[grid-area:1/1]', showTime && panel === 'time' && 'max-sm:invisible')}>{dateColumn}</div>

        {showTime && isPhone && <div className={cn('min-w-0 [grid-area:1/1]', panel === 'date' && 'invisible')}>{clock}</div>}

        {desktopClock}
      </div>
    </PickerShell>
  );
}

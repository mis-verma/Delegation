import { useState, type ReactElement } from 'react';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '../button';
import { CalendarGrid, type DayState } from '../dateTime/CalendarGrid';
import { ClockPicker } from '../dateTime/ClockPicker';
import { PanelTabs, type PickerPanel } from '../dateTime/PanelTabs';
import { PickerShell } from '../dateTime/PickerShell';
import {
  DEFAULT_DUE_HOUR, DEFAULT_START_HOUR, PICKER_SHEET_QUERY, SIDEWAYS_COLUMNS,
  addDays, dayDistance, dueClock, formatClock, formatDay, isSameDay, roundUpToQuarter, startOfDay, withClock,
} from '../dateTime/calendarCore';
import { useMediaQuery } from '../../lib/useMediaQuery';

export interface DatePickerProps {
  value: Date | null;
  onChange: (value: Date | null) => void;
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  disabled?: boolean;
  invalid?: boolean;
  showTime?: boolean;
  /** A due moment: sets the time too, starts at 6 PM, and calls midnight "End of day". */
  due?: boolean;
  minDate?: Date;
  hideQuickPicks?: boolean;
  /** A button of your own instead of the field. The popup then carries its own Clear. */
  trigger?: ReactElement;
  align?: 'start' | 'end';
  /** Day and time are two taps. This hands both over once, when the popup closes, for pickers that save straight away. */
  commitOnClose?: boolean;
}

interface QuickPick {
  label: string;
  resolve: (today: Date) => Date;
}

const TODAY: QuickPick = { label: 'Today', resolve: (today) => today };
const TOMORROW: QuickPick = { label: 'Tomorrow', resolve: (today) => addDays(today, 1) };
const NEXT_WEEK: QuickPick = { label: 'Next week', resolve: (today) => addDays(today, 7) };
const DATE_PICKS: QuickPick[] = [TODAY, TOMORROW, NEXT_WEEK, { label: 'Next month', resolve: (today) => new Date(today.getFullYear(), today.getMonth() + 1, today.getDate()) }];
const DUE_PICKS: QuickPick[] = [TODAY, TOMORROW, { label: 'In 3 days', resolve: (today) => addDays(today, 3) }, NEXT_WEEK];

/** On a phone the two panels share one cell and slide past each other, so the sheet keeps its height. */
const PANEL = 'min-w-0 max-sm:[grid-area:1/1] max-sm:transition-[opacity,translate,visibility] max-sm:duration-200 max-sm:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none';

export function DatePicker({
  value: savedValue,
  onChange: save,
  placeholder = 'Select a date',
  className,
  triggerClassName,
  disabled = false,
  invalid = false,
  showTime = false,
  due = false,
  minDate,
  hideQuickPicks = false,
  trigger,
  align,
  commitOnClose = false,
}: DatePickerProps) {
  const sheet = useMediaQuery(PICKER_SHEET_QUERY);
  const withTime = showTime || due;
  const clockText = due ? dueClock : formatClock;

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Date | null>(null);
  const drafting = commitOnClose && open;
  const value = drafting ? draft : savedValue;
  const onChange = drafting ? setDraft : save;
  const [viewMonth, setViewMonth] = useState(() => startOfDay(value ?? new Date()));
  const [panel, setPanel] = useState<PickerPanel>('date');
  const [today, setToday] = useState(() => startOfDay(new Date()));

  const changeOpen = (next: boolean, picked = value) => {
    if (disabled) return;
    if (next) {
      setDraft(savedValue);
      setViewMonth(startOfDay(value ?? new Date()));
      setPanel('date');
      setToday(startOfDay(new Date()));
    }
    if (!next && drafting && picked?.getTime() !== savedValue?.getTime()) save(picked);
    setOpen(next);
  };

  const momentOn = (day: Date): Date => {
    if (!withTime) return startOfDay(day);
    let next: Date;
    if (value) next = withClock(day, value.getHours(), value.getMinutes());
    else if (due) next = withClock(day, DEFAULT_DUE_HOUR, 0);
    else next = isSameDay(day, today) ? roundUpToQuarter(new Date()) : withClock(day, DEFAULT_START_HOUR, 0);
    return minDate && next < minDate ? roundUpToQuarter(minDate) : next;
  };

  const selectDay = (day: Date) => {
    const next = momentOn(day);
    onChange(next);
    if (withTime) setPanel('time');
    else changeOpen(false, next);
  };

  // A time picked before any day belongs to today, or to tomorrow once that time has passed.
  const selectTime = (next: Date) => {
    const passed = !value && !!minDate && next < minDate;
    onChange(passed ? withClock(addDays(next, 1), next.getHours(), next.getMinutes()) : next);
  };

  const getDayState = (day: Date): DayState => ({
    disabled: !!minDate && day < startOfDay(minDate),
    solid: isSameDay(day, value),
  });

  const valueText = value ? `${formatDay(value)}${withTime ? `, ${clockText(value)}` : ''}` : null;

  const doneButton = (
    <Button variant="primary" size="sm" onClick={() => changeOpen(false)} disabled={!value} className={sheet ? 'h-11 w-full min-w-0 flex-1 font-display' : 'font-display'}>
      {!sheet ? 'Done' : valueText ? `Set ${valueText}` : 'Pick a day'}
    </Button>
  );
  const clearButton = trigger && value && (
    <Button variant="outline" size="sm" onClick={() => { onChange(null); changeOpen(false, null); }} className={sheet ? 'h-11 font-display' : 'font-display'}>
      Clear
    </Button>
  );

  const quickPicks = !hideQuickPicks && (
    <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Quick choices">
      {(due ? DUE_PICKS : DATE_PICKS).map((pick) => {
        const target = startOfDay(pick.resolve(today));
        const active = isSameDay(value, target);
        return (
          <button
            key={pick.label}
            type="button"
            disabled={!!minDate && target < startOfDay(minDate)}
            aria-pressed={active}
            onClick={() => { selectDay(target); setViewMonth(target); }}
            className={cn(
              'h-8 min-w-0 whitespace-nowrap rounded-lg border t-meta font-display font-semibold cursor-pointer outline-none transition-[color,background-color,border-color,scale] duration-150 ease-out active:scale-[0.97] pointer-coarse:h-11 focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-40 [-webkit-tap-highlight-color:transparent]',
              active ? 'border-transparent bg-primary-800 text-white dark:bg-primary-600' : 'border-border bg-surface text-text-secondary hover:border-border-hover hover:text-text',
            )}
          >
            {pick.label}
          </button>
        );
      })}
    </div>
  );

  const calendar = (
    <CalendarGrid month={viewMonth} onMonthChange={setViewMonth} getDayState={getDayState} onSelect={selectDay} today={today} minDate={minDate} />
  );

  const body = withTime ? (
    <>
      {sheet && <PanelTabs panel={panel} onChange={setPanel} date={value && formatDay(value)} time={value && clockText(value)} />}
      <div className={cn('grid overflow-x-clip', sheet ? SIDEWAYS_COLUMNS : 'grid-cols-[17.5rem_8.5rem] gap-3')}>
        <div className={cn(PANEL, 'flex flex-col gap-3', panel === 'time' && 'max-sm:invisible max-sm:-translate-x-6 max-sm:opacity-0')}>
          {sheet && quickPicks}
          {calendar}
        </div>
        <div className={cn(PANEL, 'flex flex-col sm:border-l sm:border-border sm:pl-3', panel === 'date' && 'max-sm:invisible max-sm:translate-x-6 max-sm:opacity-0')}>
          <ClockPicker value={value} onChange={selectTime} minAt={value ? minDate : null} fallbackDay={today} className="flex-1" />
        </div>
      </div>
    </>
  ) : (
    <div className="flex w-full flex-col gap-3 sm:w-[17.5rem]">
      {sheet && quickPicks}
      {calendar}
    </div>
  );

  return (
    <PickerShell
      open={open}
      onOpenChange={(next) => changeOpen(next)}
      wrapperClassName={className}
      bare={!!trigger}
      align={align}
      title={due ? 'Due date and time' : withTime ? 'Date and time' : 'Pick a date'}
      sheetFooter={withTime && <div className="flex gap-2">{clearButton}{doneButton}</div>}
      popoverClassName="flex flex-col overflow-hidden p-0"
      trigger={trigger ?? (
        <button
          type="button"
          disabled={disabled}
          className={cn(
            'field-box flex items-center gap-2 text-left cursor-pointer',
            invalid && !open && 'border-danger',
            value && !disabled && 'pr-10 pointer-coarse:pr-12',
            triggerClassName,
          )}
        >
          <CalendarIcon size={16} className="shrink-0 text-text-muted" aria-hidden />
          <span className={cn('min-w-0 line-clamp-2 leading-snug', value ? 'text-text' : 'text-text-light font-normal')}>{valueText ?? placeholder}</span>
        </button>
      )}
      triggerAside={value && !disabled && (
        <button
          type="button"
          aria-label="Clear date"
          className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-text-muted transition-colors duration-150 cursor-pointer outline-none hover:bg-surface-hover hover:text-danger focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:after:absolute pointer-coarse:after:-inset-2"
          onClick={(e) => { e.stopPropagation(); onChange(null); }}
        >
          <X size={16} />
        </button>
      )}
    >
      {sheet ? body : (
        <>
          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain p-3 custom-scrollbar">
            {quickPicks}
            {body}
          </div>
          {withTime && (
            <div className="flex shrink-0 items-center gap-2 border-t border-border p-3">
              <p role="status" className="min-w-0 flex-1 truncate text-sm font-display text-text-muted">
                {value ? <><span className="font-semibold text-text">{valueText}</span> {dayDistance(value, today)}</> : 'Pick a day'}
              </p>
              {clearButton}
              {doneButton}
            </div>
          )}
        </>
      )}
    </PickerShell>
  );
}

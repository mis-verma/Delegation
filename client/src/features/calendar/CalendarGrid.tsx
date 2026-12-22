import { useRef, type KeyboardEvent } from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CalendarAddMenu } from './CalendarAddMenu';
import {
  dayKey,
  isSameCalendarDay,
  WEEKDAY_LABELS,
  CALENDAR_ITEM_ICON,
  CALENDAR_ITEM_LABEL,
  CALENDAR_ITEM_LOOK,
  CALENDAR_ITEM_DOT_CLASS,
  type CalendarCreateKind,
  type CalendarItem,
} from './calendarDisplay';

const MAX_DOTS_PER_DAY = 3;
const MAX_CHIPS_PER_DAY = 3;
/** Up to this many names get two lines each; busier days use one line so the row keeps its height. */
const MAX_WRAPPED_CHIPS = 2;

const KEY_STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

type CellTone = 'selected' | 'quiet' | 'plain';
type NumberTone = 'selected' | 'today' | 'outside' | 'weekend' | 'plain';

const CELL_CLASS: Record<CellTone, string> = {
  selected: '@min-[38rem]:bg-primary-500/[0.04] @min-[38rem]:ring-1 @min-[38rem]:ring-inset @min-[38rem]:ring-primary-500',
  // Hover only with a mouse: a finger's tap would leave a grey box behind on a day that isn't picked.
  quiet: '@min-[38rem]:bg-surface-hover/40 pointer-fine:hover:bg-surface-hover',
  plain: 'bg-surface pointer-fine:hover:bg-surface-hover',
};

const NUMBER_CLASS: Record<NumberTone, string> = {
  selected: 'bg-primary-600 text-white',
  today: 'text-primary-700 dark:text-primary-300 font-bold ring-1 ring-inset ring-primary-500/50',
  outside: 'text-text-light',
  weekend: 'text-text-muted',
  plain: 'text-text',
};

const firstOn = <T extends string>(rules: readonly (readonly [T, boolean])[], fallback: T): T => rules.find(([, on]) => on)?.[0] ?? fallback;

interface CalendarGridProps {
  days: Date[];
  month: number;
  today: Date;
  selectedDay: Date;
  itemsByDay: Map<string, CalendarItem[]>;
  onSelect: (day: Date) => void;
  onCreate: (kind: CalendarCreateKind, day: Date) => void;
}

export const CalendarGrid = ({ days, month, today, selectedDay, itemsByDay, onSelect, onCreate }: CalendarGridProps) => {
  const bodyRef = useRef<HTMLDivElement>(null);
  const selectedKey = dayKey(selectedDay);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const current = (e.target as HTMLElement).dataset.day;
    const step = KEY_STEPS[e.key] as number | undefined;
    if (!current || step === undefined) return;
    const from = days.find((d) => dayKey(d) === current);
    if (!from) return;
    e.preventDefault();
    const next = new Date(from.getFullYear(), from.getMonth(), from.getDate() + step);
    onSelect(next);
    requestAnimationFrame(() => {
      bodyRef.current?.querySelector<HTMLElement>(`[data-day="${dayKey(next)}"]`)?.focus();
    });
  };

  return (
    <div className="@container overflow-hidden rounded-2xl border border-border/60 bg-surface">
      <div className="grid grid-cols-7 border-b border-border/60">
        {WEEKDAY_LABELS.map((label, i) => (
          <div
            key={label}
            className={cn('py-1.5 @min-[38rem]:py-2 text-center t-meta font-display font-semibold tracking-wide', i === 0 || i === 6 ? 'text-text-light' : 'text-text-muted')}
          >
            {label}
          </div>
        ))}
      </div>

      <div ref={bodyRef} onKeyDown={onKeyDown} role="group" aria-label="Days of the month" className="grid grid-cols-7">
        {days.map((date) => {
          const key = dayKey(date);
          const inMonth = date.getMonth() === month;
          const isToday = isSameCalendarDay(date, today);
          const isSelected = key === selectedKey;
          const isWeekend = date.getDay() === 0 || date.getDay() === 6;
          const dayItems = itemsByDay.get(key) ?? [];
          const dots = dayItems.slice(0, MAX_DOTS_PER_DAY);
          const dotOverflow = dayItems.length - dots.length;
          const chips = dayItems.slice(0, MAX_CHIPS_PER_DAY);
          const chipOverflow = dayItems.length - chips.length;
          const chipClamp = dayItems.length > MAX_WRAPPED_CHIPS ? 'line-clamp-1 break-all' : 'line-clamp-2 wrap-break-word';
          const longDate = date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
          const cellTone = firstOn<CellTone>([['selected', isSelected], ['quiet', !inMonth]], 'plain');
          const numberTone = firstOn<NumberTone>([['selected', isSelected], ['today', isToday], ['outside', !inMonth], ['weekend', isWeekend]], 'plain');

          return (
            <div
              key={key}
              className={cn('group relative @min-[38rem]:border-b @min-[38rem]:border-r border-border/50 [&:nth-child(7n)]:border-r-0 [&:nth-last-child(-n+7)]:border-b-0', isSelected && 'z-10')}
            >
              <button
                type="button"
                data-day={key}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => onSelect(date)}
                aria-pressed={isSelected}
                aria-current={isToday ? 'date' : undefined}
                aria-label={`${longDate}, ${dayItems.length === 0 ? 'nothing due' : `${dayItems.length} ${dayItems.length === 1 ? 'item' : 'items'}`}${isToday ? ', today' : ''}`}
                className={cn('flex h-12 @min-[38rem]:h-full @min-[38rem]:min-h-24 w-full flex-col items-center @min-[38rem]:items-stretch gap-0.5 @min-[38rem]:gap-1 p-1 @min-[38rem]:p-1.5 text-left cursor-pointer touch-manipulation transition-colors duration-150 ease-out active:scale-[0.97] @min-[38rem]:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500', CELL_CLASS[cellTone])}
              >
                <span className="flex justify-center @min-[38rem]:justify-start">
                  <span className={cn('inline-flex size-7 items-center justify-center rounded-full t-meta font-display font-semibold tabular-nums transition-colors duration-150 @min-[38rem]:t-card', NUMBER_CLASS[numberTone])}>
                    {date.getDate()}
                  </span>
                </span>

                {dayItems.length > 0 && (
                  <>
                    <span className={cn('flex items-center justify-center gap-1 @min-[38rem]:hidden', !inMonth && 'opacity-60')}>
                      {dots.map((item) => (
                        <span
                          key={item.id}
                          className={cn('size-1.5 rounded-full shrink-0', CALENDAR_ITEM_DOT_CLASS[item.type], item.overdue && 'ring-2 ring-danger/40')}
                        />
                      ))}
                      {dotOverflow > 0 && <span className="t-meta font-display font-bold leading-none text-text-muted">+{dotOverflow}</span>}
                    </span>

                    <span className={cn('hidden @min-[38rem]:flex flex-col gap-1 min-w-0', !inMonth && 'opacity-60')}>
                      {chips.map((item) => {
                        const Icon = CALENDAR_ITEM_ICON[item.type];
                        const look = CALENDAR_ITEM_LOOK[item.type];
                        return (
                          <span
                            key={item.id}
                            title={`${CALENDAR_ITEM_LABEL[item.type]}: ${item.title}${item.overdue ? ' (overdue)' : ''}`}
                            className={cn('flex min-h-5 min-w-0 items-start gap-1.5 rounded-md px-1.5 py-0.5 t-meta font-medium', look.tint, item.completed && 'opacity-60')}
                          >
                            <Icon size={12} className={cn('mt-0.5 shrink-0', look.text)} aria-hidden="true" />
                            <span className={cn('min-w-0 leading-tight', chipClamp, item.overdue ? 'text-danger' : 'text-text', item.completed && 'line-through')}>{item.title}</span>
                          </span>
                        );
                      })}
                      {chipOverflow > 0 && (
                        <span className="px-1.5 t-meta font-display font-semibold text-text-muted">+{chipOverflow} more</span>
                      )}
                    </span>
                  </>
                )}
              </button>

              <CalendarAddMenu
                align="start"
                onPick={(kind) => onCreate(kind, date)}
                trigger={
                  <button
                    type="button"
                    tabIndex={isSelected ? 0 : -1}
                    aria-label={`Add to ${date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}`}
                    className={cn('absolute top-1 right-1 hidden @min-[38rem]:flex items-center justify-center size-6 rounded-md border border-border bg-surface text-text-muted hover:text-primary-600 hover:border-primary-500/50 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100', isSelected ? 'opacity-100' : 'opacity-0')}
                  >
                    <Plus size={14} strokeWidth={2.5} />
                  </button>
                }
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};

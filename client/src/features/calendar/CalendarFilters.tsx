import { cn } from '@/lib/utils';
import { CalendarClock, type LucideIcon } from 'lucide-react';
import { CALENDAR_ITEM_ICON, type CalendarFilterKey } from './calendarDisplay';

const FILTERS: { key: CalendarFilterKey; label: string; short?: string; icon: LucideIcon; tone: string }[] = [
  { key: 'checklist', label: 'Checklists', icon: CALENDAR_ITEM_ICON.checklist, tone: 'bg-solid-checklist' },
  { key: 'ticket', label: 'Tickets', icon: CALENDAR_ITEM_ICON.ticket, tone: 'bg-solid-ticket' },
  { key: 'delegation', label: 'Delegations', short: 'Delegation', icon: CALENDAR_ITEM_ICON.delegation, tone: 'bg-solid-delegation' },
  { key: 'todo', label: 'To-Dos', icon: CALENDAR_ITEM_ICON.todo, tone: 'bg-solid-todo' },
  { key: 'event', label: 'Events', icon: CalendarClock, tone: 'bg-solid-muted' },
];

interface CalendarFiltersProps {
  hidden: ReadonlySet<CalendarFilterKey>;
  onToggle: (key: CalendarFilterKey) => void;
}

/** The colour key and the filter in one: each kind shows its icon and colour, and a tap hides or shows it. */
export const CalendarFilters = ({ hidden, onToggle }: CalendarFiltersProps) => (
  <div role="group" aria-label="Show on the calendar" className="flex gap-1.5 sm:flex-wrap sm:gap-2">
    {FILTERS.map(({ key, label, short, icon: Icon, tone }) => {
      const on = !hidden.has(key);
      return (
        <button
          key={key}
          type="button"
          aria-label={label}
          aria-pressed={on}
          title={`${on ? 'Hide' : 'Show'} ${label.toLowerCase()}${key === 'todo' ? '. Only you see your to-dos' : ''}`}
          onClick={() => onToggle(key)}
          className={cn(
            'inline-flex h-12 min-w-0 flex-auto cursor-pointer touch-manipulation flex-col items-center justify-center gap-0.5 rounded-lg border t-meta font-display font-semibold outline-none transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:h-9 sm:flex-none sm:flex-row sm:gap-1.5 sm:px-3 sm:pointer-coarse:h-11',
            on ? 'border-border/60 bg-surface text-text hover:border-border-hover' : 'border-transparent bg-surface-hover/60 text-text-light hover:bg-surface-hover',
          )}
        >
          <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-white', on ? tone : 'bg-solid-muted')} aria-hidden="true">
            <Icon className="size-3" />
          </span>
          <span className={cn('max-w-full truncate', !on && 'line-through')}>
            <span className="sm:hidden">{short ?? label}</span>
            <span className="hidden sm:inline">{label}</span>
          </span>
        </button>
      );
    })}
  </div>
);

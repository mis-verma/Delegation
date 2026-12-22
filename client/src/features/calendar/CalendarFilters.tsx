import { cn } from '@/lib/utils';
import { CalendarClock, type LucideIcon } from 'lucide-react';
import { CALENDAR_ITEM_ICON, CALENDAR_ITEM_LOOK, type CalendarFilterKey } from './calendarDisplay';

const FILTERS: { key: CalendarFilterKey; label: string; short?: string; icon: LucideIcon; text: string }[] = [
  { key: 'checklist', label: 'Checklists', icon: CALENDAR_ITEM_ICON.checklist, text: CALENDAR_ITEM_LOOK.checklist.text },
  { key: 'ticket', label: 'Tickets', icon: CALENDAR_ITEM_ICON.ticket, text: CALENDAR_ITEM_LOOK.ticket.text },
  { key: 'delegation', label: 'Delegations', short: 'Delegation', icon: CALENDAR_ITEM_ICON.delegation, text: CALENDAR_ITEM_LOOK.delegation.text },
  { key: 'todo', label: 'To-Dos', icon: CALENDAR_ITEM_ICON.todo, text: CALENDAR_ITEM_LOOK.todo.text },
  { key: 'event', label: 'Events', icon: CalendarClock, text: CALENDAR_ITEM_LOOK.DEADLINE.text },
];

interface CalendarFiltersProps {
  hidden: ReadonlySet<CalendarFilterKey>;
  onToggle: (key: CalendarFilterKey) => void;
}

/** The colour key and the filter in one: each kind shows its icon and colour, and a tap hides or shows it. */
export const CalendarFilters = ({ hidden, onToggle }: CalendarFiltersProps) => (
  <div role="group" aria-label="Show on the calendar" className="flex gap-1.5 sm:flex-wrap sm:gap-2">
    {FILTERS.map(({ key, label, short, icon: Icon, text }) => {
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
            on ? 'border-border bg-surface text-text hover:border-border-hover' : 'border-transparent bg-surface-hover/60 text-text-light hover:bg-surface-hover',
          )}
        >
          <Icon size={16} className={cn('shrink-0', on ? text : 'text-text-light')} aria-hidden="true" />
          <span className={cn('max-w-full truncate', !on && 'line-through')}>
            <span className="sm:hidden">{short ?? label}</span>
            <span className="hidden sm:inline">{label}</span>
          </span>
        </button>
      );
    })}
  </div>
);

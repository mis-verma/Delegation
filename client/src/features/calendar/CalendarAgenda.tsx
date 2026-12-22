import { CalendarCheck2, ChevronRight, Lock } from 'lucide-react';
import { Skeleton } from '../../components';
import { cn } from '@/lib/utils';
import {
  calendarItemState,
  relativeDayLabel,
  CALENDAR_ITEM_LABEL,
  CALENDAR_ITEM_ICON,
  CALENDAR_ITEM_DOT_CLASS,
  CALENDAR_ITEM_LOOK,
  type CalendarCreateKind,
  type CalendarItem,
  type CalendarItemState,
} from './calendarDisplay';

interface CalendarAgendaProps {
  day: Date;
  today: Date;
  items: CalendarItem[];
  isPending: boolean;
  onOpenItem: (link: string) => void;
  onCreate: (kind: CalendarCreateKind) => void;
}

const CREATE_ACTIONS: { kind: CalendarCreateKind; label: string }[] = [
  { kind: 'delegation', label: 'Delegation' },
  { kind: 'ticket', label: 'Ticket' },
  { kind: 'todo', label: 'To-do' },
];

/** Open is the normal state, so only the other two are named. */
const STATE_NOTE: Record<CalendarItemState, { label: string; text: string } | null> = {
  completed: { label: 'Done', text: 'text-success-strong dark:text-success' },
  overdue: { label: 'Overdue', text: 'text-danger' },
  pending: null,
};

export const CalendarAgenda = ({ day, today, items, isPending, onOpenItem, onCreate }: CalendarAgendaProps) => {
  const heading = day.toLocaleDateString(undefined, { day: 'numeric', month: 'long', ...(day.getFullYear() !== today.getFullYear() && { year: 'numeric' }) });
  const isPastDay = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime() < new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const countLabel = isPending ? 'Loading' : items.length === 0 ? 'Nothing scheduled' : `${items.length} ${items.length === 1 ? 'item' : 'items'}`;

  return (
    <section
      aria-label={`Agenda for ${day.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}`}
      className="flex min-w-0 flex-col rounded-2xl border border-border/60 bg-surface overflow-hidden lg:sticky lg:top-4 lg:max-h-[calc(100dvh_-_6rem)]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border/60 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 flex-col">
          <h2 className="t-card font-display font-bold leading-tight text-text">
            <span className="text-primary-600 dark:text-primary-300">{relativeDayLabel(day, today)}</span>
            <span className="text-text-light"> · </span>
            {heading}
          </h2>
          <span className="t-meta font-medium text-text-muted">{countLabel}</span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 py-1.5 sm:px-2">
        {isPending ? (
          <div className="flex flex-col gap-1.5 p-1.5" role="status" aria-label="Loading the day">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-3 py-5 text-center">
            <span className="flex items-center justify-center size-9 rounded-full bg-surface-hover text-text-light" aria-hidden="true">
              <CalendarCheck2 size={16} />
            </span>
            <div className="flex flex-col gap-0.5">
              <p className="t-meta font-display font-semibold text-text">{isPastDay ? 'Nothing was due this day' : 'A clear day'}</p>
              <p className="max-w-[18rem] t-meta font-medium text-text-muted">
                {isPastDay ? 'You can still log work against it.' : 'Add something for this date.'}
              </p>
            </div>
            <div className="flex w-full gap-2">
              {CREATE_ACTIONS.map(({ kind, label }) => {
                const Icon = CALENDAR_ITEM_ICON[kind];
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => onCreate(kind)}
                    aria-label={`New ${label.toLowerCase()}`}
                    className="flex h-11 flex-1 cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-border/60 bg-surface px-2 t-meta font-display font-semibold text-text-secondary transition-[border-color,color,transform] duration-150 ease-out hover:border-primary-500/40 hover:text-primary-700 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:hover:text-primary-300 pointer-fine:h-9"
                  >
                    <Icon size={14} strokeWidth={2.5} />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-border/50">
            {items.map((item) => {
              const note = STATE_NOTE[calendarItemState(item)];
              const Icon = CALENDAR_ITEM_ICON[item.type];
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onOpenItem(item.link)}
                    className="group flex min-h-14 w-full cursor-pointer touch-manipulation items-center gap-2 rounded-xl px-2 py-2.5 text-left transition-[background-color,transform] duration-150 ease-out hover:bg-surface-hover active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
                  >
                    <span className="w-16 shrink-0 whitespace-nowrap text-right t-meta font-display font-semibold tabular-nums text-text-muted">
                      {item.allDay ? 'Due' : item.date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true })}
                    </span>
                    <span className={cn('w-1 shrink-0 self-stretch rounded-full', CALENDAR_ITEM_DOT_CLASS[item.type])} aria-hidden="true" />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className={cn('line-clamp-2 t-card font-display font-semibold leading-snug', item.completed ? 'text-text-muted line-through decoration-text-light' : 'text-text')}>{item.title}</span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className={cn('inline-flex items-center gap-1.5 t-meta font-semibold', CALENDAR_ITEM_LOOK[item.type].text)}>
                          <Icon size={14} aria-hidden="true" />
                          {CALENDAR_ITEM_LABEL[item.type]}
                        </span>
                        {item.type === 'todo' && (
                          <span className="inline-flex items-center gap-1 t-meta font-medium text-text-muted">
                            <Lock size={12} aria-hidden="true" />
                            Only you
                          </span>
                        )}
                        {note && <span className={cn('t-meta font-semibold', note.text)}>{note.label}</span>}
                      </span>
                    </span>
                    <ChevronRight size={16} strokeWidth={2.5} className="shrink-0 text-text-light transition-colors duration-150 group-hover:text-primary-500" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};

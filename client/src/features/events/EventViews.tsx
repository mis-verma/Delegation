import { memo } from 'react';
import { Clock3, History } from 'lucide-react';
import { cn } from '@/lib/utils';
import { COMPACT_CARD_NAME, COMPACT_CARD_TITLE, COMPACT_GRID, CompactCard, EntityCardActions, IconChip, LoadIn } from '../../components';
import { TABLE_FRAME_CLASS, TH_CLASS, TH_CORNER_CLASS, TD_CLASS, TR_CLASS, TD_STICKY_CLASS, FIRST_COL_WIDTH_CLASS, activateOnKey } from '../../components/dataTable';
import type { Event } from '@/api/events';
import { EVENT_TYPE_ICONS, EVENT_TYPE_LABELS, EVENT_TYPE_SOLID, whenLabel } from './eventDisplay';

export interface EventViewProps {
  items: readonly Event[];
  isPast: boolean;
  canManage: boolean;
  deletingId?: string;
  onEdit: (event: Event) => void;
  onDelete: (event: Event) => void;
}

interface ActionsProps {
  event: Event;
  deleting: boolean;
  onEdit: (event: Event) => void;
  onDelete: (event: Event) => void;
}

const Actions = ({ event, deleting, onEdit, onDelete }: ActionsProps) => (
  <EntityCardActions
    onEdit={() => onEdit(event)}
    onDelete={() => onDelete(event)}
    isDeleting={deleting}
    editLabel={`Edit ${event.title}`}
    deleteLabel={`Delete ${event.title}`}
  />
);

const TypeTile = ({ event, faded, compact }: { event: Event; faded?: boolean; compact?: boolean }) => {
  const Icon = EVENT_TYPE_ICONS[event.type];
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center text-white', compact ? 'size-8 rounded-lg' : 'size-10 rounded-xl', EVENT_TYPE_SOLID[event.type], faded && 'opacity-60')}
      aria-hidden="true"
    >
      <Icon className={compact ? 'size-4' : 'size-5'} />
    </span>
  );
};

const TypeChip = ({ type }: { type: Event['type'] }) => <IconChip disc icon={EVENT_TYPE_ICONS[type]} tone={EVENT_TYPE_SOLID[type]} label={EVENT_TYPE_LABELS[type]} />;

const WhenChip = ({ iso, isPast }: { iso: string; isPast: boolean }) => (
  <IconChip
    disc
    icon={isPast ? History : Clock3}
    tone={isPast ? 'bg-text-light' : 'bg-primary-600'}
    label={whenLabel(iso)}
    labelClassName="tabular-nums"
  />
);

export const EventCards = memo(({ items, isPast, canManage, deletingId, onEdit, onDelete }: EventViewProps) => (
  <LoadIn className={COMPACT_GRID}>
    {items.map((event) => {
      const deleting = deletingId === event.id;
      const tone = isPast ? 'text-text-secondary' : 'text-text';
      return (
        <CompactCard
          key={event.id}
          busy={deleting}
          lead={<TypeTile event={event} faded={isPast} />}
          title={canManage ? (
            <button type="button" onClick={() => onEdit(event)} className={cn(COMPACT_CARD_TITLE, tone, 'group-hover:text-primary-600 dark:group-hover:text-primary-300')}>{event.title}</button>
          ) : (
            <span className={cn(COMPACT_CARD_NAME, tone)}>{event.title}</span>
          )}
          tags={<><TypeChip type={event.type} /><WhenChip iso={event.eventDate} isPast={isPast} /></>}
          phoneLine={[whenLabel(event.eventDate), EVENT_TYPE_LABELS[event.type]]}
          menu={canManage && <Actions event={event} deleting={deleting} onEdit={onEdit} onDelete={onDelete} />}
        >
          {event.description && <p className="line-clamp-2 text-sm leading-relaxed text-text-muted" title={event.description}>{event.description}</p>}
        </CompactCard>
      );
    })}
  </LoadIn>
));
EventCards.displayName = 'EventCards';

export const EventRows = memo(({ items, isPast, canManage, deletingId, onEdit, onDelete }: EventViewProps) => (
  <LoadIn className="flex flex-col gap-2">
    {items.map((event) => {
      const deleting = deletingId === event.id;
      return (
        <article
          key={event.id}
          aria-busy={deleting || undefined}
          className={cn('flex items-center gap-3 rounded-xl border border-border bg-surface p-2.5 transition-colors duration-150 hover:border-border-hover sm:px-3', deleting && 'pointer-events-none opacity-40')}
        >
          <TypeTile event={event} faded={isPast} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className={cn('line-clamp-2 t-card font-display font-bold leading-snug', isPast ? 'text-text-secondary' : 'text-text')}>{event.title}</span>
            <span className="truncate t-meta tabular-nums text-text-muted sm:hidden">{whenLabel(event.eventDate)} · {EVENT_TYPE_LABELS[event.type]}</span>
            {event.description && <span className="hidden truncate t-meta text-text-muted sm:block">{event.description}</span>}
          </div>
          <span className="hidden shrink-0 sm:inline-flex"><TypeChip type={event.type} /></span>
          <span className="hidden shrink-0 md:inline-flex"><WhenChip iso={event.eventDate} isPast={isPast} /></span>
          {canManage && <Actions event={event} deleting={deleting} onEdit={onEdit} onDelete={onDelete} />}
        </article>
      );
    })}
  </LoadIn>
));
EventRows.displayName = 'EventRows';

export const EventTable = memo(({ items, isPast, canManage, deletingId, onEdit, onDelete }: EventViewProps) => (
  <div className={TABLE_FRAME_CLASS}>
    <table className="w-full min-w-[44rem] border-collapse">
      <caption className="sr-only">{isPast ? 'Past events' : 'Upcoming events'}</caption>
      <thead>
        <tr>
          <th scope="col" className={cn(TH_CLASS, TH_CORNER_CLASS)}>Event</th>
          <th scope="col" className={TH_CLASS}>Type</th>
          <th scope="col" className={TH_CLASS}>When</th>
          <th scope="col" className={TH_CLASS}>Details</th>
          {canManage && <th scope="col" className={TH_CLASS}><span className="sr-only">Actions</span></th>}
        </tr>
      </thead>
      <tbody>
        {items.map((event) => {
          const deleting = deletingId === event.id;
          const rowProps = canManage
            ? { tabIndex: 0, onClick: () => onEdit(event), onKeyDown: activateOnKey(() => onEdit(event)) }
            : {};
          return (
            <tr key={event.id} {...rowProps} className={cn(TR_CLASS, deleting && 'pointer-events-none opacity-40')}>
              <td className={cn(TD_CLASS, TD_STICKY_CLASS, FIRST_COL_WIDTH_CLASS)}>
                <div className="flex min-w-0 items-center gap-2">
                  <TypeTile event={event} compact />
                  <span className={cn('line-clamp-2 min-w-0 break-words text-sm font-display font-bold leading-snug', isPast ? 'text-text-secondary' : 'text-text')} title={event.title}>{event.title}</span>
                </div>
              </td>
              <td className={TD_CLASS}><TypeChip type={event.type} /></td>
              <td className={cn(TD_CLASS, 'whitespace-nowrap tabular-nums')}>{whenLabel(event.eventDate)}</td>
              <td className={cn(TD_CLASS, 'max-w-64 truncate')} title={event.description ?? undefined}>{event.description || <span className="text-text-muted">None</span>}</td>
              {canManage && (
                <td className={TD_CLASS} onClick={(e) => e.stopPropagation()}>
                  <Actions event={event} deleting={deleting} onEdit={onEdit} onDelete={onDelete} />
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
));
EventTable.displayName = 'EventTable';

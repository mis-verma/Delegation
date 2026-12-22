import { memo } from 'react';
import { cn } from '@/lib/utils';
import { TicketListCard } from '../card/TicketListCard';
import { TicketGroupHeader } from './TicketGroupHeader';
import { TICKET_GRID_CLASS } from './ticketGrid';
import { groupChecklistStats } from './ticketGrouping';
import type { Ticket } from '../../../api/ticket';

interface TicketGroup {
  key: string;
  label: string;
  tickets: Ticket[];
}

interface TicketGroupedListProps {
  groups: TicketGroup[];
  groupBy: 'department' | 'assignee';
  onSelectTicket: (ticket: Ticket) => void;
  departmentNames: Map<string, string>;
}

/** Three cards across on a computer, two on a tablet. A small group takes only the columns it fills, so the next one sits beside it. */
const groupSpan = (count: number) => (count === 1 ? '' : count === 2 ? 'sm:col-span-2' : 'sm:col-span-2 lg:col-span-3');
const groupColumns = (count: number) => (count === 1 ? '' : count === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3');

const TicketGroupedListComponent = ({
  groups,
  groupBy,
  onSelectTicket,
  departmentNames,
}: TicketGroupedListProps) => {
  return (
    <div className={cn(TICKET_GRID_CLASS, 'gap-y-6 grid-flow-row-dense')}>
      {groups.map((group) => {
        const stats = groupChecklistStats(group.tickets);

        return (
          <div key={group.key} className={cn('flex min-w-0 flex-col gap-3', groupSpan(group.tickets.length))}>
            <TicketGroupHeader
              label={group.label}
              groupBy={groupBy}
              ticketCount={group.tickets.length}
              stats={stats}
            />

            <ul className={cn('grid flex-1 grid-cols-1 gap-3', groupColumns(group.tickets.length))}>
              {group.tickets.map((ticket) => (
                <li key={ticket.id} className="min-w-0">
                  <TicketListCard
                    ticket={ticket}
                    onOpen={onSelectTicket}
                    departmentName={groupBy === 'department' ? undefined : departmentNames.get(ticket.departmentId ?? '')}
                    hideAssignee={groupBy === 'assignee'}
                  />
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
};

export const TicketGroupedList = memo(TicketGroupedListComponent);

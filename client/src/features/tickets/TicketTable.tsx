import { memo } from 'react';
import { formatShortDateTime, ticketCode } from './ticketDisplay';
import { TicketFlowChips } from './TicketFlowChips';
import { TicketCardPerson, TicketCardPriority, TicketCardStatus, TicketCardTags, TicketDueText } from './card/TicketCardParts';
import type { Ticket } from '../../api/ticket';
import { cn } from '@/lib/utils';
import { TABLE_FRAME_CLASS, TH_CLASS, TH_CORNER_CLASS, TD_CLASS, TR_CLASS, TD_STICKY_CLASS, activateOnKey } from '../../components/dataTable';

interface TicketTableProps {
  tickets: Ticket[];
  departmentNames: Map<string, string>;
  storeNames: Map<string, string>;
  categoryNames: Map<string, string>;
  assigneeNames: Map<string, string>;
  onOpen: (ticket: Ticket) => void;
}

const FROM_XL = 'hidden xl:table-cell';
const FROM_2XL = 'hidden 2xl:table-cell';

/** Two related facts in one cell, so the table fits its page instead of scrolling sideways. */
const Pair = ({ main, sub }: { main?: string | null; sub?: string | null }) => (
  <div className="flex min-w-0 flex-col gap-0.5">
    <span className={cn('line-clamp-2 break-words font-medium', main ? 'text-text' : 'text-text-light')} title={main ?? undefined}>{main ?? 'Not set'}</span>
    {sub && <span className="line-clamp-1 break-words text-text-muted" title={sub}>{sub}</span>}
  </div>
);

const TicketTableComponent = ({ tickets, departmentNames, storeNames, categoryNames, assigneeNames, onOpen }: TicketTableProps) => (
  <div className={TABLE_FRAME_CLASS}>
    <table className="w-full min-w-[44rem] table-fixed border-collapse lg:min-w-0">
      <caption className="sr-only">Tickets</caption>
      <thead>
        <tr>
          <th scope="col" className={cn(TH_CLASS, TH_CORNER_CLASS)}>Ticket</th>
          <th scope="col" className={cn(TH_CLASS, 'w-48')}>Status</th>
          <th scope="col" className={cn(TH_CLASS, 'w-24')}>Priority</th>
          <th scope="col" className={cn(TH_CLASS, 'w-36')}>Assignee</th>
          <th scope="col" className={cn(TH_CLASS, 'w-48')}>Due</th>
          <th scope="col" className={cn(TH_CLASS, 'w-40', FROM_XL)}>Department</th>
          <th scope="col" className={cn(TH_CLASS, 'w-36', FROM_XL)}>Category</th>
          <th scope="col" className={cn(TH_CLASS, 'w-40', FROM_2XL)}>Sent</th>
        </tr>
      </thead>
      <tbody>
        {tickets.map((ticket) => {
          const raisedBy = ticket.raisedBy ? `${ticket.raisedBy.firstName} ${ticket.raisedBy.lastName ?? ''}`.trim() : assigneeNames.get(ticket.userId);
          return (
            <tr
              key={ticket.id}
              onClick={() => onOpen(ticket)}
              tabIndex={0}
              onKeyDown={activateOnKey(() => onOpen(ticket))}
              className={TR_CLASS}
            >
              <td className={cn(TD_CLASS, TD_STICKY_CLASS)}>
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="t-card font-display font-semibold text-text leading-snug line-clamp-2 break-words" title={ticket.title}>{ticket.title}</span>
                  <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="font-mono text-text-muted">{ticketCode(ticket.id)}</span>
                    <TicketCardTags ticket={ticket} />
                  </span>
                </div>
              </td>
              <td className={TD_CLASS}>
                <div className="flex flex-col items-start gap-1.5">
                  <TicketCardStatus ticket={ticket} />
                  <TicketFlowChips ticket={ticket} attentionOnly />
                </div>
              </td>
              <td className={TD_CLASS}><TicketCardPriority ticket={ticket} /></td>
              <td className={TD_CLASS}><TicketCardPerson ticket={ticket} /></td>
              <td className={TD_CLASS}><TicketDueText ticket={ticket} underHeading /></td>
              <td className={cn(TD_CLASS, FROM_XL)}>
                <Pair main={departmentNames.get(ticket.departmentId ?? '')} sub={storeNames.get(ticket.storeId ?? '')} />
              </td>
              <td className={cn(TD_CLASS, FROM_XL)}>
                <Pair main={categoryNames.get(ticket.categoryId ?? '')} sub={ticket.subcategory?.name} />
              </td>
              <td className={cn(TD_CLASS, FROM_2XL, 'tabular-nums')}>
                <Pair main={formatShortDateTime(ticket.createdAt)} sub={raisedBy && `by ${raisedBy}`} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>

    <p className="sr-only" aria-live="polite">{tickets.length} {tickets.length === 1 ? 'ticket' : 'tickets'} shown.</p>
  </div>
);

export const TicketTable = memo(TicketTableComponent);

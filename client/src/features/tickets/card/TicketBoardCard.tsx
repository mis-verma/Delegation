import { memo, type KeyboardEvent } from 'react';
import { ChecklistProgressBar } from '../../../components/progress';
import { WORK_BOARD_CARD_CLASS, WORK_TITLE_CLASS } from '../../../components/workCard';
import { getChecklistProgress } from '../../../lib/checklistProgress';
import { timeAgo } from '../../../lib/ticketProgress';
import { useSharedNow } from '../../../lib/useSharedNow';
import { usePrefetchTicket } from '../hook';
import { ticketCategoryText, ticketCode } from '../ticketDisplay';
import { TicketFlowChips } from '../TicketFlowChips';
import { TicketCardClaim, TicketCardClaimChips, TicketCardNote, TicketCardPerson, TicketCardPriority, TicketCardStatus, TicketCardTags, TicketDueText } from './TicketCardParts';
import type { Ticket } from '../../../api/ticket';

interface TicketBoardCardProps {
  ticket: Ticket;
  onOpen: (ticket: Ticket) => void;
  departmentName?: string;
}

const TicketBoardCardComponent = ({ ticket, onOpen, departmentName }: TicketBoardCardProps) => {
  const { totalItems, doneItems } = getChecklistProgress(ticket.checklists);
  const prefetchHandlers = usePrefetchTicket(ticket.id);
  const now = useSharedNow();
  const meta = [departmentName, ticketCategoryText(ticket)].filter(Boolean).join(' • ');

  const openOnKey = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    onOpen(ticket);
  };

  return (
    <div role="button" tabIndex={0} {...prefetchHandlers} onClick={() => onOpen(ticket)} onKeyDown={openOnKey} className={WORK_BOARD_CARD_CLASS}>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <TicketCardPriority ticket={ticket} />
        <span className="shrink-0 t-meta font-medium tabular-nums text-text-muted" title={`${ticketCode(ticket.id)}, sent ${new Date(ticket.createdAt).toLocaleString()}`}>
          Sent {timeAgo(ticket.createdAt, now)}
        </span>
      </div>

      <div className="flex min-w-0 flex-col gap-1">
        <h4 className={WORK_TITLE_CLASS}>{ticket.title}</h4>
        {meta && <p className="t-meta font-medium text-text-muted line-clamp-1 break-words" title={meta}>{meta}</p>}
      </div>

      <ChecklistProgressBar done={doneItems} total={totalItems} />
      <TicketCardNote ticket={ticket} />

      <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
        <TicketFlowChips ticket={ticket} attentionOnly />
        <TicketCardClaimChips ticket={ticket} />
        <TicketCardTags ticket={ticket} />
        {ticket.declinedAt && <TicketCardStatus ticket={ticket} />}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-border/50 pt-2.5">
        <TicketCardPerson ticket={ticket} />
        <TicketDueText ticket={ticket} />
      </div>
      <TicketCardClaim ticket={ticket} departmentName={departmentName} />
    </div>
  );
};

export const TicketBoardCard = memo(TicketBoardCardComponent);

import { memo } from 'react';
import { activateOnKey } from '../../../components/dataTable';
import { WORK_CARD_CLASS, WORK_CARD_TITLE_CLASS, WORK_CODE_CLASS, WORK_META_CLASS } from '../../../components/workCard';
import { getChecklistProgress } from '../../../lib/checklistProgress';
import { usePrefetchTicket } from '../hook';
import { ticketCategoryText, ticketCode } from '../ticketDisplay';
import { TicketFlowChips } from '../TicketFlowChips';
import { TicketCardClaim, TicketCardClaimChips, TicketCardNote, TicketCardPerson, TicketCardPriority, TicketCardStatus, TicketCardTags, TicketDueText } from './TicketCardParts';
import type { Ticket } from '../../../api/ticket';

interface TicketListCardProps {
  ticket: Ticket;
  onOpen: (ticket: Ticket) => void;
  departmentName?: string;
  hideAssignee?: boolean;
}

const TicketListCardComponent = ({ ticket, onOpen, departmentName, hideAssignee = false }: TicketListCardProps) => {
  const { progress } = getChecklistProgress(ticket.checklists);
  const meta = [departmentName, ticketCategoryText(ticket), progress !== null && `${progress}% checked`].filter(Boolean).join(' • ');

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(ticket)}
      onKeyDown={activateOnKey<HTMLDivElement>(() => onOpen(ticket))}
      {...usePrefetchTicket(ticket.id)}
      className={WORK_CARD_CLASS}
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className={WORK_CODE_CLASS}>{ticketCode(ticket.id)}</span>
        <TicketCardStatus ticket={ticket} />
      </div>

      <div className="flex min-w-0 flex-col gap-1">
        <span className={WORK_CARD_TITLE_CLASS}>{ticket.title}</span>
        {meta && <span className={WORK_META_CLASS} title={meta}>{meta}</span>}
      </div>
      <TicketCardNote ticket={ticket} oneLine />

      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <TicketCardPriority ticket={ticket} />
        <TicketFlowChips ticket={ticket} attentionOnly />
        <TicketCardClaimChips ticket={ticket} />
        <TicketCardTags ticket={ticket} />
      </div>

      <div className="mt-auto flex min-w-0 items-center justify-between gap-3 border-t border-border/50 pt-2.5">
        {hideAssignee ? <span /> : <TicketCardPerson ticket={ticket} />}
        <TicketDueText ticket={ticket} className="shrink-0" />
      </div>
      <TicketCardClaim ticket={ticket} departmentName={departmentName} />
    </div>
  );
};

export const TicketListCard = memo(TicketListCardComponent);

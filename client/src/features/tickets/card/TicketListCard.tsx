import { memo } from 'react';
import { activateOnKey } from '../../../components/dataTable';
import { TagChip } from '../../../components/tagChip';
import {
  WORK_CARD_CLASS, WORK_CARD_TITLE_CLASS, WORK_CODE_CLASS, WORK_META_CLASS, WORK_NUMBER_CLASS, WorkPill, workNumber, type WorkPillTone,
} from '../../../components/workCard';
import { getChecklistProgress } from '../../../lib/checklistProgress';
import { timeAgo } from '../../../lib/ticketProgress';
import { useSharedNow } from '../../../lib/useSharedNow';
import { usePrefetchTicket } from '../hook';
import { PRIORITY_CONFIG, formatDueLabel, ticketCategoryText, ticketCode } from '../ticketDisplay';
import { TicketFlowChips } from '../TicketFlowChips';
import { TicketCardClaim, TicketCardClaimChips, TicketCardNote, TicketCardStatus, TicketCardTat } from './TicketCardParts';
import type { Ticket } from '../../../api/ticket';

interface TicketListCardProps {
  ticket: Ticket;
  index: number;
  onOpen: (ticket: Ticket) => void;
  departmentName?: string;
  hideAssignee?: boolean;
}

const PRIORITY_PILL: Record<Ticket['priority'], WorkPillTone> = {
  LOW: 'neutral',
  MEDIUM: 'priorityMedium',
  HIGH: 'priorityHigh',
  CRITICAL: 'priorityCritical',
};

const TicketListCardComponent = ({ ticket, index, onOpen, departmentName, hideAssignee = false }: TicketListCardProps) => {
  const { progress } = getChecklistProgress(ticket.checklists);
  const prefetchHandlers = usePrefetchTicket(ticket.id);
  const now = useSharedNow();
  const meta = [
    !hideAssignee && (ticket.assignee?.firstName ?? 'Nobody yet'),
    departmentName,
    formatDueLabel(ticket)?.text ?? `Sent ${timeAgo(ticket.createdAt, now)}`,
    progress !== null && `${progress}% checked`,
    ticketCategoryText(ticket),
  ].filter(Boolean).join(' • ');

  return (
    <div
      role="button"
      tabIndex={0}
      {...prefetchHandlers}
      onClick={() => onOpen(ticket)}
      onKeyDown={activateOnKey(() => onOpen(ticket))}
      className={WORK_CARD_CLASS}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className={WORK_NUMBER_CLASS}>{workNumber(index)}</span>
        <span className={WORK_CODE_CLASS}>{ticketCode(ticket.id)}</span>
        <span className="ml-auto flex shrink-0"><TicketCardStatus ticket={ticket} pill /></span>
      </div>

      <span className={WORK_CARD_TITLE_CLASS}>{ticket.title}</span>
      <span className={WORK_META_CLASS} title={meta}>{meta}</span>
      <TicketCardNote ticket={ticket} oneLine />

      <div className="flex min-w-0 flex-wrap items-center gap-2 pt-1">
        <WorkPill label={PRIORITY_CONFIG[ticket.priority].label} tone={ticket.status === 'CLOSED' || ticket.status === 'PENDING_APPROVAL' ? 'muted' : PRIORITY_PILL[ticket.priority]} />
        <TicketFlowChips ticket={ticket} />
        <TicketCardClaimChips ticket={ticket} />
        {ticket.tags.slice(0, 2).map((tag) => <TagChip key={tag.id} tag={tag} />)}
        {!ticket.declinedAt && <TicketCardTat ticket={ticket} />}
        <TicketCardClaim ticket={ticket} departmentName={departmentName} />
      </div>
    </div>
  );
};

export const TicketListCard = memo(TicketListCardComponent);

import { BellRing, History, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { IconChip } from '../../components';
import { useAuth } from '../../context/AuthContext';
import { isDepartmentHead } from '../../lib/ticketApproval';
import { FRESHNESS_TONE, freshnessOf, lastWorkTouchOf, timeAgo } from '../../lib/ticketProgress';
import { useSharedNow } from '../../lib/useSharedNow';
import type { Ticket } from '../../api/ticket';

interface TicketFlowChipsProps {
  ticket: Ticket;
  /** List, card and table rows: only what needs someone's attention. The detail page keeps the full set. */
  attentionOnly?: boolean;
}

export const TicketFlowChips = ({ ticket, attentionOnly = false }: TicketFlowChipsProps) => {
  const { user } = useAuth();
  const now = useSharedNow();

  const declined = !!ticket.declinedAt;
  const awaiting = !!ticket.awaitingHeadApproval && !declined;
  const needsMyDecision = awaiting && !!user && (user.role === 'ADMIN' || user.role === 'PC' || isDepartmentHead(user, ticket));
  const headApproved = !attentionOnly && !awaiting && !declined && !!ticket.assignmentApprovedAt && ticket.status !== 'CLOSED';
  const working = ticket.status === 'IN_PROGRESS' && !declined && !awaiting;
  const lastTouch = !attentionOnly && working ? lastWorkTouchOf(ticket) : null;

  return (
    <>
      {awaiting && (needsMyDecision ? (
        <IconChip icon={BellRing} tone="bg-alert" label="Needs your decision" />
      ) : (
        <IconChip icon={ShieldQuestion} tone="bg-status-verify" label="Waiting for head" />
      ))}
      {headApproved && (
        <IconChip
          icon={ShieldCheck}
          tone="bg-success-strong"
          label="Head approved"
          title={`Approved by ${ticket.assignmentApprover?.firstName ?? 'the department head'}`}
         
        />
      )}
      {lastTouch && (
        <IconChip icon={History} tone={FRESHNESS_TONE[freshnessOf(lastTouch, now)]} label={`Updated ${timeAgo(lastTouch, now)}`} />
      )}
    </>
  );
};

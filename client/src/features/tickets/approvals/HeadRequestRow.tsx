import { useState } from 'react';
import { toast } from 'sonner';
import { Hand } from 'lucide-react';
import { IconChip } from '../../../components';
import { WorkPill, type WorkPillTone } from '../../../components/workCard';
import { useAuth } from '../../../context/AuthContext';
import { PRIORITY_CONFIG, ticketCode } from '../ticketDisplay';
import { useApproveAssignmentMutation, useDeclineTicketMutation, useDepartmentsQuery, useUpdateTicketMutation } from '../hook';
import { RedirectTicketDialog } from '../detail/RedirectTicketDialog';
import { DeclineTicketDialog } from '../detail/DeclineTicketDialog';
import { TicketDetail } from '../TicketDetail';
import { wholeHours } from '../claim/ticketClaim';
import { ApproveTicketDialog } from './ApproveTicketDialog';
import { RequestCard } from './RequestCard';
import type { Ticket } from '../../../api/ticket';

interface HeadRequestRowProps {
  ticket: Ticket;
  index: number;
  now: number;
  departmentName?: string;
}

const PRIORITY_PILL: Record<Ticket['priority'], WorkPillTone> = { LOW: 'priorityLow', MEDIUM: 'priorityMedium', HIGH: 'priorityHigh', CRITICAL: 'priorityCritical' };

export const HeadRequestRow = ({ ticket, index, now, departmentName }: HeadRequestRowProps) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const { data: departments } = useDepartmentsQuery();
  const redirectMut = useUpdateTicketMutation({ silent: true });
  const approveMut = useApproveAssignmentMutation();
  const declineMut = useDeclineTicketMutation();
  const claimedByOther = !!ticket.headClaimedBy && ticket.headClaimedBy !== user?.id;
  const lockedOut = claimedByOther && user?.role !== 'ADMIN' && user?.role !== 'PC';
  const busy = approveMut.isPending || declineMut.isPending || redirectMut.isPending || lockedOut;

  const raiser = ticket.raisedBy?.firstName ?? 'Someone';
  const from = ticket.raisedByDepartment ? `${raiser}, ${ticket.raisedByDepartment}` : raiser;
  const meta = [`${from} → ${ticket.assignee?.firstName ?? 'anyone can claim'}`, departmentName].filter(Boolean).join(' • ');
  const asked = wholeHours(ticket.tatHours);

  return (
    <>
      <RequestCard
        index={index}
        code={ticketCode(ticket.id)}
        title={ticket.title}
        meta={meta}
        waitingSince={ticket.createdAt}
        now={now}
        pills={
          <>
            <WorkPill label={PRIORITY_CONFIG[ticket.priority].label} tone={PRIORITY_PILL[ticket.priority]} />
            {asked && <WorkPill label={`${asked}h asked`} tone="active" />}
            {claimedByOther && <IconChip icon={Hand} tone="bg-primary-600" label={`Claimed by ${ticket.headClaimer?.firstName ?? 'another head'}`} />}
          </>
        }
        onOpen={() => setOpen(true)}
        onDecline={() => setDeclining(true)}
        onApprove={() => setApproving(true)}
        approveLabel="Approve"
        onWrongTeam={() => setRedirecting(true)}
        busy={busy}
      />

      <ApproveTicketDialog
        open={approving}
        ticket={ticket}
        departmentName={departmentName}
        assignedToMe={ticket.assigneeId === user?.id}
        isPending={approveMut.isPending}
        onCancel={() => setApproving(false)}
        onConfirm={({ tatHours, assigneeId }) => approveMut.mutate({ id: ticket.id, tatHours, assigneeId }, { onSuccess: () => setApproving(false) })}
      />

      <DeclineTicketDialog
        open={declining}
        ticketTitle={ticket.title}
        isPending={declineMut.isPending}
        onCancel={() => setDeclining(false)}
        onConfirm={(reason) => declineMut.mutate({ id: ticket.id, reason }, { onSuccess: () => setDeclining(false) })}
      />

      <RedirectTicketDialog
        open={redirecting}
        ticketTitle={ticket.title}
        currentDepartmentId={ticket.departmentId ?? null}
        departments={departments ?? []}
        isPending={redirectMut.isPending}
        onCancel={() => setRedirecting(false)}
        onConfirm={(departmentId) => redirectMut.mutate(
          { id: ticket.id, payload: { departmentId, assigneeId: null } },
          {
            onSuccess: () => {
              setRedirecting(false);
              toast.success('Sent to the other team. Their head will decide next.');
            },
          },
        )}
      />

      {open && <TicketDetail ticket={ticket} onClose={() => setOpen(false)} />}
    </>
  );
};

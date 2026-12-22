import { useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { Button, Modal } from '../../../components';
import { haptic } from '../../../lib/haptics';
import { AssigneeField } from '../../assignees/AssigneeField';
import { TatHoursPicker } from '../claim/TatHoursPicker';
import { headApproveLabel, wholeHours } from '../claim/ticketClaim';
import { useAssignableUsersQuery } from '../hook';
import type { Ticket } from '../../../api/ticket';

interface ApproveTicketDialogProps {
  open: boolean;
  ticket: Ticket;
  departmentName?: string;
  assignedToMe: boolean;
  isPending: boolean;
  onCancel: () => void;
  onConfirm: (choice: { tatHours: number; assigneeId?: string }) => void;
}

/** The head's two choices for a new ticket, asked only once they tap Approve: how long it may take and, optionally, who does it. */
export const ApproveTicketDialog = ({ open, ticket, departmentName, assignedToMe, isPending, onCancel, onConfirm }: ApproveTicketDialogProps) => {
  const [tatHours, setTatHours] = useState<number | null>(() => wholeHours(ticket.tatHours));
  const [pickedId, setPickedId] = useState('');
  const needsPerson = !ticket.assigneeId;
  const { data: people, isLoading: loadingPeople } = useAssignableUsersQuery(ticket.departmentId ?? undefined, undefined, undefined, open && needsPerson);
  const hasPerson = !needsPerson || !!pickedId;

  const close = () => {
    if (!isPending) onCancel();
  };
  const confirm = () => {
    if (!tatHours) return;
    haptic('tap');
    onConfirm({ tatHours, assigneeId: pickedId || undefined });
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="md"
      closeButtonClassName="sm:hidden"
      icon={<CircleCheck className="size-5" />}
      title="Approve this ticket"
      description="Set how long it may take. Their clock starts when they claim it."
      footer={
        <div className="flex w-full items-center justify-end gap-3">
          <Button variant="outline" size="sm" onClick={close} disabled={isPending} className="hidden font-display sm:inline-flex">Cancel</Button>
          <Button
            size="sm"
            onClick={confirm}
            isLoading={isPending}
            disabled={!tatHours}
            className="bg-success-strong font-display text-white hover:bg-success-strong/90 hover:text-white max-sm:h-11 max-sm:w-full"
          >
            {headApproveLabel(hasPerson)}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="rounded-lg border border-border/60 bg-surface-hover/50 px-3 py-2 t-card font-display font-semibold text-text line-clamp-2 break-words">{ticket.title}</p>
        {assignedToMe && (
          <p className="t-meta font-display font-semibold text-warning">This ticket is assigned to you. If you approve it, PC can see that you approved your own work.</p>
        )}
        <TatHoursPicker
          value={tatHours}
          onChange={setTatHours}
          disabled={isPending}
          hint={ticket.tatHours ? `${wholeHours(ticket.tatHours)}h was asked for. You set the final time.` : undefined}
        />
        {needsPerson && (
          <div className="flex flex-col gap-1.5">
            <span className="t-label">Give it to someone (optional)</span>
            <AssigneeField
              single
              hideLabel
              selectedIds={pickedId ? [pickedId] : []}
              onChange={(ids) => setPickedId(ids[0] ?? '')}
              users={people}
              isLoading={loadingPeople}
              emptyText="Nobody is in this team yet."
            />
            <span className="t-meta text-text-muted">Leave it empty and anyone in {departmentName ?? 'your team'} can claim it.</span>
          </div>
        )}
      </div>
    </Modal>
  );
};

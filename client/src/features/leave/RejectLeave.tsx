import type { LeaveEntry } from '../../api/leave';
import { ReasonSheet } from '../../components/reasonSheet';
import { leaveRange } from './leaveDisplay';

const REQUEST_REASONS = ['Too many away that day', 'Busy period', 'Leave taken too often', 'Reason is not clear', 'Talk to me first'] as const;
const APPROVED_REASONS = ['The reason was not true', 'Leave taken too often', 'Needed at work', 'Talk to me first'] as const;

interface RejectLeaveProps {
  entry: LeaveEntry;
  today: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
}

export const RejectLeave = ({ entry, today, busy, onClose, onConfirm }: RejectLeaveProps) => {
  const wasApproved = entry.status === 'APPROVED';
  const first = entry.userName.split(' ')[0];
  const then = entry.endDate < today
    ? 'These days are over, so no checklists come back.'
    : `${first} will be expected at work, and the checklists come back${entry.startDate < today ? ' from today' : ''}.`;
  return (
    <ReasonSheet
      title={wasApproved ? 'Reject this approved leave?' : 'Reject this leave?'}
      description={`${entry.userName}, ${leaveRange(entry)}. ${wasApproved ? `${then} ` : ''}${first} will see the reason.`}
      reasons={wasApproved ? APPROVED_REASONS : REQUEST_REASONS}
      ownLabel="Write your own reason"
      maxLength={191}
      confirmLabel="Reject leave"
      cancelLabel="Go back"
      tone="danger"
      optional={!wasApproved}
      isSubmitting={busy}
      onCancel={onClose}
      onConfirm={onConfirm}
    />
  );
};

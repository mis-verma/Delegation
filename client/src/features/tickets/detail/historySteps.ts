import { Activity, Hourglass, Send, ShieldCheck, Undo2, type LucideIcon } from 'lucide-react';
import { getStatusChipMeta, type StatusChipStatus } from '../../../components/statusChip';
import type { ActivityTone } from '../../../components/activityTimeline/activityTones';
import { isProgressUpdate } from '../../../lib/ticketProgress';
import { getTicketStatusLabel } from '../../../lib/ticketStatusLabel';
import type { Ticket, TicketAttachment, TicketStatusUpdate } from '../../../api/ticket';

type Person = { firstName: string; lastName?: string | null; role?: string | null };

export interface HistoryStep {
  id: string;
  icon: LucideIcon;
  tone: ActivityTone;
  label: string;
  who: Person | null;
  whoNote?: string;
  at: string | null;
  remark?: string | null;
  photos?: TicketAttachment[];
  pending?: boolean;
}

const time = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : 0);

export const updateStep = (su: TicketStatusUpdate): HistoryStep => {
  const base = { id: su.id, who: su.changedByUser, at: su.createdAt, remark: su.remark, photos: su.photos };
  if (isProgressUpdate(su)) return { ...base, icon: Activity, tone: 'info', label: 'Work update' };
  if (su.fromStatus === 'PENDING_APPROVAL' && su.toStatus === 'IN_PROGRESS') return { ...base, icon: Undo2, tone: 'danger', label: 'Sent back to work' };
  const { icon } = getStatusChipMeta(su.toStatus.toLowerCase() as StatusChipStatus);
  if (su.toStatus === 'PENDING_APPROVAL') return { ...base, icon, tone: 'primary', label: 'Marked completed' };
  if (su.toStatus === 'ON_HOLD') return { ...base, icon, tone: 'muted', label: 'Put on hold' };
  if (su.toStatus === 'IN_PROGRESS') return { ...base, icon, tone: 'info', label: su.fromStatus === 'ON_HOLD' ? 'Work resumed' : su.fromStatus === 'CLOSED' ? 'Reopened' : 'Work started' };
  return { ...base, icon, tone: 'primary', label: getTicketStatusLabel(su.toStatus) };
};

/** Every step the ticket went through, newest first. */
export const historySteps = (ticket: Ticket, departmentName?: string): HistoryStep[] => {
  const steps: HistoryStep[] = [
    { id: 'raised', icon: Send, tone: 'primary', label: 'Raised', who: ticket.raisedBy ?? null, at: ticket.createdAt },
    ...(ticket.statusUpdates ?? []).map(updateStep),
  ];

  if (ticket.assignmentApprovedAt && !ticket.awaitingHeadApproval) {
    steps.push({ id: 'head-approved', icon: ShieldCheck, tone: 'success', label: 'Approved by head', who: ticket.assignmentApprover ?? null, at: ticket.assignmentApprovedAt });
  }
  if (ticket.hodApprovedAt) {
    steps.push({ id: 'work-head-approved', icon: ShieldCheck, tone: 'success', label: 'Head approved the work', who: ticket.hodApprover ?? null, at: ticket.hodApprovedAt });
  }
  if (ticket.declinedAt) {
    steps.push({ id: 'declined', icon: getStatusChipMeta('declined').icon, tone: 'danger', label: 'Declined', who: ticket.decliner ?? null, at: ticket.declinedAt, remark: ticket.declineReason });
  } else if (ticket.status === 'CLOSED' && (ticket.verifiedAt ?? ticket.closedAt)) {
    steps.push({
      id: 'closed',
      icon: getStatusChipMeta('closed').icon,
      tone: 'success',
      label: ticket.autoClosedAt ? 'Closed automatically' : 'Approved and closed',
      who: ticket.verifier ?? null,
      at: ticket.verifiedAt ?? ticket.closedAt,
      remark: ticket.verificationNote,
    });
  }

  const sorted = steps.map((step, i) => ({ step, i })).sort((a, b) => time(b.step.at) - time(a.step.at) || b.i - a.i).map(({ step }) => step);
  if (!ticket.awaitingHeadApproval || ticket.declinedAt) return sorted;
  return [
    {
      id: 'head-waiting',
      icon: Hourglass,
      tone: 'primary',
      label: 'Waiting for head approval',
      who: null,
      whoNote: departmentName ? `${departmentName} head will decide` : 'The department head will decide',
      at: null,
      pending: true,
    },
    ...sorted,
  ];
};

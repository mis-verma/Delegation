import type { SyntheticEvent } from 'react';
import { Hand, User } from 'lucide-react';
import { IconChip } from '../../../components/iconChip';
import { DeclinedNote, WorkPill, type WorkPillTone } from '../../../components/workCard';
import { TagChip } from '../../../components/tagChip';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { avatarColorClass } from '../../../lib/avatarColors';
import { getInitials } from '../../../lib/getInitials';
import { latestRemarkOf } from '../../../lib/ticketProgress';
import { getTicketStatusLabel } from '../../../lib/ticketStatusLabel';
import { useSharedNow } from '../../../lib/useSharedNow';
import { CardClaimAction } from '../claim/CardClaimAction';
import { isAwaitingAssigneeClaim, isClaimable, tatText } from '../claim/ticketClaim';
import { TAT_LOOK } from '../../../components/tatChip/tatLook';
import { PRIORITY_CONFIG, dueValueText, formatDueLabel, ticketTat } from '../ticketDisplay';
import type { TatState } from '../../../lib/tat';
import type { Ticket } from '../../../api/ticket';

interface TicketProps {
  ticket: Ticket;
}

const STATUS_PILL: Record<Ticket['status'], WorkPillTone> = {
  OPEN: 'neutral',
  IN_PROGRESS: 'active',
  ON_HOLD: 'warning',
  PENDING_APPROVAL: 'review',
  CLOSED: 'success',
};

export const TicketCardStatus = ({ ticket }: TicketProps) => {
  const label = ticket.declinedAt ? 'Declined' : getTicketStatusLabel(ticket.status);
  const chip = <WorkPill label={label} tone={ticket.declinedAt ? 'danger' : STATUS_PILL[ticket.status]} />;
  const holdRemark = ticket.status === 'ON_HOLD'
    ? ticket.statusUpdates?.find((update) => update.toStatus === 'ON_HOLD')?.remark
    : null;
  if (!holdRemark) return chip;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex min-w-0 max-w-full cursor-help">{chip}</span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[220px] whitespace-normal text-left">{holdRemark}</TooltipContent>
    </Tooltip>
  );
};

export const TicketCardClaimChips = ({ ticket }: TicketProps) => {
  const time = tatText(ticket.tatHours);
  return (
    <>
      {isClaimable(ticket) && (
        <IconChip icon={Hand} tone="bg-primary-600" label={time ? `To claim, ${time}` : 'To claim'} title="Anyone in this department can claim it. The clock starts at claim." />
      )}
      {isAwaitingAssigneeClaim(ticket) && (
        <IconChip
          icon={Hand}
          tone="bg-warning"
          label={`${ticket.assignee?.firstName ?? 'Assignee'} to claim`}
          labelClassName="text-warning"
          title="Given by the department head. Their clock starts when they claim it."
        />
      )}
    </>
  );
};

const DUE_TEXT: Record<TatState, string> = {
  on_track: 'text-text-secondary',
  due_today: 'text-gold-deep dark:text-gold',
  late: 'text-danger',
  done_on_time: 'text-success',
  done_late: 'text-status-progress',
  none: 'text-text-light',
};

/** The deadline in words, said once: the date while work is open, how it ended when it is finished. */
export const TicketDueText = ({ ticket, className, underHeading = false }: TicketProps & { className?: string; underHeading?: boolean }) => {
  const { state } = ticketTat(ticket, useSharedNow());
  const { icon: Icon, label } = TAT_LOOK[state];
  const finished = state === 'done_on_time' || state === 'done_late';
  const text = formatDueLabel(ticket)?.text;
  const due = underHeading && text ? dueValueText(text) : text;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5 t-meta font-display font-semibold tabular-nums', DUE_TEXT[state], className)} title={due}>
      <Icon size={14} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{finished ? label : due ?? 'No due time'}</span>
    </span>
  );
};

const PRIORITY_PILL: Record<Ticket['priority'], WorkPillTone> = {
  LOW: 'priorityLow',
  MEDIUM: 'priorityMedium',
  HIGH: 'priorityHigh',
  CRITICAL: 'priorityCritical',
};

/** Finished work keeps its priority in grey, so only open work stands out. */
export const TicketCardPriority = ({ ticket }: TicketProps) => (
  <WorkPill
    label={PRIORITY_CONFIG[ticket.priority].label}
    tone={ticket.status === 'CLOSED' || ticket.status === 'PENDING_APPROVAL' ? 'muted' : PRIORITY_PILL[ticket.priority]}
  />
);

export const TicketCardTags = ({ ticket }: TicketProps) => {
  const [first, ...rest] = ticket.tags;
  if (!first) return null;
  return (
    <>
      <TagChip tag={first} />
      {rest.length > 0 && (
        <span className="t-meta font-semibold tabular-nums text-text-muted" title={rest.map((tag) => tag.name).join(', ')}>+{rest.length}</span>
      )}
    </>
  );
};

export const TicketCardPerson = ({ ticket }: TicketProps) => {
  const name = ticket.assignee?.firstName ?? null;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <TicketCardAvatar name={name} />
      <span className={cn('min-w-0 truncate t-meta font-display font-semibold', name ? 'text-text' : 'text-text-muted')}>
        {name ?? (isClaimable(ticket) ? 'Open to claim' : 'Nobody yet')}
      </span>
    </span>
  );
};

export const TicketCardNote = ({ ticket, oneLine = false }: TicketProps & { oneLine?: boolean }) => {
  if (ticket.declinedAt && ticket.declineReason) {
    return <DeclinedNote reason={ticket.declineReason} by={ticket.decliner?.firstName} oneLine={oneLine} />;
  }
  const remark = latestRemarkOf(ticket);
  if (!remark) return null;
  return (
    <p className={cn('t-meta leading-snug text-text-secondary', oneLine ? 'line-clamp-1 break-words' : 'line-clamp-2 break-words')} title={`${remark.label} by ${remark.by}, ${remark.ago}: ${remark.text}`}>
      <span className="font-semibold">{remark.by}, {remark.ago}:</span> {remark.text}
    </p>
  );
};

export const TicketCardAvatar = ({ name }: { name: string | null }) => (
  <span
    title={name ? `Assigned to ${name}` : 'Nobody yet'}
    className={cn(
      'flex size-7 shrink-0 items-center justify-center rounded-full t-meta font-bold ring-2 ring-surface',
      name ? cn('text-white', avatarColorClass(name)) : 'bg-surface-hover text-text-light',
    )}
  >
    {name ? getInitials(name) : <User size={14} strokeWidth={2.5} aria-hidden="true" />}
  </span>
);

const stop = (event: SyntheticEvent) => event.stopPropagation();

export const TicketCardClaim = ({ ticket, departmentName }: TicketProps & { departmentName?: string }) => (
  <span role="presentation" className="shrink-0 empty:hidden" onClick={stop} onKeyDown={stop} onMouseDown={stop} onTouchStart={stop}>
    <CardClaimAction ticket={ticket} departmentName={departmentName} />
  </span>
);
